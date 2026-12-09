'use client';

import React, { useState, useEffect } from 'react';
import {
  DealershipSettings,
  QUOTATION_STATUS_OPTIONS,
  Quotation,
  QuotationStatus,
  StoreInfo,
} from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { buildQuotationPdfFilename } from '@/lib/utils/filename';
import QuotationStatusBadge from '@/components/QuotationStatusBadge';
import PdfPreviewModal from '@/components/PdfPreviewModal';
import BrandBadge from '@/components/BrandBadge';
import { Search, Eye, Download, Loader2, FileText } from 'lucide-react';

interface QuotationsPanelProps {
  stores: StoreInfo[];
  settings: DealershipSettings | null;
}

export default function QuotationsPanel({ stores, settings }: QuotationsPanelProps) {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [storeId, setStoreId] = useState('');
  const [salesPerson, setSalesPerson] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [previewQuotation, setPreviewQuotation] = useState<Quotation | null>(null);

  const fetchQuotations = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (storeId) params.set('storeId', storeId);
      if (salesPerson.trim()) params.set('salesPerson', salesPerson.trim());
      if (status) params.set('status', status);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await fetch(`/api/quotations?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.quotations)) {
        setQuotations(data.quotations);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotations();
  }, [storeId, status]);

  const handleStatusChange = async (qId: string, nextStatus: QuotationStatus) => {
    const res = await fetch(`/api/quotations/${qId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus, source: 'sales-history' }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setQuotations((prev) =>
        prev.map((q) => (q.id === qId ? { ...q, status: data.quotation.status } : q))
      );
    }
  };

  const handleDirectDownloadPdf = (q: Quotation) => {
    window.open(`/api/quotations/${q.id}/pdf`, '_blank');
  };

  const totalRevenue = quotations.reduce((sum, q) => sum + (q.grandTotal || 0), 0);

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-red-600" />
            <h2 className="text-sm font-bold text-slate-900">Global Quotation Management (All Stores)</h2>
          </div>
          <div className="text-xs text-slate-600">
            Showing <strong>{quotations.length}</strong> quotations &bull; Total Value:{' '}
            <strong className="text-slate-900">{formatINR(totalRevenue)}</strong>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchQuotations();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
        >
          <div className="lg:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search customer, quotation #, model..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
            />
          </div>
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-semibold"
          >
            <option value="">All Stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-semibold"
          >
            <option value="">All Statuses</option>
            {QUOTATION_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={salesPerson}
            onChange={(e) => setSalesPerson(e.target.value)}
            placeholder="Sales Person"
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
          />
          <div className="flex gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="From date"
              className="w-1/2 px-1.5 py-1.5 text-[11px] bg-white border border-slate-300 rounded"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="To date"
              className="w-1/2 px-1.5 py-1.5 text-[11px] bg-white border border-slate-300 rounded"
            />
          </div>

          <div className="lg:col-span-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setStoreId('');
                setSalesPerson('');
                setStatus('');
                setDateFrom('');
                setDateTo('');
                setTimeout(fetchQuotations, 0);
              }}
              className="px-3 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"
            >
              Reset
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded"
            >
              Apply Filters
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-red-600 mr-2" />
            Loading quotations...
          </div>
        ) : quotations.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">No quotations match the selected filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[11px] uppercase">
                  <th className="py-2.5 px-3">Quotation #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Store</th>
                  <th className="py-2.5 px-3">Sales Person</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Products</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Grand Total</th>
                  <th className="py-2.5 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-bold text-red-600">{q.quotationNumber}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{q.date}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{q.store}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{q.salesPersonName || '—'}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{q.customer.name}</div>
                      {q.customer.phone && <div className="text-[10px] text-slate-500">{q.customer.phone}</div>}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        {q.items.slice(0, 3).map((it, idx) => (
                          <span
                            key={it.id || idx}
                            className="inline-flex items-center gap-1 text-[10px] bg-slate-100 px-1.5 py-0.5 rounded"
                          >
                            <BrandBadge brand={it.brand} size="sm" />
                            <span className="font-mono">{it.model}</span>
                          </span>
                        ))}
                        {q.items.length > 3 && (
                          <span className="text-[10px] text-slate-500">+{q.items.length - 3} more</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <QuotationStatusBadge
                        ariaLabel={`Update status for ${q.quotationNumber}`}
                        status={q.status}
                        onChange={(st) => handleStatusChange(q.id, st)}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                      {formatINR(q.grandTotal)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewQuotation(q)}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-semibold"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDirectDownloadPdf(q)}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-semibold"
                        title={`Download ${buildQuotationPdfFilename(q)}`}
                      >
                        <Download className="w-3 h-3" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewQuotation && settings && (
        <PdfPreviewModal
          isOpen={!!previewQuotation}
          onClose={() => setPreviewQuotation(null)}
          onDownloadPdf={() => handleDirectDownloadPdf(previewQuotation)}
          customer={{
            ...previewQuotation.customer,
            store: previewQuotation.store || previewQuotation.customer.store,
            salesPersonName: previewQuotation.salesPersonName ?? previewQuotation.customer.salesPersonName,
            quotationCreatedBy: previewQuotation.quotationCreatedBy ?? previewQuotation.customer.quotationCreatedBy,
            referenceArchitectName:
              previewQuotation.referenceArchitectName ?? previewQuotation.customer.referenceArchitectName,
            nextFollowUpDate: previewQuotation.nextFollowUpDate ?? previewQuotation.customer.nextFollowUpDate,
          }}
          items={previewQuotation.items}
          settings={settings}
          quotationNumber={previewQuotation.quotationNumber}
          status={previewQuotation.status}
          onStatusChange={(st) => handleStatusChange(previewQuotation.id, st)}
        />
      )}
    </div>
  );
}
