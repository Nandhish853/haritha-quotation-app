import { Quotation } from '../types';

/**
 * Sanitizes a filename segment by replacing whitespace with underscores
 * and stripping characters invalid on Windows/macOS/Linux filesystems.
 */
function sanitizeFilenameSegment(value: string): string {
  return value
    .trim()
    .replace(/[\\/:*?"<>|\r\n]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Builds the standardized PDF download filename:
 * SalesPerson_CustomerName_QuotationNumber.pdf
 * e.g. Nandish_Murthy_HE-2026-0001.pdf
 */
export function buildQuotationPdfFilename(quotation: Pick<Quotation, 'quotationNumber' | 'salesPersonName' | 'customer'>): string {
  const rawSalesPerson = quotation.salesPersonName || quotation.customer?.salesPersonName || '';
  const rawCustomer = quotation.customer?.name || 'Customer';
  const rawNumber = quotation.quotationNumber || 'Quotation';

  const salesPersonPart = sanitizeFilenameSegment(rawSalesPerson);
  const customerPart = sanitizeFilenameSegment(rawCustomer) || 'Customer';
  const numberPart = sanitizeFilenameSegment(rawNumber) || 'Quotation';

  const parts = salesPersonPart
    ? [salesPersonPart, customerPart, numberPart]
    : [customerPart, numberPart];

  return `${parts.join('_')}.pdf`;
}

/**
 * Formats an optional YYYY-MM-DD date string to DD/MM/YYYY without timezone shifts.
 * Returns empty string if no date was selected.
 */
export function formatFollowUpDate(dateStr?: string | null): string {
  if (!dateStr || !dateStr.trim()) return '';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return trimmed;
}
