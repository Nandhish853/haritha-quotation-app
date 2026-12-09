'use client';

import React, { useState, useEffect } from 'react';
import Navigation from '@/components/Navigation';
import BrandBadge from '@/components/BrandBadge';
import QuotationStatusBadge from '@/components/QuotationStatusBadge';
import PdfPreviewModal from '@/components/PdfPreviewModal';
import { useCurrentUser } from '@/components/useCurrentUser';
import { useStores } from '@/components/useStores';
import { DealershipSettings, Quotation, StoreId } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { formatFollowUpDate } from '@/lib/utils/filename';
import { Search, Eye, FileText, Loader2, FolderOpen, Building2, AlertTriangle } from 'lucide-react';
import Link from 'next/link';

export default function QuotationHistoryPage() {
  const { user } = useCurrentUser();
  const isAdminOrSuper = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const availableStores = useStores(isAdminOrSuper);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [settings, setSettings] = useState<DealershipSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [storeFilter, setStoreFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [previewQuotation, setPreviewQuotation] = useState<Quotation | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user, storeFilter]);

  const fetchData = async (q?: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q && q.trim()) params.set('q', q.trim());
      if (isAdminOrSuper && storeFilter) {
        if (storeFilter === '__REVIEW__') {
          params.set('needsReview', 'true');
        } else {
          params.set('storeId', storeFilter);
        }
      }
      const queryStr = params.toString();
      const qUrl = queryStr ? `/api/quotations?${queryStr}` : '/api/quotations';

      const [qRes, sRes] = await Promise.all([
        fetch(qUrl, { cache: 'no-store' }),
        fetch('/api/settings', { cache: 'no-store' }),
      ]);
      const qData = await qRes.json();
      const sData = await sRes.json();

      if (qData.quotations) {
        setQuotations(qData.quotations);
      }
      if (sData.settings) {
        setSettings(sData.settings);
      }
    } catch (e) {
      console.error('Error fetching quotations:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchData(searchQuery);
  };

  const handleAssignStore = async (quotationId: string, targetStoreId: StoreId) => {
    setAssigningId(quotationId);
    try {
      const res = await fetch(`/api/quotations/${quotationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignStoreId: targetStoreId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchData(searchQuery);
      } else {
        alert(data.error || 'Failed to assign store.');
      }
    } catch (err: any) {
      alert(err.message || 'Error assigning store.');
    } finally {
      setAssigningId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation user={user} />

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Top Header & Search Bar */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-bold text-slate-900 text-lg">Quotation History</h1>
                {user && (
                  <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
                    <Building2 className="w-3.5 h-3.5 text-red-600" />
                    <span>
                      {user.role === 'SUPER_ADMIN'
                        ? 'Super Admin View'
                        : user.role === 'ADMIN'
                          ? 'Administrator View'
                          : `Store: ${user.storeName}`}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                View prepared customer quotations and current quotation status. Status updates and PDF downloads are managed inside Sales Person History.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Link
                href="/sales-history"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-semibold transition-colors shadow-sm"
              >
                <FolderOpen className="w-3.5 h-3.5 text-red-400" />
                <span>Sales Person History</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold transition-colors shadow-sm"
              >
                <span>+ Create New Quotation</span>
              </Link>
            </div>
          </div>

          {/* Search & Admin Store Filter Form */}
          <form onSubmit={handleSearchSubmit} className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative flex-grow min-w-[220px]">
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

            {isAdminOrSuper && (
              <select
                aria-label="Filter by store"
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-800"
              >
                <option value="">All Accessible Stores</option>
                {availableStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
                {(user?.role === 'SUPER_ADMIN' || user?.storeScope !== 'ASSIGNED') && (
                  <option value="__REVIEW__">Flagged (Needs Review)</option>
                )}
              </select>
            )}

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
                  fetchData('');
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
                {searchQuery ? 'No records match your search criteria.' : 'No quotations found for this store yet.'}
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
                    <th className="py-3 px-3 text-center w-24">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {quotations.map((q) => {
                    const followUp = formatFollowUpDate(q.nextFollowUpDate);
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
                          {q.needsStoreReview ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Needs Store Review</span>
                              </span>
                              {isAdminOrSuper && (
                                <select
                                  aria-label={`Assign store for ${q.quotationNumber}`}
                                  defaultValue=""
                                  disabled={assigningId === q.id}
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleAssignStore(q.id, e.target.value as StoreId);
                                    }
                                  }}
                                  className="block w-full px-1.5 py-0.5 text-[10px] bg-white border border-amber-400 rounded font-semibold"
                                >
                                  <option value="">Assign Store...</option>
                                  {availableStores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-300 shadow-sm">
                              {q.store}
                            </span>
                          )}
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

                        {/* Read-Only Quotation Status */}
                        <td className="py-3 px-3">
                          <QuotationStatusBadge
                            ariaLabel={`Status for ${q.quotationNumber}`}
                            status={q.status}
                            readOnly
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
                              <span
                                key={it.id || i}
                                className="inline-flex items-center gap-1 text-[10px] text-slate-700 bg-slate-50 border border-slate-200 rounded px-1 py-0.5"
                              >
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

                        {/* View-Only Action */}
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setPreviewQuotation(q)}
                            className="inline-flex items-center justify-center space-x-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-semibold transition-colors shadow-sm"
                            title="View Quotation"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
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

      {/* View-Only Quotation Modal (No Download, Read-Only Status) */}
      {previewQuotation && settings && (
        <PdfPreviewModal
          isOpen={!!previewQuotation}
          onClose={() => setPreviewQuotation(null)}
          hideDownload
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
        />
      )}
    </div>
  );
}
