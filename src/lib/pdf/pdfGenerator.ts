import puppeteer, { Browser } from 'puppeteer-core';
import fs from 'fs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import sharp from 'sharp';
import { Quotation } from '../types';
import { formatINR, numberToWordsINR } from '../utils/currency';

function findChromePath(): string | null {
  const paths = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of paths) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

/**
 * Robust image fetcher that downloads WebP/JPEG/PNG and converts to base64 PNG Data URL
 */
async function getBase64Image(url?: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'Referer': 'https://www.bosch-home.in/',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const rawBuffer = Buffer.from(arrayBuffer);
    const pngBuffer = await sharp(rawBuffer)
      .resize({ width: 300, height: 300, fit: 'inside' })
      .png()
      .toBuffer();
    return `data:image/png;base64,${pngBuffer.toString('base64')}`;
  } catch (e) {
    console.warn(`Failed to fetch image ${url}:`, e);
    return null;
  }
}

/**
 * Generates the clean, customer-facing HTML for the Quotation PDF.
 * - Authoritative company header: ONLY "HARITHA ENTERPRISES" (No Bosch/Siemens subtitle).
 * - Bosch/Siemens appear strictly in individual product BRAND columns.
 * - Exact terms & conditions and structured bank details at the bottom.
 * - Uses the final user-edited MRP, Best Price, and line totals.
 */
