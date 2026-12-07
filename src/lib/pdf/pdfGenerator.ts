import puppeteer, { Browser } from 'puppeteer-core';
import fs from 'fs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import sharp from 'sharp';
import { Quotation } from '../types';
import { formatINR, numberToWordsINR } from '../utils/currency';
import { formatFollowUpDate } from '../utils/filename';
import { NOTO_SANS_REGULAR_B64, NOTO_SANS_BOLD_B64 } from '../fonts/notoSansBase64';
import { HARITHA_LOGO_PNG_B64 } from '../assets/harithaLogoBase64';
import {
  BOSCH_LOGO_SVG_B64,
  SIEMENS_LOGO_SVG_B64,
  BOSCH_LOGO_PNG_B64,
  SIEMENS_LOGO_PNG_B64,
  BOSCH_LOGO_ASPECT,
  SIEMENS_LOGO_ASPECT,
} from '../assets/brandLogosBase64';

interface EmbeddedImageData {
  htmlDataUrl: string;
  pdfDataUrl: string;
  pdfFormat: 'PNG' | 'JPEG';
  width: number;
  height: number;
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
 * High-quality image fetcher that preserves full official resolution and original aspect ratio.
 * - Preserves original JPEG / PNG bytes without recompression or downscaling.
 * - For WebP/AVIF, serves native WebP to Chromium HTML and converts at full resolution to lossless PNG
 *   (or 4:4:4 quality-95 JPEG only when multi-item PDF payload size requires staying under serverless limits).
 */
async function fetchHighQualityImage(url?: string | null, itemCount: number = 1): Promise<EmbeddedImageData | null> {
  if (!url) return null;
  try {
    let rawBuffer: Buffer;
    if (url.startsWith('data:image/')) {
      const commaIdx = url.indexOf(',');
      if (commaIdx === -1) return null;
      rawBuffer = Buffer.from(url.slice(commaIdx + 1), 'base64');
    } else {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          'Referer': 'https://www.bosch-home.in/',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return null;
      const arrayBuffer = await res.arrayBuffer();
      rawBuffer = Buffer.from(arrayBuffer);
    }

    const meta = await sharp(rawBuffer).metadata();
    const width = meta.width || 1000;
    const height = meta.height || 1000;
    const fmt = (meta.format || '').toLowerCase();

    if (fmt === 'jpeg' || fmt === 'jpg') {
      const b64 = `data:image/jpeg;base64,${rawBuffer.toString('base64')}`;
      return { htmlDataUrl: b64, pdfDataUrl: b64, pdfFormat: 'JPEG', width, height };
    }

    if (fmt === 'png') {
      const b64 = `data:image/png;base64,${rawBuffer.toString('base64')}`;
      return { htmlDataUrl: b64, pdfDataUrl: b64, pdfFormat: 'PNG', width, height };
    }

    const htmlDataUrl = fmt === 'webp'
      ? `data:image/webp;base64,${rawBuffer.toString('base64')}`
      : `data:image/png;base64,${(await sharp(rawBuffer).png({ compressionLevel: 9 }).toBuffer()).toString('base64')}`;

    // Convert at FULL original resolution (no resize/downscale)
    const pngBuffer = await sharp(rawBuffer).png({ compressionLevel: 9 }).toBuffer();
    if (itemCount > 3 && pngBuffer.length > 750_000) {
      const hqJpegBuffer = await sharp(rawBuffer)
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 95, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toBuffer();
      return {
        htmlDataUrl,
        pdfDataUrl: `data:image/jpeg;base64,${hqJpegBuffer.toString('base64')}`,
        pdfFormat: 'JPEG',
        width,
        height,
      };
    }

    return {
      htmlDataUrl,
      pdfDataUrl: `data:image/png;base64,${pngBuffer.toString('base64')}`,
      pdfFormat: 'PNG',
      width,
      height,
    };
  } catch (e) {
    console.warn(`Failed to fetch image ${url}:`, e);
    return null;
  }
}

/**
 * Generates the clean, customer-facing HTML for the Quotation PDF.
 * - Perfectly balanced A4 layout with consistent 8mm margins.
 * - Fixed column widths totaling 100%.
 * - Company header: ONLY "HARITHA ENTERPRISES" with Store name directly below.
 * - Right-aligned currency numbers and centered images.
 */
function renderBrandBadgeHtml(brand: string): string {
  const upper = String(brand || '').toUpperCase().trim();
  if (upper === 'BOSCH') {
    return `<div class="brand-logo-wrap"><img src="${BOSCH_LOGO_SVG_B64}" alt="BOSCH" class="brand-logo-img brand-logo-bosch" /><span class="sr-only">BOSCH</span></div>`;
  }
  if (upper === 'SIEMENS') {
    return `<div class="brand-logo-wrap"><img src="${SIEMENS_LOGO_SVG_B64}" alt="SIEMENS" class="brand-logo-img brand-logo-siemens" /><span class="sr-only">SIEMENS</span></div>`;
  }
  return `<span class="brand-badge">${escapeHtml(upper || 'OTHER')}</span>`;
}

export async function generateQuotationHtml(quotation: Quotation): Promise<string> {
  const company = quotation.companyInfo;
  const customer = quotation.customer;
  const bank = quotation.bankDetails;
  const storeName = (quotation.store || customer.store || 'Whitefield').toUpperCase();
  const salesPersonName = (quotation.salesPersonName ?? customer.salesPersonName ?? '').trim();
  const quotationCreatedBy = (quotation.quotationCreatedBy ?? customer.quotationCreatedBy ?? '').trim();
  const referenceArchitectName = (quotation.referenceArchitectName ?? customer.referenceArchitectName ?? '').trim();
  const rawFollowUpDate = (quotation.nextFollowUpDate ?? customer.nextFollowUpDate ?? '').trim();
  const nextFollowUpDate = formatFollowUpDate(rawFollowUpDate);

  // Pre-fetch all images at full official resolution
  const embeddedImages = await Promise.all(
    quotation.items.map(async (item) => {
      if (item.imageUrl) {
        return await fetchHighQualityImage(item.imageUrl, quotation.items.length);
      }
      return null;
    })
  );

  const rowsHtml = quotation.items.map((item, idx) => {
    const imgData = embeddedImages[idx];

    const specsHtml = Array.isArray(item.specifications) && item.specifications.length > 0
      ? `<ul class="specs-list">
          ${item.specifications.slice(0, 4).map(s => `<li>${escapeHtml(s)}</li>`).join('')}
        </ul>`
      : '';

    const imageHtml = imgData
      ? `<div class="img-box">
          <img src="${imgData.htmlDataUrl}" alt="${escapeHtml(item.model)}" class="prod-img" />
        </div>`
      : `<div class="no-img-box">No Photo</div>`;

    const brandBadge = renderBrandBadgeHtml(item.brand);

    return `
      <tr class="item-row ${idx % 2 === 1 ? 'even-row' : ''}">
        <td class="col-sl">${idx + 1}</td>
        <td class="col-brand">${brandBadge}</td>
        <td class="col-cat">${escapeHtml(item.category)}</td>
        <td class="col-model">${escapeHtml(item.model)}</td>
        <td class="col-img">${imageHtml}</td>
        <td class="col-desc">
          <div class="prod-title">${escapeHtml(item.productName)}</div>
          ${specsHtml}
        </td>
        <td class="col-qty">${item.qty}</td>
        <td class="col-mrp">${formatINR(item.mrp)}</td>
        <td class="col-price">${formatINR(item.bestPrice)}</td>
        <td class="col-total">${formatINR(item.totalPrice)}</td>
      </tr>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Quotation - ${quotation.quotationNumber}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 8mm 8mm 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 9.5px;
      line-height: 1.35;
      width: 100%;
    }
    .page-container {
      width: 100%;
      max-width: 194mm;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .top-content {
      width: 100%;
    }

    /* 1. Header Box */
    .header-box {
      background: #0f172a;
      color: #ffffff;
      padding: 10px 14px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 3px solid #e11d48;
    }
    .header-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .header-logo {
      height: 34px;
      width: auto;
      display: block;
      border-radius: 4px;
      background: #000000;
      border: 1px solid #334155;
    }
    .company-title {
      font-size: 20px;
      font-weight: 900;
      letter-spacing: 0.8px;
      margin: 0;
      color: #ffffff;
      line-height: 1.1;
      text-transform: uppercase;
    }
    .store-subtitle {
      font-size: 10.5px;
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
      box-shadow: 0 1px 3px rgba(0,0,0,0.25);
    }

    /* 2. Metadata Card */
    .metadata-card {
      margin-top: 8px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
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
      margin-bottom: 2px;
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
    .meta-detail-row {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 6px;
      margin-top: 1.5px;
      font-size: 9px;
    }

    /* 3. Product Table */
    .product-table {
      width: 100%;
      table-layout: fixed;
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
      font-size: 8px;
      letter-spacing: 0.3px;
      text-transform: uppercase;
      padding: 6px 3px;
      border-right: 1px solid #334155;
      text-align: center;
      vertical-align: middle;
    }
    .product-table th:last-child {
      border-right: none;
    }
    .item-row {
      border-bottom: 1px solid #e2e8f0;
      page-break-inside: avoid;
    }
    .even-row {
      background-color: #fafbfc;
    }
    .product-table td {
      border-right: 1px solid #f1f5f9;
      padding: 5px 3px;
      vertical-align: middle;
      font-size: 8.5px;
    }
    .product-table td:last-child {
      border-right: none;
    }

    /* Column Widths (Sum = 100%) */
    .col-sl { width: 5%; text-align: center; font-weight: bold; color: #334155; }
    .col-brand { width: 10%; text-align: center; }
    .col-cat { width: 10%; text-align: center; font-weight: 600; font-size: 8px; color: #334155; text-transform: uppercase; word-break: break-word; }
    .col-model { width: 12%; text-align: center; font-family: 'Courier New', monospace; font-weight: 700; font-size: 8.5px; color: #0f172a; word-break: break-all; }
    .col-img { width: 11%; text-align: center; }
    .col-desc { width: 22%; text-align: left; padding-left: 6px !important; padding-right: 6px !important; }
    .col-qty { width: 5%; text-align: center; font-weight: 700; color: #0f172a; }
    .col-mrp { width: 8.5%; text-align: right; font-size: 8px; color: #64748b; padding-right: 5px !important; white-space: nowrap; }
    .col-price { width: 8.5%; text-align: right; font-weight: 700; font-size: 8.5px; color: #0f172a; padding-right: 5px !important; white-space: nowrap; }
    .col-total { width: 8%; text-align: right; font-weight: 800; font-size: 9px; color: #0f172a; background-color: #f8fafc; padding-right: 6px !important; white-space: nowrap; }

    .brand-logo-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      padding: 2px 2px;
    }
    .brand-logo-img {
      display: block;
      max-width: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
    }
    .brand-logo-bosch {
      max-height: 14px;
    }
    .brand-logo-siemens {
      max-height: 10.5px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .brand-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 2px 6px;
      font-size: 7.5px;
      font-weight: 900;
      letter-spacing: 0.5px;
      color: #ffffff;
      background: #1e293b;
      border: 1px solid #0f172a;
      border-radius: 3px;
      text-transform: uppercase;
      line-height: 1;
    }
    .img-box {
      width: 48px;
      height: 48px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
      padding: 1px;
    }
    .prod-img {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      display: block;
    }
    .no-img-box {
      width: 48px;
      height: 48px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #f8fafc;
      font-size: 7.5px;
      color: #94a3b8;
      border: 1px dashed #cbd5e1;
      border-radius: 3px;
    }
    .prod-title {
      font-weight: 700;
      font-size: 8.5px;
      color: #0f172a;
      line-height: 1.2;
    }
    .specs-list {
      margin: 2px 0 0 0;
      padding-left: 12px;
      font-size: 7.5px;
      color: #475569;
      line-height: 1.25;
    }

    /* 4. Summary Bar */
    .summary-bar {
      margin-top: 6px;
      padding: 6px 10px;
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
      font-size: 9px;
      font-weight: 600;
      color: #334155;
    }
    .summary-left strong {
      color: #0f172a;
    }
    .grand-total-badge {
      background: #0f172a;
      color: #ffffff;
      padding: 4.5px 12px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.5px;
    }
    .words-line {
      margin-top: 3px;
      font-size: 7.5px;
      color: #64748b;
      font-style: italic;
    }

    /* 5. Bottom Section (Notes, Bank Table, Signature) */
    .bottom-section {
      margin-top: 8px;
      page-break-inside: avoid;
      background: #fafbfc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 12px;
    }
    .notes-header {
      font-size: 8.5px;
      font-weight: 800;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 3px;
    }
    .notes-item {
      font-size: 7.5px;
      color: #334155;
      line-height: 1.3;
      margin-bottom: 1.5px;
    }
    .bank-table-wrapper {
      margin: 4px 0;
      max-width: 270px;
    }
    .bank-table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #0f172a;
      background: #ffffff;
    }
    .bank-table td {
      border: 1px solid #0f172a;
      padding: 2px 6px;
      font-size: 7.5px;
      color: #0f172a;
      line-height: 1.2;
    }
    .bank-table td strong {
      font-weight: 800;
    }
    .signature-row {
      margin-top: 4px;
      display: flex;
      justify-content: flex-end;
      align-items: flex-end;
      padding-top: 2px;
    }
    .sign-box {
      text-align: right;
    }
    .sign-title {
      font-size: 8.5px;
      font-weight: 800;
      color: #0f172a;
    }
    .sign-sub {
      font-size: 7px;
      color: #64748b;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="page-container">
    <div class="top-content">
      <!-- Header Box (Company & Store) -->
      <div class="header-box">
        <div class="header-brand">
          <img src="${HARITHA_LOGO_PNG_B64}" alt="Haritha Enterprises Logo" class="header-logo" />
          <div>
            <h1 class="company-title">${company.companyName || 'HARITHA ENTERPRISES'}</h1>
            <div class="store-subtitle">${storeName}</div>
          </div>
        </div>
        <div>
          <div class="quotation-badge">QUOTATION</div>
        </div>
      </div>

      <!-- Customer & Metadata Card -->
      <div class="metadata-card">
        <div class="meta-col" style="max-width: 58%;">
          ${salesPersonName ? `<div class="meta-sub" style="margin-top: 0; margin-bottom: 1.5px;"><span style="color: #64748b; font-weight: 700;">Sales Person:</span> <strong style="color: #0f172a;">${escapeHtml(salesPersonName)}</strong></div>` : ''}
          ${quotationCreatedBy ? `<div class="meta-sub" style="margin-top: 0; margin-bottom: 3px;"><span style="color: #64748b; font-weight: 700;">Quotation Created By:</span> <strong style="color: #0f172a;">${escapeHtml(quotationCreatedBy)}</strong></div>` : ''}
          <span class="meta-label">QUOTATION TO:</span>
          <span class="meta-value-bold">${escapeHtml(customer.name || 'Valued Customer')}</span>
          ${(customer.phone || customer.email || customer.address)
            ? `<span class="meta-sub">${[customer.phone, customer.email, customer.address].filter(Boolean).map(escapeHtml).join(' &nbsp;•&nbsp; ')}</span>`
            : ''
          }
        </div>
        <div class="meta-col" style="text-align: right; max-width: 40%;">
          <span class="meta-label">QUOTATION DETAILS:</span>
          <div class="meta-detail-row">
            <span style="color: #64748b; font-weight: 600;">Quotation No:</span>
            <span style="font-family: 'Courier New', monospace; font-weight: 800; color: #e11d48; font-size: 10px;">${escapeHtml(quotation.quotationNumber)}</span>
          </div>
          <div class="meta-detail-row">
            <span style="color: #64748b; font-weight: 600;">Date:</span>
            <span style="font-weight: 700; color: #0f172a; font-size: 9px;">${escapeHtml(quotation.date)}</span>
          </div>
          ${referenceArchitectName ? `
          <div class="meta-detail-row">
            <span style="color: #64748b; font-weight: 600;">Ref. Architect:</span>
            <span style="font-weight: 700; color: #0f172a; font-size: 8.5px;">${escapeHtml(referenceArchitectName)}</span>
          </div>` : ''}
          ${nextFollowUpDate ? `
          <div class="meta-detail-row">
            <span style="color: #64748b; font-weight: 600;">Next Follow-up:</span>
            <span style="font-weight: 700; color: #0f172a; font-size: 8.5px;">${escapeHtml(nextFollowUpDate)}</span>
          </div>` : ''}
        </div>
      </div>

      <!-- Product Table -->
      <table class="product-table">
        <thead>
          <tr>
            <th class="col-sl">SL.</th>
            <th class="col-brand">BRAND</th>
            <th class="col-cat">CATEGORY</th>
            <th class="col-model">MODEL</th>
            <th class="col-img">IMAGE</th>
            <th class="col-desc">PRODUCT &amp; SPECIFICATIONS</th>
            <th class="col-qty">QTY</th>
            <th class="col-mrp">MRP (₹)</th>
            <th class="col-price">BEST PRICE (₹)</th>
            <th class="col-total">TOTAL (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <!-- Summary Bar -->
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

    <!-- Bottom Section (Notes & Bank Details & Signature) -->
    <div class="bottom-section">
      <div class="notes-header">NOTE:</div>
      <div class="notes-item">1. Goods once sold will not be taken back or exchanged.</div>
      <div class="notes-item">2. Our responsibility ceases with the delivery of the product.</div>
      <div class="notes-item">3. 100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT &amp; online Transfer can be done directly to our current acc</div>
      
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
      <div class="notes-item">10. Prices are generated automatically. Please verify with the store.</div>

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
</html>`;
}

/**
 * Generates high-fidelity vector A4 PDF using Headless Chrome / Puppeteer,
 * with graceful fallback to jsPDF with embedded Unicode fonts if browser is unavailable.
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

  // Fallback jsPDF implementation with embedded Unicode fonts
  return generateJsPdfFallback(quotation);
}

/**
 * Pure JavaScript jsPDF Vector Engine for Serverless Deployments.
 * Precision-aligned to 194mm printable width on A4 with embedded Unicode NotoSans font.
 */
export async function generateJsPdfFallback(quotation: Quotation): Promise<Buffer> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Embed NotoSans TrueType font for native Unicode and Rupee (₹) symbol support
  try {
    doc.addFileToVFS('NotoSans-Regular.ttf', NOTO_SANS_REGULAR_B64);
    doc.addFileToVFS('NotoSans-Bold.ttf', NOTO_SANS_BOLD_B64);
    doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
    doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
    doc.setFont('NotoSans', 'normal');
  } catch (e) {
    console.warn('Failed to embed NotoSans font, using default:', e);
  }

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 8;
  const contentWidth = pageWidth - margin * 2; // 194mm

  const storeName = (quotation.store || quotation.customer.store || 'Whitefield').toUpperCase();
  const salesPersonName = (quotation.salesPersonName ?? quotation.customer.salesPersonName ?? '').trim();
  const quotationCreatedBy = (quotation.quotationCreatedBy ?? quotation.customer.quotationCreatedBy ?? '').trim();
  const referenceArchitectName = (quotation.referenceArchitectName ?? quotation.customer.referenceArchitectName ?? '').trim();
  const rawFollowUpDate = (quotation.nextFollowUpDate ?? quotation.customer.nextFollowUpDate ?? '').trim();
  const nextFollowUpDate = formatFollowUpDate(rawFollowUpDate);

  // 1. Header (Logo + HARITHA ENTERPRISES & Store)
  doc.setFillColor(15, 23, 42); // #0f172a
  doc.rect(margin, margin, contentWidth, 15, 'F');
  doc.setFillColor(225, 29, 72); // #e11d48
  doc.rect(margin, margin + 14.2, contentWidth, 0.8, 'F');

  // Haritha Logo in header (preserves 6256:4024 aspect ratio ~1.555)
  try {
    doc.addImage(HARITHA_LOGO_PNG_B64, 'PNG', margin + 3, margin + 1.8, 16.5, 10.6, undefined, 'SLOW');
  } catch (e) {}

  doc.setTextColor(255, 255, 255);
  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(15);
  doc.text(quotation.companyInfo.companyName || 'HARITHA ENTERPRISES', margin + 22, margin + 7.5);

  doc.setFontSize(8.5);
  doc.setFont('NotoSans', 'bold');
  doc.setTextColor(203, 213, 225);
  doc.text(storeName, margin + 22, margin + 12);

  // Quotation Badge
  doc.setFillColor(225, 29, 72);
  doc.roundedRect(pageWidth - margin - 32, margin + 3, 28, 9, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(8);
  doc.text('QUOTATION', pageWidth - margin - 18, margin + 8.5, { align: 'center' });

  // 2. Metadata Card (Dynamic Height to Fit Optional & New Fields Cleanly)
  const metaY = margin + 17;
  const leftX = margin + 3;
  const leftMaxW = 108;
  const rightEdge = pageWidth - margin - 3;

  doc.setFont('NotoSans', 'normal');
  doc.setFontSize(7.5);
  const custLine = [quotation.customer.phone, quotation.customer.email, quotation.customer.address].filter(Boolean).join(' • ');
  const wrappedCustLines: string[] = custLine ? doc.splitTextToSize(custLine, leftMaxW) : [];

  // Calculate required height for Left and Right columns
  let leftHeight = 3; // top padding
  if (salesPersonName) leftHeight += 3.6;
  if (quotationCreatedBy) leftHeight += 3.6;
  leftHeight += 3.2; // QUOTATION TO:
  leftHeight += 4.2; // Customer Name
  if (wrappedCustLines.length > 0) leftHeight += wrappedCustLines.length * 3.2;
  leftHeight += 2.2; // bottom padding

  let rightHeight = 3; // top padding
  rightHeight += 3.4; // QUOTATION DETAILS:
  rightHeight += 3.8; // Quotation No
  rightHeight += 3.6; // Date
  if (referenceArchitectName) rightHeight += 3.6;
  if (nextFollowUpDate) rightHeight += 3.6;
  rightHeight += 2.2; // bottom padding

  const metaBoxHeight = Math.max(15, leftHeight, rightHeight);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, metaY, contentWidth, metaBoxHeight, 1, 1, 'FD');

  // Render Left Column
  let curLeftY = metaY + 4;
  if (salesPersonName) {
    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Sales Person:', leftX, curLeftY);
    const labelW = doc.getTextWidth('Sales Person: ');
    doc.setFont('NotoSans', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(salesPersonName, leftX + labelW, curLeftY);
    curLeftY += 3.6;
  }

  if (quotationCreatedBy) {
    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text('Created By:', leftX, curLeftY);
    const labelW = doc.getTextWidth('Created By: ');
    doc.setFont('NotoSans', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(quotationCreatedBy, leftX + labelW, curLeftY);
    curLeftY += 3.6;
  }

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7);
  doc.setFont('NotoSans', 'bold');
  doc.text('QUOTATION TO:', leftX, curLeftY);
  curLeftY += 3.8;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('NotoSans', 'bold');
  doc.text(quotation.customer.name || 'Valued Customer', leftX, curLeftY);
  curLeftY += 3.6;

  if (wrappedCustLines.length > 0) {
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(7.3);
    doc.setFont('NotoSans', 'normal');
    doc.text(wrappedCustLines, leftX, curLeftY);
  }

  // Render Right Column (Right-aligned values to prevent overflow)
  let curRightY = metaY + 4;
  doc.setTextColor(100, 116, 139);
  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(7);
  doc.text('QUOTATION DETAILS:', rightEdge, curRightY, { align: 'right' });
  curRightY += 3.8;

  const drawRightRow = (label: string, value: string, valueColor: [number, number, number], valueSize: number) => {
    doc.setFont('NotoSans', 'bold');
    doc.setFontSize(valueSize);
    doc.setTextColor(...valueColor);
    const valW = doc.getTextWidth(value);
    doc.text(value, rightEdge, curRightY, { align: 'right' });

    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(71, 85, 105);
    doc.text(label, rightEdge - valW - 1.5, curRightY, { align: 'right' });
    curRightY += 3.6;
  };

  drawRightRow('Quotation No:', quotation.quotationNumber, [225, 29, 72], 8.5);
  drawRightRow('Date:', quotation.date, [15, 23, 42], 8);
  if (referenceArchitectName) {
    drawRightRow('Ref. Architect:', referenceArchitectName, [15, 23, 42], 7.5);
  }
  if (nextFollowUpDate) {
    drawRightRow('Next Follow-up:', nextFollowUpDate, [15, 23, 42], 7.5);
  }

  // Preload full-resolution images
  const imagesMap: { [key: number]: EmbeddedImageData } = {};
  await Promise.all(
    quotation.items.map(async (item, idx) => {
      if (item.imageUrl) {
        const imgData = await fetchHighQualityImage(item.imageUrl, quotation.items.length);
        if (imgData) imagesMap[idx] = imgData;
      }
    })
  );

  // Table Data (Without Discount Column)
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

  // Precise Column Widths summing to exactly 194mm (100% of usable width):
  // SL (10) + BRAND (18) + CAT (20) + MODEL (23) + IMG (21) + SPEC (44) + QTY (10) + MRP (16) + BEST PRICE (16) + TOTAL (16) = 194mm
  autoTable(doc, {
    startY: metaY + metaBoxHeight + 2,
    margin: { left: margin, right: margin, bottom: 14 },
    head: [[
      'SL.', 'BRAND', 'CATEGORY', 'MODEL', 'IMAGE', 'PRODUCT & SPECIFICATIONS', 'QTY', 'MRP (₹)', 'BEST PRICE (₹)', 'TOTAL (₹)'
    ]],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'NotoSans',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      font: 'NotoSans',
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      valign: 'middle',
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [15, 23, 42],
      font: 'NotoSans',
      valign: 'middle',
      cellPadding: 2,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 18 },
      2: { halign: 'center', cellWidth: 20 },
      3: { halign: 'center', fontStyle: 'bold', cellWidth: 23 },
      4: { halign: 'center', cellWidth: 21, minCellHeight: 18 },
      5: { halign: 'left', cellWidth: 44 },
      6: { halign: 'center', fontStyle: 'bold', cellWidth: 10 },
      7: { halign: 'right', cellWidth: 16 },
      8: { halign: 'right', fontStyle: 'bold', cellWidth: 16 },
      9: { halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 16 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.text = [];
      }
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        const brandVal = String(quotation.items[data.row.index]?.brand || 'OTHER').toUpperCase().trim();

        if (brandVal === 'BOSCH' || brandVal === 'SIEMENS') {
          try {
            const isBosch = brandVal === 'BOSCH';
            const logoData = isBosch ? BOSCH_LOGO_PNG_B64 : SIEMENS_LOGO_PNG_B64;
            const aspect = isBosch ? BOSCH_LOGO_ASPECT : SIEMENS_LOGO_ASPECT;
            const maxW = Math.max(4, data.cell.width - 2.4);
            const maxH = Math.max(2, data.cell.height - 3);
            let drawW = maxW;
            let drawH = drawW / aspect;
            if (drawH > maxH) {
              drawH = maxH;
              drawW = drawH * aspect;
            }
            const lx = data.cell.x + (data.cell.width - drawW) / 2;
            const ly = data.cell.y + (data.cell.height - drawH) / 2;
            doc.addImage(logoData, 'PNG', lx, ly, drawW, drawH, undefined, 'SLOW');
          } catch (e) {}
        } else {
          const pillW = 15.5;
          const pillH = 6;
          const px = data.cell.x + (data.cell.width - pillW) / 2;
          const py = data.cell.y + (data.cell.height - pillH) / 2;
          doc.setFillColor(30, 41, 59);
          doc.roundedRect(px, py, pillW, pillH, 0.8, 0.8, 'F');
          doc.setFont('NotoSans', 'bold');
          doc.setFontSize(6.2);
          doc.setTextColor(255, 255, 255);
          doc.text(brandVal, data.cell.x + data.cell.width / 2, py + pillH / 2 + 0.8, { align: 'center' });
        }
      }

      if (data.section === 'body' && data.column.index === 4) {
        const imgInfo = imagesMap[data.row.index];
        if (imgInfo) {
          try {
            const padding = 1.5;
            const maxW = Math.max(4, data.cell.width - padding * 2);
            const maxH = Math.max(4, data.cell.height - padding * 2);
            const aspect = imgInfo.width > 0 && imgInfo.height > 0 ? imgInfo.width / imgInfo.height : 1;
            let drawW = maxW;
            let drawH = drawW / aspect;
            if (drawH > maxH) {
              drawH = maxH;
              drawW = drawH * aspect;
            }
            const x = data.cell.x + (data.cell.width - drawW) / 2;
            const y = data.cell.y + (data.cell.height - drawH) / 2;
            const compression = imgInfo.pdfFormat === 'JPEG' ? 'NONE' : 'SLOW';
            doc.addImage(imgInfo.pdfDataUrl, imgInfo.pdfFormat, x, y, drawW, drawH, undefined, compression);
          } catch (e) {}
        }
      }
    },
  });

