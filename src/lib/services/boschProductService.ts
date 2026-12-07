import { OfficialProduct } from '../types';
import { normalizeModelNumber } from '../utils/modelNormalizer';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export async function fetchBoschProduct(rawModel: string): Promise<OfficialProduct | null> {
  const model = normalizeModelNumber(rawModel);
  if (!model) return null;

  const candidateUrls = [
    `https://www.bosch-home.in/productlist/${encodeURIComponent(model)}`,
    `https://www.bosch-home.in/en/productlist/${encodeURIComponent(model)}`,
    `https://www.bosch-home.in/en/mkt-product/cooking-baking/hobs/gas-hobs/${encodeURIComponent(model)}`,
    `https://www.bosch-home.in/en/mkt-product/cooking-baking/built-in-hoods/wall-mounted-hoods/${encodeURIComponent(model)}`,
    `https://www.bosch-home.in/en/mkt-product/cooking-baking/built-in-microwaves/builtinmicrowave/${encodeURIComponent(model)}`,
    `https://www.bosch-home.in/en/mkt-product/dishwashers/free-standing-dishwashers/free-standing-dishwashers-with-60cm-width/${encodeURIComponent(model)}`,
    `https://www.bosch-home.in/en/mkt-product/washer-dryer/tumble-dryers/condenser-dryers/${encodeURIComponent(model)}`
  ];

  for (const url of candidateUrls) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        redirect: 'follow',
        // 10s timeout
        signal: AbortSignal.timeout(10000)
      });

      if (response.status === 200) {
        const html = await response.text();
        const extracted = parseBoschHtml(html, model, response.url || url);
        if (extracted) {
          return extracted;
        }
      }
    } catch (e) {
      // Continue to next candidate
    }
  }

  return null;
}

function parseBoschHtml(html: string, requestedModel: string, officialUrl: string): OfficialProduct | null {
  // Extract all JSON-LD scripts
  const jsonLdRegex = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
  let match;
  let productJson: any = null;
  let breadcrumbsJson: any = null;

  while ((match = jsonLdRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (parsed['@type'] === 'Product') {
        productJson = parsed;
      } else if (parsed['@type'] === 'BreadcrumbList') {
        breadcrumbsJson = parsed;
      }
    } catch (e) {}
  }

  if (!productJson) {
    // Check if OpenGraph meta tags have product information
    const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i);
    const ogImageMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);
    const ogDescMatch = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/i);

    if (ogTitleMatch && ogTitleMatch[1].toUpperCase().includes(requestedModel.toUpperCase())) {
      const title = ogTitleMatch[1].replace(/\|\s*Bosch\s*.*$/i, '').trim();
      return {
        brand: 'BOSCH',
        model: requestedModel.toUpperCase(),
        category: determineCategoryFromTitle(title, html),
        productName: title,
        description: ogDescMatch ? ogDescMatch[1] : '',
        specifications: extractSpecsFromHtml(html),
        mrp: extractPriceFromHtml(html),
        imageUrl: ogImageMatch ? ogImageMatch[1] : '',
        allImages: ogImageMatch ? [ogImageMatch[1]] : [],
        officialUrl,
        source: 'Official Bosch India Website',
        lastUpdated: new Date().toISOString(),
        isManualEntry: false,
        confidence: 95,
      };
    }
    return null;
  }

  const mpn = productJson.mpn || productJson.model || requestedModel;
  const isExact = mpn.toUpperCase().trim() === requestedModel.toUpperCase().trim();
  if (!isExact && !mpn.toUpperCase().includes(requestedModel.toUpperCase())) {
    // Not matching model
    return null;
  }

  // Extract images
  let images: string[] = [];
  if (Array.isArray(productJson.image)) {
    images = productJson.image;
  } else if (typeof productJson.image === 'string') {
    images = [productJson.image];
  }

  // Sort images: prioritize Product_Shots over Line_Drawings
  const primaryImage = images.find(img => img.includes('Product_Shots') && (img.includes('_STP_') || img.includes('_PGA'))) || images[0] || '';

  // Extract category
  let category = 'HOME APPLIANCE';
  if (breadcrumbsJson && Array.isArray(breadcrumbsJson.itemListElement)) {
    const items = breadcrumbsJson.itemListElement;
    // Exclude root and shop
    const relevant = items.filter((it: any) => it.name && !['root', 'shop'].includes(it.name.toLowerCase()));
    if (relevant.length > 0) {
      category = relevant[relevant.length - 2]?.name || relevant[relevant.length - 1]?.name || 'HOME APPLIANCE';
    }
  }
  category = cleanCategoryName(category, productJson.name || '');

  // Extract Specifications
  const specs: string[] = [];
  if (Array.isArray(productJson.additionalProperty)) {
    for (const prop of productJson.additionalProperty) {
      if (prop.name && prop.value && typeof prop.value === 'string' && prop.value !== 'No' && prop.value !== 'Not applicable') {
        const cleanName = prop.name.split(':')[0].trim();
        const unit = prop.unitText ? ` ${prop.unitText}` : '';
        // Skip excessively long verbose marketing paragraphs
        if (cleanName.length <= 60 && prop.value.length <= 80) {
          specs.push(`${cleanName}: ${prop.value}${unit}`);
        } else if (cleanName.length <= 60 && prop.value === 'Yes') {
          specs.push(cleanName);
        }
      }
    }
  }

  // If few specs in JSON-LD, extract key features from HTML
  if (specs.length === 0) {
    specs.push(...extractSpecsFromHtml(html));
  }

  // Extract Official MRP ONLY (prefer explicit MRP label in HTML over offers.price which may be an online discounted price)
  let mrp: number | null = extractPriceFromHtml(html);
  if (!mrp && productJson.offers) {
    const offer = Array.isArray(productJson.offers) ? productJson.offers[0] : productJson.offers;
    const rawOfferPrice = offer?.highPrice || offer?.price;
    if (rawOfferPrice) {
      const parsedPrice = parseFloat(rawOfferPrice);
      if (!isNaN(parsedPrice) && parsedPrice > 0) {
        mrp = parsedPrice;
      }
    }
  }

  return {
    brand: 'BOSCH',
    model: mpn.toUpperCase().trim(),
    category: category.toUpperCase(),
    productName: productJson.name || `${category} ${mpn}`,
    description: productJson.description || '',
    specifications: specs.slice(0, 8),
    mrp,
    imageUrl: primaryImage,
    allImages: images,
    officialUrl,
    source: 'Official Bosch India Website',
    lastUpdated: new Date().toISOString(),
    isManualEntry: false,
    confidence: isExact ? 100 : 90,
  };
}