export async function generateQuotationHtml(quotation: Quotation): Promise<string> {
  const company = quotation.companyInfo;
  const customer = quotation.customer;
  const bank = quotation.bankDetails;

  // Pre-fetch all images to inline base64
  const base64Images = await Promise.all(
    quotation.items.map(async (item) => {
      if (item.imageUrl) {
        return await getBase64Image(item.imageUrl);
      }
      return null;
    })
  );

  const rowsHtml = quotation.items.map((item, idx) => {
    const imgData = base64Images[idx];

    const specsHtml = Array.isArray(item.specifications) && item.specifications.length > 0
      ? `<ul style="margin: 3px 0 0 0; padding-left: 14px; font-size: 8.5px; color: #475569; line-height: 1.35;">
          ${item.specifications.slice(0, 4).map(s => `<li>${s}</li>`).join('')}
        </ul>`
      : '';

    const imageHtml = imgData
      ? `<div style="width: 58px; height: 58px; margin: 0 auto; display: flex; align-items: center; justify-content: center; background: #ffffff; padding: 2px;">
          <img src="${imgData}" alt="${item.model}" style="max-width: 100%; max-height: 100%; object-fit: contain; display: block;" />
        </div>`
      : `<div style="width: 58px; height: 58px; margin: 0 auto; display: flex; align-items: center; justify-content: center; background: #f8fafc; font-size: 8px; color: #94a3b8; border: 1px dashed #cbd5e1; border-radius: 4px;">No Photo</div>`;

    const brandBadge = `<span style="display: inline-block; padding: 2.5px 7px; font-size: 8px; font-weight: 800; letter-spacing: 0.5px; color: #ffffff; background: #1e293b; border: 1px solid #0f172a; border-radius: 3px; text-transform: uppercase;">${item.brand}</span>`;

    return `
      <tr style="border-bottom: 1px solid #e2e8f0; ${idx % 2 === 1 ? 'background-color: #fafbfc;' : 'background-color: #ffffff;'}">
        <td style="padding: 6px 4px; text-align: center; font-weight: bold; color: #334155; font-size: 9.5px; vertical-align: middle;">${idx + 1}</td>
        <td style="padding: 6px 4px; text-align: center; vertical-align: middle;">${brandBadge}</td>
        <td style="padding: 6px 4px; text-align: center; font-weight: 600; font-size: 8.5px; color: #334155; text-transform: uppercase; vertical-align: middle;">${item.category}</td>
        <td style="padding: 6px 4px; text-align: center; font-family: 'Courier New', monospace; font-weight: 700; font-size: 9.5px; color: #0f172a; vertical-align: middle;">${item.model}</td>
        <td style="padding: 6px 4px; text-align: center; vertical-align: middle;">${imageHtml}</td>
        <td style="padding: 6px 8px; vertical-align: middle;">
          <div style="font-weight: 700; font-size: 9.5px; color: #0f172a; line-height: 1.25;">${item.productName}</div>
          ${specsHtml}
        </td>
        <td style="padding: 6px 4px; text-align: center; font-weight: 700; font-size: 9.5px; color: #0f172a; vertical-align: middle;">${item.qty}</td>
        <td style="padding: 6px 6px; text-align: right; font-size: 9px; color: #64748b; vertical-align: middle; white-space: nowrap;">${formatINR(item.mrp)}</td>
        <td style="padding: 6px 6px; text-align: right; font-weight: 700; font-size: 9.5px; color: #0f172a; vertical-align: middle; white-space: nowrap;">${formatINR(item.bestPrice)}</td>
        <td style="padding: 6px 8px; text-align: right; font-weight: 800; font-size: 10px; color: #0f172a; background-color: #f8fafc; vertical-align: middle; white-space: nowrap;">${formatINR(item.totalPrice)}</td>
      </tr>
    `;
  }).join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Quotation - ${quotation.quotationNumber}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 8mm 10mm 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      margin: 0;
      padding: 0;
      color: #0f172a;
      background: #ffffff;
      font-size: 9.5px;
    }
    .container {
      width: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 278mm;
    }
    .header-box {
      background: #0f172a;
      color: #ffffff;
      padding: 14px 18px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 3px solid #e11d48;
    }
    .company-title {
      font-size: 21px;
      font-weight: 900;
      letter-spacing: 0.8px;
      margin: 0;
      color: #ffffff;
      line-height: 1.1;
    }
    .store-subtitle {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.8px;
      margin-top: 3px;
      color: #cbd5e1;
      text-transform: uppercase;
    }
    .quotation-badge {
      background: #e11d48;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 1px;
      padding: 6px 16px;
      border-radius: 4px;
      text-transform: uppercase;
      box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    }
    .metadata-card {
      margin-top: 8px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
    }
    .meta-col {
      display: flex;
      flex-direction: column;
    }
    .meta-label {
      font-size: 7.5px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .meta-value-bold {
      font-size: 12px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 1px;
    }
    .meta-sub {
      font-size: 8.5px;
      color: #475569;
      margin-top: 2px;
    }
    .product-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      overflow: hidden;
    }
    .product-table th {
      background: #1e293b;
      color: #ffffff;
      font-weight: 700;
      font-size: 8.5px;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      padding: 7px 4px;
      border-right: 1px solid #334155;
    }
    .product-table th:last-child {
      border-right: none;
    }
    .product-table td {
      border-right: 1px solid #f1f5f9;
    }
    .product-table td:last-child {
      border-right: none;
    }
    .summary-bar {
      margin-top: 6px;
      padding: 7px 12px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .summary-left {
      display: flex;
      align-items: center;
      gap: 16px;
      font-size: 9.5px;
      font-weight: 600;
      color: #334155;
    }
    .summary-left strong {
      color: #0f172a;
    }
    .grand-total-badge {
      background: #0f172a;
      color: #ffffff;
      padding: 5px 14px;
      border-radius: 4px;
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.5px;
    }
    .words-line {
      margin-top: 3px;
      font-size: 8px;
      color: #64748b;
      font-style: italic;
    }
    .bottom-section {
      margin-top: 10px;
      page-break-inside: avoid;
      background: #fafbfc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 12px;
    }
    .notes-header {
      font-size: 9px;
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .notes-item {
      font-size: 8.5px;
      color: #334155;
      line-height: 1.35;
      margin-bottom: 2px;
    }
    .bank-table-wrapper {
      margin: 6px 0;
      max-width: 280px;
    }
    .bank-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #0f172a;
      background: #ffffff;
    }
    .bank-table td {
      border: 1px solid #0f172a;
      padding: 2.5px 6px;
      font-size: 8.5px;
      color: #0f172a;
      line-height: 1.25;
    }
    .bank-table td strong {
      font-weight: 800;
    }
    .signature-row {
      margin-top: 6px;
      display: flex;
      justify-content: flex-end;
      align-items: flex-end;
      padding-top: 4px;
    }
    .sign-box {
      text-align: right;
    }
    .sign-title {
      font-size: 9px;
      font-weight: 800;
      color: #0f172a;
    }
    .sign-sub {
      font-size: 7.5px;
      color: #64748b;
      margin-top: 14px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div>
      <!-- Header Box (Company & Selected Store) -->
      <div class="header-box">
        <div>
          <h1 class="company-title">${company.companyName || 'HARITHA ENTERPRISES'}</h1>
          <div class="store-subtitle">${quotation.store || quotation.customer.store || 'Whitefield'}</div>
        </div>
        <div>
          <div class="quotation-badge">QUOTATION</div>
        </div>
      </div>

      <!-- Customer & Metadata -->
      <div class="metadata-card">
        <div class="meta-col">
          <span class="meta-label">QUOTATION TO:</span>
          <span class="meta-value-bold">${customer.name || 'Valued Customer'}</span>
          ${(customer.phone || customer.email || customer.address)
            ? `<span class="meta-sub">${[customer.phone, customer.email, customer.address].filter(Boolean).join(' &nbsp;•&nbsp; ')}</span>`
            : ''
          }
        </div>
        <div class="meta-col" style="text-align: right;">
          <span class="meta-label">QUOTATION DETAILS:</span>
          <div style="margin-top: 2px;">
            <span style="font-size: 9px; font-weight: 600; color: #475569;">Quotation No:</span>
            <span style="font-family: 'Courier New', monospace; font-weight: 800; color: #e11d48; font-size: 10.5px;">${quotation.quotationNumber}</span>
          </div>
          <div style="margin-top: 1px;">
            <span style="font-size: 9px; font-weight: 600; color: #475569;">Date:</span>
            <span style="font-weight: 700; color: #0f172a; font-size: 9.5px;">${quotation.date}</span>
          </div>
        </div>
      </div>

      <!-- Products Table (NO Discount Column) -->
      <table class="product-table">
        <thead>
          <tr>
            <th style="width: 4%; text-align: center;">SL</th>
            <th style="width: 9%; text-align: center;">BRAND</th>
            <th style="width: 10%; text-align: center;">CATEGORY</th>
            <th style="width: 13%; text-align: center;">MODEL</th>
            <th style="width: 11%; text-align: center;">IMAGE</th>
            <th style="width: 29%; text-align: left; padding-left: 8px;">PRODUCT & SPECIFICATIONS</th>
            <th style="width: 5%; text-align: center;">QTY</th>
            <th style="width: 9%; text-align: right; padding-right: 6px;">MRP</th>
            <th style="width: 10%; text-align: right; padding-right: 6px;">BEST PRICE</th>
            <th style="width: 10%; text-align: right; padding-right: 8px;">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <!-- Grand Total Summary Bar -->
      <div class="summary-bar">
        <div class="summary-left">
          <span>Total Units: <strong>${quotation.totalQty}</strong></span>
          <span>Total MRP: <strong>${formatINR(quotation.totalMrp)}</strong></span>
        </div>
        <div class="grand-total-badge">
          GRAND TOTAL: ${formatINR(quotation.grandTotal)}
        </div>
      </div>
      <div class="words-line">
        <strong>Amount in Words:</strong> ${numberToWordsINR(quotation.grandTotal)}
      </div>
    </div>

    <!-- Bottom Section: Exact Reference Notes & Bank Details Box -->
    <div class="bottom-section">
      <div class="notes-header">NOTE:</div>
      <div class="notes-item">1. Goods once sold will not be taken back or exchanged.</div>
      <div class="notes-item">2. Our responsibility ceases with the delivery of the product.</div>
      <div class="notes-item">3. 100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc</div>
      
      <!-- Structured Bank Details Table -->
      <div class="bank-table-wrapper">
        <table class="bank-table">
          <tbody>
            <tr>
              <td><strong>Name:</strong> ${bank.accountName || 'HARITHA ENTERPRISES'}</td>
            </tr>
            <tr>
              <td><strong>Account number:</strong> ${bank.accountNumber || '10240352737'}</td>
            </tr>
            <tr>
              <td><strong>IFSC:</strong> ${bank.ifscCode || 'IDFB0080153'}</td>
            </tr>
            <tr>
              <td><strong>SWIFT code:</strong> ${bank.swiftCode || 'IDFBINBBMUM'}</td>
            </tr>
            <tr>
              <td><strong>Bank name:</strong> ${bank.bankName || 'IDFC FIRST'}</td>
            </tr>
            <tr>
              <td><strong>Branch:</strong> ${bank.branch || 'Whitefield Branch'}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="notes-item">4. Delivery of the products will be given to ground floor only.</div>
      <div class="notes-item">5. For buildings where the service lift / escalator is not available and manual lifting is required labour charges of Rs 250/- per floor per appliances after ground floor shall be paid by the customer.</div>
      <div class="notes-item">6. Prices may vary from time to time , subjected to billing date .</div>
      <div class="notes-item">7. Subjected to Bangalore jurisdiction</div>
      <div class="notes-item">8. Transportation Extra</div>
      <div class="notes-item">9. Quotation valid for 7days only</div>

      <!-- Signature Area -->
      <div class="signature-row">
        <div class="sign-box">
          <div class="sign-title">For ${company.companyName || 'HARITHA ENTERPRISES'}</div>
          <div class="sign-sub">Authorized Signatory</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * Generates high-fidelity vector A4 PDF using Headless Chrome / Puppeteer,
 * with graceful fallback to jsPDF if browser is unavailable.
 */
export async function generateQuotationPdf(quotation: Quotation): Promise<Buffer> {
  const chromePath = findChromePath();
  const htmlContent = await generateQuotationHtml(quotation);

  if (chromePath) {
    let browser: Browser | null = null;
    try {
      browser = await puppeteer.launch({
        executablePath: chromePath,
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--font-render-hinting=none',
        ],
      });

      const page = await browser.newPage();
      await page.setContent(htmlContent, { waitUntil: 'load', timeout: 15000 });

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: '8mm',
          right: '8mm',
          bottom: '8mm',
          left: '8mm',
        },
      });

      await browser.close();
      return Buffer.from(pdfBuffer);
    } catch (err) {
      if (browser) {
        try { await browser.close(); } catch (e) {}
      }
      console.warn('Puppeteer generation error, falling back to jsPDF:', err);
    }
  }

  // Fallback jsPDF implementation
  return generateJsPdfFallback(quotation);
}

