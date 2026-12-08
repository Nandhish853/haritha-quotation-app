'use client';

import React from 'react';
import { X, Printer, Download, Image as ImageIcon } from 'lucide-react';
import { CustomerDetails, DealershipSettings, QuotationItem, QuotationStatus } from '@/lib/types';
import { calculateQuotationTotals } from '@/lib/utils/calculations';
import { formatINR, numberToWordsINR } from '@/lib/utils/currency';
import { formatFollowUpDate } from '@/lib/utils/filename';
import BrandBadge from '@/components/BrandBadge';
import QuotationStatusBadge from '@/components/QuotationStatusBadge';

interface PdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadPdf?: () => void;
  hideDownload?: boolean;
  customer: CustomerDetails;
  items: QuotationItem[];
  settings: DealershipSettings;
  quotationNumber: string;
  status?: string;
  onStatusChange?: (newStatus: QuotationStatus) => void;
  statusUpdating?: boolean;
}

export default function PdfPreviewModal({
  isOpen,
  onClose,
  onDownloadPdf,
  hideDownload = false,
  customer,
  items,
  settings,
  quotationNumber,
  status,
  onStatusChange,
  statusUpdating = false,
}: PdfPreviewModalProps) {
  if (!isOpen) return null;

  const totals = calculateQuotationTotals(items);
  const storeName = (customer.store || 'Whitefield').toUpperCase();
  const salesPersonName = (customer.salesPersonName || '').trim();
  const quotationCreatedBy = (customer.quotationCreatedBy || '').trim();
  const referenceArchitectName = (customer.referenceArchitectName || '').trim();
  const nextFollowUpDate = formatFollowUpDate(customer.nextFollowUpDate);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto">
      <div className="bg-slate-100 rounded-lg shadow-2xl max-w-4xl w-full max-h-[95vh] flex flex-col overflow-hidden border border-slate-300">
        {/* Modal Controls Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 text-white flex-shrink-0 no-print">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-sm">Customer Quotation Preview</span>
            <span className="text-xs text-slate-400 font-mono">({quotationNumber})</span>
            {status && (
              <QuotationStatusBadge
                status={status}
                onChange={onStatusChange}
                readOnly={!onStatusChange}
                loading={statusUpdating}
                ariaLabel={`Preview status for ${quotationNumber}`}
              />
            )}
          </div>
          <div className="flex items-center space-x-2">
            {!hideDownload && (
              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-semibold flex items-center space-x-1.5 border border-slate-700 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            )}
            {!hideDownload && onDownloadPdf && (
              <button
                type="button"
                onClick={onDownloadPdf}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold flex items-center space-x-1.5 transition-colors shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable A4 Canvas Container */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-grow flex justify-center bg-slate-200">
          {/* A4 Sheet Simulation (194mm printable area) */}
          <div
            id="quotation-print-area"
            className="w-full max-w-[210mm] bg-white p-6 sm:p-8 shadow-md rounded border border-slate-300 flex flex-col gap-3 text-slate-900 font-sans"
            style={{ fontSize: '9.5px', lineHeight: '1.35' }}
          >
            <div>
              {/* Header Box (Company & Store) */}
              <div className="bg-slate-900 text-white p-3.5 rounded-md flex items-center justify-between border-b-2 border-red-600">
                <div className="flex items-center space-x-3">
                  <div className="h-9 w-14 rounded bg-black border border-slate-700/70 flex items-center justify-center overflow-hidden flex-shrink-0">
                    <img
                      src="/haritha-logo.png"
                      alt="Haritha Enterprises Logo"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <h1 className="text-xl font-black tracking-wide text-white leading-tight uppercase">
                      {settings.companyName || 'HARITHA ENTERPRISES'}
                    </h1>
                    <div className="text-xs font-bold text-slate-300 tracking-wider uppercase mt-0.5">
                      {storeName}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="px-3.5 py-1.5 bg-red-600 text-white font-extrabold text-xs tracking-wider rounded shadow uppercase">
                    QUOTATION
                  </div>
                </div>
              </div>

              {/* Customer & Quotation Info Card */}
              <div className="mt-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-md flex items-start justify-between gap-4">
                <div>
                  {salesPersonName && (
                    <div className="text-[9px] text-slate-600 mb-0.5">
                      <span className="font-semibold text-slate-500">Sales Person:</span>{' '}
                      <strong className="text-slate-900">{salesPersonName}</strong>
                    </div>
                  )}
                  {quotationCreatedBy && (
                    <div className="text-[9px] text-slate-600 mb-1">
                      <span className="font-semibold text-slate-500">Quotation Created By:</span>{' '}
                      <strong className="text-slate-900">{quotationCreatedBy}</strong>
                    </div>
                  )}
                  <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">
                    QUOTATION TO:
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {customer.name || 'Valued Customer'}
                  </div>
                  {(customer.phone || customer.email || customer.address) && (
                    <div className="text-[9px] text-slate-600 mt-0.5">
                      {[customer.phone, customer.email, customer.address].filter(Boolean).join(' • ')}
                    </div>
                  )}
                </div>

                <div className="text-right">
                  <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">
                    QUOTATION DETAILS:
                  </div>
                  <div className="text-[10px] font-bold text-slate-900 mt-0.5">
                    Quotation No: <span className="font-mono text-red-600 font-extrabold">{quotationNumber}</span>
                  </div>
                  <div className="text-[9.5px] text-slate-600 mt-0.5">
                    Date: <span className="font-semibold text-slate-900">{customer.date || new Date().toLocaleDateString('en-GB')}</span>
                  </div>
                  {referenceArchitectName && (
                    <div className="text-[9px] text-slate-600 mt-0.5">
                      Ref. Architect: <span className="font-semibold text-slate-900">{referenceArchitectName}</span>
                    </div>
                  )}
                  {nextFollowUpDate && (
                    <div className="text-[9px] text-slate-600 mt-0.5">
                      Next Follow-up: <span className="font-semibold text-slate-900">{nextFollowUpDate}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Products Table (Customer-Facing: NO DISCOUNT COLUMN) */}
              <div className="mt-2.5 overflow-hidden border border-slate-300 rounded">
                <table className="w-full text-left border-collapse table-fixed text-[8.5px]">
                  <thead>
                    <tr className="bg-slate-800 text-white font-bold text-[8px] uppercase tracking-wider">
                      <th className="py-1.5 px-1 text-center w-[5%] border-r border-slate-700">SL.</th>
                      <th className="py-1.5 px-1 text-center w-[10%] border-r border-slate-700">BRAND</th>
                      <th className="py-1.5 px-1 text-center w-[10%] border-r border-slate-700">CATEGORY</th>
                      <th className="py-1.5 px-1 text-center w-[12%] border-r border-slate-700">MODEL</th>
                      <th className="py-1.5 px-1 text-center w-[11%] border-r border-slate-700">IMAGE</th>
                      <th className="py-1.5 px-2 text-left w-[22%] border-r border-slate-700">PRODUCT &amp; SPECIFICATIONS</th>
                      <th className="py-1.5 px-1 text-center w-[5%] border-r border-slate-700">QTY</th>
                      <th className="py-1.5 px-1.5 text-right w-[8.5%] border-r border-slate-700">MRP (₹)</th>
                      <th className="py-1.5 px-1.5 text-right w-[8.5%] border-r border-slate-700">BEST PRICE (₹)</th>
                      <th className="py-1.5 px-2 text-right w-[8%]">TOTAL (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {items.map((item, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                        <td className="py-2 px-1 text-center font-bold text-slate-700 border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-1 text-center font-bold border-r border-slate-200">
                          <BrandBadge brand={item.brand} size="sm" />
                        </td>
                        <td className="py-2 px-1 text-center font-semibold text-slate-700 uppercase text-[8px] border-r border-slate-200 break-words">
                          {item.category}
                        </td>
                        <td className="py-2 px-1 text-center font-mono font-bold text-slate-900 border-r border-slate-200 text-[8.5px] break-all">
                          {item.model}
                        </td>
                        <td className="py-2 px-1 text-center border-r border-slate-200">
                          <div className="w-12 h-12 mx-auto bg-white p-1 rounded border border-slate-200 flex items-center justify-center">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.productName}
                                className="max-w-full max-h-full object-contain"
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-slate-300" />
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-2 border-r border-slate-200">
                          <div className="font-bold text-slate-900 leading-tight text-[8.5px]">
                            {item.productName}
                          </div>
                          {item.specifications && item.specifications.length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-[7.5px] text-slate-600">
                              {item.specifications.slice(0, 4).map((spec, sIdx) => (
                                <li key={sIdx} className="truncate">
                                  • {spec}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="py-2 px-1 text-center font-bold text-slate-900 border-r border-slate-200">
                          {item.qty}
                        </td>
                        <td className="py-2 px-1.5 text-right font-medium text-slate-600 border-r border-slate-200 whitespace-nowrap text-[8px]">
                          {formatINR(item.mrp)}
                        </td>
                        <td className="py-2 px-1.5 text-right font-bold text-slate-900 border-r border-slate-200 whitespace-nowrap text-[8.5px]">
                          {formatINR(item.bestPrice)}
                        </td>
                        <td className="py-2 px-2 text-right font-extrabold text-slate-900 bg-slate-50 whitespace-nowrap text-[9px]">
                          {formatINR(item.totalPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Grand Total Summary Bar */}
              <div className="mt-2.5 p-2 bg-slate-100 border border-slate-300 rounded flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-6 text-[9px] font-semibold text-slate-800">
                  <span>Total Units: <strong className="text-slate-900">{totals.totalQty}</strong></span>
                  <span>Total MRP: <strong className="text-slate-900">{formatINR(totals.totalMrp)}</strong></span>
                </div>

                <div className="px-3.5 py-1 bg-slate-900 text-white font-extrabold text-xs rounded shadow">
                  GRAND TOTAL: {formatINR(totals.grandTotal)}
                </div>
              </div>

              <div className="mt-1 text-[7.5px] text-slate-600 italic">
                <strong>Amount in Words:</strong> {numberToWordsINR(totals.grandTotal)}
              </div>
            </div>

            {/* Bottom: Exact Reference Notes & Bank Details Table */}
            <div className="mt-3 p-2.5 bg-slate-50 border border-slate-200 rounded text-[8px]">
              <div className="font-bold text-slate-900 uppercase tracking-wider mb-1 text-[8.5px]">
                NOTE:
              </div>
              <div className="space-y-0.5 text-slate-700 leading-normal">
                <div>1. Goods once sold will not be taken back or exchanged.</div>
                <div>2. Our responsibility ceases with the delivery of the product.</div>
                <div>3. 100% Payment should be made in the name of HARITHA ENTERPRISES by payer&apos;s a/c cheque / DD, Also NEFT &amp; online Transfer can be done directly to our current acc</div>
                
                {/* Structured Bank Table */}
                <div className="my-1.5 max-w-xs">
                  <table className="w-full border-collapse border border-slate-900 bg-white text-[7.5px]">
                    <tbody>
                      <tr className="border-b border-slate-900">
                        <td className="p-0.5 px-1.5 font-semibold"><strong>Name:</strong> {settings.accountName || 'HARITHA ENTERPRISES'}</td>
                      </tr>
                      <tr className="border-b border-slate-900">
                        <td className="p-0.5 px-1.5 font-semibold"><strong>Account number:</strong> {settings.accountNumber || '10240352737'}</td>
                      </tr>
                      <tr className="border-b border-slate-900">
                        <td className="p-0.5 px-1.5 font-semibold"><strong>IFSC:</strong> {settings.ifscCode || 'IDFB0080153'}</td>
                      </tr>
                      <tr className="border-b border-slate-900">
                        <td className="p-0.5 px-1.5 font-semibold"><strong>SWIFT code:</strong> {settings.swiftCode || 'IDFBINBBMUM'}</td>
                      </tr>
                      <tr className="border-b border-slate-900">
                        <td className="p-0.5 px-1.5 font-semibold"><strong>Bank name:</strong> {settings.bankName || 'IDFC FIRST'}</td>
                      </tr>
                      <tr>
                        <td className="p-0.5 px-1.5 font-semibold"><strong>Branch:</strong> {settings.branch || 'Whitefield Branch'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div>4. Delivery of the products will be given to ground floor only.</div>
                <div>5. For buildings where the service lift / escalator is not available and manual lifting is required labour charges of Rs 250/- per floor per appliances after ground floor shall be paid by the customer.</div>
                <div>6. Prices may vary from time to time , subjected to billing date .</div>
                <div>7. Subjected to Bangalore jurisdiction</div>
                <div>8. Transportation Extra</div>
                <div>9. Quotation valid for 7days only</div>
                <div>10. This quotation is auto-generated through our website. In case of any technical errors or discrepancies, kindly report them to the store. We regret the inconvenience and appreciate your understanding</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