function cleanCategoryName(cat: string, title: string): string {
  const upper = (cat + ' ' + title).toUpperCase();
  if (upper.includes('HOB') || upper.includes('GAS STOVE') || upper.includes('COOKTOP')) return 'HOB';
  if (upper.includes('HOOD') || upper.includes('CHIMNEY')) return 'HOOD';
  if (upper.includes('DISHWASHER')) return 'DISHWASHER';
  if (upper.includes('MICROWAVE')) return 'MICROWAVE';
  if (upper.includes('OVEN')) return 'OVEN';
  if (upper.includes('WASHING MACHINE') || upper.includes('WASHER')) return 'WASHING MACHINE';
  if (upper.includes('DRYER') || upper.includes('TUMBLE DRYER')) return 'DRYER';
  if (upper.includes('REFRIGERATOR') || upper.includes('FRIDGE')) return 'REFRIGERATOR';
  if (upper.includes('COFFEE')) return 'COFFEE MACHINE';
  if (upper.includes('VACUUM')) return 'VACUUM CLEANER';
  if (upper.includes('MIXER') || upper.includes('GRINDER')) return 'MIXER GRINDER';
  return cat.replace(/s$/i, '').trim();
}

function determineCategoryFromTitle(title: string, html: string): string {
  return cleanCategoryName('', title + ' ' + html.slice(0, 2000));
}

function extractSpecsFromHtml(html: string): string[] {
  const specs: string[] = [];
  const bulletRegex = /<li[^>]*class="[^"]*(?:spec|feature|item)[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
  let m;
  while ((m = bulletRegex.exec(html)) !== null) {
    const text = m[1].replace(/<[^>]+>/g, '').trim();
    if (text && text.length > 5 && text.length < 100) {
      specs.push(text);
    }
  }
  return specs.slice(0, 6);
}

function extractPriceFromHtml(html: string): number | null {
  const plainText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  // Strictly match explicit MRP / Maximum Retail Price labels so discounted selling prices or EMIs are never treated as MRP
  const mrpRegex = /(?:M\.?R\.?P\.?|Maximum Retail Price)\s*[:\-]?\s*(?:incl\.?\s*of\s*all\s*taxes)?\s*[:\-]?\s*(?:₹|Rs\.?|INR)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+)/i;
  const match = plainText.match(mrpRegex);
  if (match) {
    const clean = match[1].replace(/,/g, '');
    const num = parseFloat(clean);
    if (!isNaN(num) && num > 100) {
      return num;
    }
  }
  return null;
}