async function generateJsPdfFallback(quotation: Quotation): Promise<Buffer> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 8;

  // Header (ONLY HARITHA ENTERPRISES & Store)
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, margin, pageWidth - margin * 2, 16, 'F');
  doc.setFillColor(225, 29, 72);
  doc.rect(margin, margin + 15, pageWidth - margin * 2, 1, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(quotation.companyInfo.companyName || 'HARITHA ENTERPRISES', margin + 4, margin + 7.5);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(203, 213, 225);
  doc.text((quotation.store || quotation.customer.store || 'Whitefield').toUpperCase(), margin + 4, margin + 12);

  // Quotation Badge
  doc.setFillColor(225, 29, 72);
  doc.rect(pageWidth - margin - 35, margin + 2, 31, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('QUOTATION', pageWidth - margin - 19.5, margin + 8.5, { align: 'center' });

  // Metadata Card
  const metaY = margin + 17;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, metaY, pageWidth - margin * 2, 15, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.text('QUOTATION TO:', margin + 3, metaY + 4.5);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(quotation.customer.name || 'Valued Customer', margin + 3, metaY + 8.5);

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  const custLine = [quotation.customer.phone, quotation.customer.email, quotation.customer.address].filter(Boolean).join(' • ');
  if (custLine) {
    doc.text(custLine, margin + 3, metaY + 12.5);
  }

  const rX = pageWidth - margin - 55;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('QUOTATION DETAILS:', rX, metaY + 4.5);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text(`No: ${quotation.quotationNumber}`, rX, metaY + 8.5);
  doc.text(`Date: ${quotation.date}`, rX, metaY + 12.5);

  // Preload images
  const imagesMap: { [key: number]: string } = {};
  await Promise.all(
    quotation.items.map(async (item, idx) => {
      if (item.imageUrl) {
        const base64 = await getBase64Image(item.imageUrl);
        if (base64) imagesMap[idx] = base64;
      }
    })
  );

  // Table without Discount column
  const tableData = quotation.items.map((item, idx) => {
    const specsText = Array.isArray(item.specifications) && item.specifications.length > 0
      ? item.specifications.slice(0, 3).map(s => `• ${s}`).join('\n')
      : '';

    return [
      (idx + 1).toString(),
      item.brand,
      item.category,
      item.model,
      '',
      `${item.productName}${specsText ? '\n' + specsText : ''}`,
      item.qty.toString(),
      formatINR(item.mrp),
      formatINR(item.bestPrice),
      formatINR(item.totalPrice),
    ];
  });

  autoTable(doc, {
    startY: metaY + 17,
    margin: { left: margin, right: margin, bottom: 50 },
    head: [[
      'SL', 'BRAND', 'CATEGORY', 'MODEL', 'IMAGE', 'PRODUCT & SPECIFICATIONS', 'QTY', 'MRP', 'BEST PRICE', 'TOTAL'
    ]],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      valign: 'middle',
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [15, 23, 42],
      valign: 'middle',
      cellPadding: 2,
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 17 },
      2: { halign: 'center', cellWidth: 20 },
      3: { halign: 'center', fontStyle: 'bold', cellWidth: 24 },
      4: { halign: 'center', cellWidth: 20, minCellHeight: 18 },
      5: { halign: 'left', cellWidth: 'auto' },
      6: { halign: 'center', fontStyle: 'bold', cellWidth: 10 },
      7: { halign: 'right', cellWidth: 20 },
      8: { halign: 'right', fontStyle: 'bold', cellWidth: 21 },
      9: { halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 22 },
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const imgBase64 = imagesMap[data.row.index];
        if (imgBase64) {
          try {
            const size = Math.min(data.cell.width - 2, data.cell.height - 2);
            const x = data.cell.x + (data.cell.width - size) / 2;
            const y = data.cell.y + (data.cell.height - size) / 2;
            doc.addImage(imgBase64, 'PNG', x, y, size, size, undefined, 'FAST');
          } catch (e) {}
        }
      }
    },
  });

  let finalY = (doc as any).lastAutoTable.finalY + 3;
  if (finalY > pageHeight - 65) {
    doc.addPage();
    finalY = margin + 5;
  }

  // Summary
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, finalY, pageWidth - margin * 2, 11, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Units: ${quotation.totalQty}`, margin + 4, finalY + 4.5);
  doc.text(`Total MRP: ${formatINR(quotation.totalMrp)}`, margin + 35, finalY + 4.5);

  doc.setFillColor(15, 23, 42);
  doc.rect(pageWidth - margin - 58, finalY + 1.5, 55, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.5);
  doc.text(`GRAND TOTAL: ${formatINR(quotation.grandTotal)}`, pageWidth - margin - 30.5, finalY + 6.8, { align: 'center' });

  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'italic');
  doc.text(`Amount in Words: ${numberToWordsINR(quotation.grandTotal)}`, margin + 4, finalY + 9);

  finalY += 13;

  // Notes and Bank Box at bottom
  doc.setFillColor(250, 251, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, finalY, pageWidth - margin * 2, 45, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('NOTE:', margin + 3, finalY + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(51, 65, 85);
  doc.text('1. Goods once sold will not be taken back or exchanged.', margin + 3, finalY + 7.5);
  doc.text('2. Our responsibility ceases with the delivery of the product.', margin + 3, finalY + 10.5);
  doc.text("3. 100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc", margin + 3, finalY + 13.5);

  // Bank table
  const bY = finalY + 15.5;
  doc.setDrawColor(15, 23, 42);
  doc.rect(margin + 3, bY, 70, 16);
  doc.text(`Name: ${quotation.bankDetails.accountName || 'HARITHA ENTERPRISES'}`, margin + 5, bY + 3);
  doc.text(`Account number: ${quotation.bankDetails.accountNumber || '10240352737'}`, margin + 5, bY + 5.5);
  doc.text(`IFSC: ${quotation.bankDetails.ifscCode || 'IDFB0080153'}`, margin + 5, bY + 8);
  doc.text(`SWIFT code: ${quotation.bankDetails.swiftCode || 'IDFBINBBMUM'}`, margin + 5, bY + 10.5);
  doc.text(`Bank name: ${quotation.bankDetails.bankName || 'IDFC FIRST'}`, margin + 5, bY + 13);
  doc.text(`Branch: ${quotation.bankDetails.branch || 'Whitefield Branch'}`, margin + 5, bY + 15.5);

  const n2Y = bY + 18.5;
  doc.text('4. Delivery of the products will be given to ground floor only.', margin + 3, n2Y);
  doc.text('5. For buildings where the service lift / escalator is not available and manual lifting is required labour charges of Rs 250/- per floor per appliances after ground floor shall be paid by the customer.', margin + 3, n2Y + 3);
  doc.text('6. Prices may vary from time to time , subjected to billing date .', margin + 3, n2Y + 6);
  doc.text('7. Subjected to Bangalore jurisdiction', margin + 3, n2Y + 9);
  doc.text('8. Transportation Extra', margin + 3, n2Y + 12);
  doc.text('9. Quotation valid for 7days only', margin + 3, n2Y + 15);

  // Signatory
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(`For ${quotation.companyInfo.companyName || 'HARITHA ENTERPRISES'}`, pageWidth - margin - 5, n2Y + 10, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.text('Authorized Signatory', pageWidth - margin - 5, n2Y + 15, { align: 'right' });

  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(`Haritha Enterprises — Page ${i} of ${totalPages}`, pageWidth / 2, pageHeight - 3, { align: 'center' });
  }

  const arr = doc.output('arraybuffer');
  return Buffer.from(arr);
}
