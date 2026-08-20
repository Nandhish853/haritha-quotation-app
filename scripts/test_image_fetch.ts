import { searchOfficialProduct } from '../src/lib/services/productSearchService';
import sharp from 'sharp';

async function testFetchImage() {
  const p = await searchOfficialProduct('SMS6ZCW37Q');
  console.log('Product:', p.product?.productName, '| Image URL:', p.product?.imageUrl);

  if (p.product?.imageUrl) {
    const res = await fetch(p.product.imageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      }
    });
    console.log('Fetch status:', res.status, res.headers.get('content-type'));
    const arrayBuffer = await res.arrayBuffer();
    const rawBuf = Buffer.from(arrayBuffer);
    const pngBuf = await sharp(rawBuf).resize({ width: 300, height: 300, fit: 'inside' }).png().toBuffer();
    console.log('Converted PNG Buffer bytes:', pngBuf.length);
    console.log('Base64 length:', pngBuf.toString('base64').length);
  }
}

testFetchImage().catch(console.error);
