'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import BrandBadge from '@/components/BrandBadge';
import QuotationStatusBadge from '@/components/QuotationStatusBadge';
import { Quotation, QuotationStatus } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { buildQuotationPdfFilename, formatFollowUpDate } from '@/lib/utils/filename';
import { Search, Download, Copy, Trash2, FileText, Loader2, FolderOpen } from 'lucide-react';
import Link from 'next/link';

export default function QuotationHistoryPage() {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  useEffect(() => {
    fetchQuotations();
  }, []);

  const fetchQuotations = async (q?: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const url = q ? `/api/quotations?q=${encodeURIComponent(q)}` : '/api/quotations';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (data.quotations) {
        setQuotations(data.quotations);
      }
    } catch (e) {
      console.error('Error fetching quotations:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleStatusChange = async (quotationId: string, newStatus: QuotationStatus) => {
    setUpdatingStatusId(quotationId);
    try {
      const res = await fetch(`/api/quotations/${quotationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.quotation) {
        setQuotations((prev) =>
          prev.map((q) => (q.id === quotationId ? { ...q, status: data.quotation.status, updatedAt: data.quotation.updatedAt } : q))
        );
        await fetchQuotations(searchQuery || undefined, true);
      } else {
        alert(data.error || 'Failed to update quotation status.');
      }
    } catch (err: any) {
      alert(err.message || 'Error updating quotation status.');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchQuotations(searchQuery);
  };

  const handleDuplicate = async (id: string) => {
    if (!confirm('Duplicate this quotation with a new Quotation Number?')) return;
    setActionLoading(id);
    try {
      const res = await fetch(`/api/quotations/${id}/duplicate`, { method: 'POST' });
      const data = await res.json();
      if (data.success && data.quotation) {
        alert(`Created duplicated quotation: ${data.quotation.quotationNumber}`);
        fetchQuotations();
      } else {
        alert(data.error || 'Failed to duplicate quotation.');
      }
    } catch (err: any) {
      alert(err.message || 'Error duplicating quotation.');
    } finally {
      setActionLoading(null);
    }
  };

  const customerCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of quotations) {
      const key = (q.customer?.name || '').trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [quotations]);

  const handleDelete = async (id: string, qNum: string) => {
    if (!confirm(`Are you sure you want to delete quotation ${qNum}?`)) return;
    setActionLoading(id);
    try {
      const res = await fetch(`/api/quotations/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setQuotations((prev) => prev.filter((q) => q.id !== id));
      } else {
        alert(data.error || 'Failed to delete quotation.');
      }
    } catch (err: any) {
      alert(err.message || 'Error deleting quotation.');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation />

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Top Header & Search Bar */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h1 className="font-bold text-slate-900 text-lg">Quotation History</h1>
              <p className="text-xs text-slate-500">
                View, duplicate, re-print, and manage all prepared customer quotations.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Link
                href="/sales-history"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-semibold transition-colors shadow-sm"
              >
                <FolderOpen className="w-3.5 h-3.5 text-red-400" />
                <span>Sales Person Folders</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold transition-colors shadow-sm"
              >
                <span>+ Create New Quotation</span>
              </Link>
            </div>
          </div>

          {/* Search Form */}
          <form onSubmit={handleSearchSubmit} className="mt-4 flex items-center space-x-2">
            <div className="relative flex-grow">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by customer name, salesperson, quotation number (e.g. HE-2026-0001), or model..."
                className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-md transition-colors"
            >
              Search
            </button>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  fetchQuotations('');
                }}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs rounded-md transition-colors"
              >
                Reset
              </button>
            )}
          </form>
        </div>

        {/* Quotations List */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-red-600 mb-2" />
              <span className="text-xs">Loading quotations...</span>
            </div>
          ) : quotations.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <h3 className="font-semibold text-slate-700 text-sm sm:text-base">No Quotations Found</h3>
              <p className="text-xs text-slate-400 mt-1">
                {searchQuery ? 'No records match your search criteria.' : 'No quotations have been prepared yet.'}
              </p>
              <Link
                href="/"
                className="inline-block mt-4 px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-bold transition-colors"
              >
                Create First Quotation
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white font-semibold text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-3 w-28">Quotation No</th>
                    <th className="py-3 px-3 w-24">Date</th>
                    <th className="py-3 px-3 min-w-[110px]">Store</th>
                    <th className="py-3 px-3 min-w-[130px]">Sales Person</th>
                    <th className="py-3 px-3 min-w-[155px]">Status</th>
                    <th className="py-3 px-3 min-w-[150px]">Customer</th>
                    <th className="py-3 px-3 min-w-[180px]">Appliances</th>
                    <th className="py-3 px-3 text-right w-24">Total MRP</th>
                    <th className="py-3 px-3 text-right w-28">Grand Total</th>
                    <th className="py-3 px-3 text-center w-36">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {quotations.map((q) => {
                    const followUp = formatFollowUpDate(q.nextFollowUpDate);
                    const custKey = (q.customer?.name || '').trim().toLowerCase();
                    const hasMultiple = (customerCountMap.get(custKey) || 0) > 1;
                    const pdfFilename = buildQuotationPdfFilename(q, hasMultiple);
                    return (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Quotation No */}
                      <td className="py-3 px-3 font-mono font-bold text-red-600 text-xs">
                        {q.quotationNumber}
                      </td>

                      {/* Date */}
                      <td className="py-3 px-3 text-slate-600 font-medium whitespace-nowrap">
                        <div>{q.date}</div>
                        {followUp && (
                          <div className="text-[10px] text-amber-700 font-semibold mt-0.5">
                            Follow-up: {followUp}
                          </div>
                        )}
                      </td>

                      {/* Store */}
                      <td className="py-3 px-3">
                        <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-300 shadow-sm">
                          {q.store || 'Whitefield'}
                        </span>
                      </td>

                      {/* Sales Person & Created By */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">
                          {q.salesPersonName || <span className="text-slate-400 font-normal">—</span>}
                        </div>
                        {q.quotationCreatedBy && (
                          <div className="text-[10px] text-slate-500">By: {q.quotationCreatedBy}</div>
                        )}
                      </td>

                      {/* Quotation Status */}
                      <td className="py-3 px-3">
                        <QuotationStatusBadge
                          ariaLabel={`Status for ${q.quotationNumber}`}
                          status={q.status}
                          loading={updatingStatusId === q.id}
                          onChange={(newStatus) => handleStatusChange(q.id, newStatus)}
                        />
                      </td>

                      {/* Customer */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{q.customer.name}</div>
                        {q.customer.phone && (
                          <div className="text-[11px] text-slate-500">{q.customer.phone}</div>
                        )}
                        {q.referenceArchitectName && (
                          <div className="text-[10px] text-slate-500">Arch: {q.referenceArchitectName}</div>
                        )}
                      </td>

                      {/* Appliances */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">
                          {q.items.length} {q.items.length === 1 ? 'Item' : 'Items'} ({q.totalQty} Units)
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {q.items.map((it, i) => (
                            <span key={it.id || i} className="inline-flex items-center gap-1 text-[10px] text-slate-700 bg-slate-50 border border-slate-200 rounded px-1 py-0.5">
                              <BrandBadge brand={it.brand} size="sm" />
                              <span className="font-mono font-semibold">{it.model}</span>
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Total MRP */}
                      <td className="py-3 px-3 text-right text-slate-500 font-medium">
                        {formatINR(q.totalMrp)}
                      </td>

                      {/* Grand Total */}
                      <td className="py-3 px-3 text-right font-extrabold text-slate-900 text-sm">
                        {formatINR(q.grandTotal)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center space-x-1.5">
                          {/* Download PDF */}
                          <a
                            href={`/api/quotations/${q.id}/pdf`}
                            download={pdfFilename}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                            title="Download PDF"
                          >
                            <Download className="w-4 h-4 text-red-600" />
                          </a>

                          {/* Duplicate */}
                          <button
                            type="button"
                            onClick={() => handleDuplicate(q.id)}
                            disabled={actionLoading === q.id}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors disabled:opacity-50"
                            title="Duplicate Quotation"
                          >
                            <Copy className="w-4 h-4 text-blue-600" />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => handleDelete(q.id, q.quotationNumber)}
                            disabled={actionLoading === q.id}
                            className="p-1.5 bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 rounded transition-colors disabled:opacity-50"
                            title="Delete Quotation"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