  let finalY = (doc as any).lastAutoTable.finalY + 2.5;
  if (finalY > pageHeight - 69) {
    doc.addPage();
    finalY = margin + 5;
  }

  // 3. Summary Bar
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, finalY, contentWidth, 9, 1, 1, 'FD');

  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Units: ${quotation.totalQty}`, margin + 4, finalY + 5.5);
  doc.text(`Total MRP: ${formatINR(quotation.totalMrp)}`, margin + 40, finalY + 5.5);

  const gtWidth = 62;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(pageWidth - margin - gtWidth, finalY + 1, gtWidth, 7, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(8);
  doc.text(`GRAND TOTAL: ${formatINR(quotation.grandTotal)}`, pageWidth - margin - gtWidth / 2, finalY + 5.5, { align: 'center' });

  // Amount in words
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.setFont('NotoSans', 'bold');
  doc.text('Amount in Words:', margin + 2, finalY + 12);
  doc.setFont('NotoSans', 'normal');
  doc.setTextColor(15, 23, 42);
  const wordsLines: string[] = doc.splitTextToSize(numberToWordsINR(quotation.grandTotal), contentWidth - 29);
  doc.text(wordsLines, margin + 27, finalY + 12);

  finalY += 12 + Math.max(1, wordsLines.length) * 3;

  // 4. Notes and Bank Details Section
  doc.setFillColor(250, 251, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, finalY, contentWidth, 46.5, 1, 1, 'FD');

  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('NOTE:', margin + 3, finalY + 3.5);

  doc.setFont('NotoSans', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(51, 65, 85);
  doc.text('1. Goods once sold will not be taken back or exchanged.', margin + 3, finalY + 6.5);
  doc.text('2. Our responsibility ceases with the delivery of the product.', margin + 3, finalY + 9.2);
  doc.text("3. 100% Payment should be made in the name of HARITHA ENTERPRISES by payer's a/c cheque / DD, Also NEFT & online Transfer can be done directly to our current acc", margin + 3, finalY + 11.9);

  // Bank Table
  const bY = finalY + 13.5;
  const bW = 68;
  doc.setDrawColor(15, 23, 42);
  doc.rect(margin + 3, bY, bW, 14.5);
  doc.text(`Name: ${quotation.bankDetails.accountName || 'HARITHA ENTERPRISES'}`, margin + 5, bY + 2.5);
  doc.text(`Account number: ${quotation.bankDetails.accountNumber || '10240352737'}`, margin + 5, bY + 4.8);
  doc.text(`IFSC: ${quotation.bankDetails.ifscCode || 'IDFB0080153'}`, margin + 5, bY + 7.1);
  doc.text(`SWIFT code: ${quotation.bankDetails.swiftCode || 'IDFBINBBMUM'}`, margin + 5, bY + 9.4);
  doc.text(`Bank name: ${quotation.bankDetails.bankName || 'IDFC FIRST'}`, margin + 5, bY + 11.7);
  doc.text(`Branch: ${quotation.bankDetails.branch || 'Whitefield Branch'}`, margin + 5, bY + 14);

  const n2Y = bY + 16.5;
  doc.text('4. Delivery of the products will be given to ground floor only.', margin + 3, n2Y);
  doc.text('5. For buildings where the service lift / escalator is not available and manual lifting is required labour charges of Rs 250/- per floor per appliances after ground floor shall be paid by the customer.', margin + 3, n2Y + 2.6);
  doc.text('6. Prices may vary from time to time , subjected to billing date .', margin + 3, n2Y + 5.2);
  doc.text('7. Subjected to Bangalore jurisdiction', margin + 3, n2Y + 7.8);
  doc.text('8. Transportation Extra', margin + 3, n2Y + 10.4);
  doc.text('9. Quotation valid for 7days only', margin + 3, n2Y + 13);
  doc.text('10. Prices are generated automatically. Please verify with the store.', margin + 3, n2Y + 15.6);

  // Signatory
  doc.setFont('NotoSans', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(15, 23, 42);
  doc.text(`For ${quotation.companyInfo.companyName || 'HARITHA ENTERPRISES'}`, pageWidth - margin - 5, n2Y + 7.5, { align: 'right' });
  doc.setFont('NotoSans', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Signatory', pageWidth - margin - 5, n2Y + 12, { align: 'right' });

  // Page Numbers
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('NotoSans', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(`Haritha Enterprises — Page ${i} of ${totalPages}`, pageWidth / 2, pageHeight - 3, { align: 'center' });
  }

  const arr = doc.output('arraybuffer');
  return Buffer.from(arr);
}
