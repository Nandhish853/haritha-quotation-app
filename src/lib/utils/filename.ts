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
 * Extracts a safe YYYY-MM-DD date segment from the quotation's creation timestamp
 * (or falls back to the quotation's date string if createdAt is unavailable).
 */
function extractQuotationDateSegment(createdAt?: string | null, displayDate?: string | null): string {
  const rawCreated = (createdAt || '').trim();
  if (rawCreated) {
    const isoDate = /^(\d{4}-\d{2}-\d{2})/.exec(rawCreated);
    if (isoDate) return isoDate[1];
    const parsed = new Date(rawCreated);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }

  const rawDate = (displayDate || '').trim();
  const ddmmyyyy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(rawDate);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
  }
  const yyyymmdd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawDate);
  if (yyyymmdd) {
    return rawDate;
  }

  return new Date().toISOString().slice(0, 10);
}

/**
 * Builds the standardized PDF download filename:
 * <CustomerName>_<QuotationNumber>_<Date>.pdf
 * Example: Murthy_HE-2026-0001_2026-12-07.pdf
 */
export function buildQuotationPdfFilename(
  quotation: Pick<Quotation, 'quotationNumber' | 'customer' | 'createdAt' | 'date'>,
  _hasMultipleForCustomer: boolean = true
): string {
  const rawCustomer = quotation.customer?.name || 'Customer';
  const rawNumber = quotation.quotationNumber || 'Quotation';

  const customerPart = sanitizeFilenameSegment(rawCustomer) || 'Customer';
  const numberPart = sanitizeFilenameSegment(rawNumber) || 'Quotation';
  const datePart = sanitizeFilenameSegment(
    extractQuotationDateSegment(quotation.createdAt, quotation.date)
  );

  return `${customerPart}_${numberPart}_${datePart}.pdf`;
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
