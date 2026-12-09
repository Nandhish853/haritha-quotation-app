'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Navigation from '@/components/Navigation';
import PdfPreviewModal from '@/components/PdfPreviewModal';
import QuotationStatusBadge from '@/components/QuotationStatusBadge';
import { useCurrentUser } from '@/components/useCurrentUser';
import { useStores } from '@/components/useStores';
import { DealershipSettings, Quotation, QuotationStatus } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { buildQuotationPdfFilename, formatFollowUpDate } from '@/lib/utils/filename';
import {
  Folder,
  FolderOpen,
  FileText,
  Search,
  Download,
  Eye,
  CalendarClock,
  User,
  Users,
  Loader2,
  ChevronRight,
  Building2,
} from 'lucide-react';
import Link from 'next/link';

interface CustomerFolder {
  key: string;
  customerName: string;
  quotations: Quotation[];
}

interface SalesPersonFolder {
  key: string;
  salesPersonName: string;
  quotations: Quotation[];
  customers: CustomerFolder[];
  totalValue: number;
}

export default function SalesPersonHistoryPage() {
  const { user } = useCurrentUser();
  const isAdminOrSuper = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const availableStores = useStores(isAdminOrSuper);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [settings, setSettings] = useState<DealershipSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [storeFilter, setStoreFilter] = useState<string>('');
  const [selectedSalesPersonKey, setSelectedSalesPersonKey] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [previewQuotation, setPreviewQuotation] = useState<Quotation | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{ id: string; text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user, storeFilter]);

  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qUrl =
        isAdminOrSuper && storeFilter
          ? `/api/quotations?storeId=${encodeURIComponent(storeFilter)}`
          : '/api/quotations';
      const [qRes, sRes] = await Promise.all([
        fetch(qUrl, { cache: 'no-store' }),
        fetch('/api/settings', { cache: 'no-store' }),
      ]);
      const qData = await qRes.json();
      const sData = await sRes.json();
      if (qData.quotations) {
        setQuotations(qData.quotations);
        setPreviewQuotation((cur) =>
          cur ? qData.quotations.find((x: Quotation) => x.id === cur.id) || cur : null
        );
      }
      if (sData.settings) {
        setSettings(sData.settings);
      }
    } catch (e) {
      console.error('Error loading sales person quotation history:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Group quotations hierarchically: Sales Person -> Customer Name -> Individual Quotations
  const salesPersonFolders = useMemo<SalesPersonFolder[]>(() => {
    const spMap = new Map<string, { displayName: string; list: Quotation[] }>();

    for (const q of quotations) {
      const rawSp = (q.salesPersonName || q.customer?.salesPersonName || '').trim();
      const spKey = rawSp ? rawSp.toLowerCase() : '__unassigned__';
      const displayName = rawSp || 'Unassigned / Legacy';

      const entry = spMap.get(spKey);
      if (entry) {
        entry.list.push(q);
      } else {
        spMap.set(spKey, { displayName, list: [q] });
      }
    }

    const folders: SalesPersonFolder[] = [];
    for (const [spKey, { displayName, list }] of Array.from(spMap.entries())) {
      const custMap = new Map<string, { displayCustomer: string; list: Quotation[] }>();
      let totalValue = 0;

      for (const q of list) {
        totalValue += q.grandTotal || 0;
        const rawCust = (q.customer?.name || 'Customer').trim();
        const custKey = rawCust.toLowerCase();
        const cEntry = custMap.get(custKey);
        if (cEntry) {
          cEntry.list.push(q);
        } else {
          custMap.set(custKey, { displayCustomer: rawCust, list: [q] });
        }
      }

      const customers: CustomerFolder[] = Array.from(custMap.entries())
        .map(([key, val]) => ({
          key,
          customerName: val.displayCustomer,
          quotations: val.list,
        }))
        .sort((a, b) => a.customerName.localeCompare(b.customerName));

      folders.push({
        key: spKey,
        salesPersonName: displayName,
        quotations: list,
        customers,
        totalValue,
      });
    }

    return folders.sort((a, b) => {
      if (a.key === '__unassigned__') return 1;
      if (b.key === '__unassigned__') return -1;
      return a.salesPersonName.localeCompare(b.salesPersonName);
    });
  }, [quotations]);

  // Auto-select first sales person folder once loaded
  useEffect(() => {
    if (!selectedSalesPersonKey && salesPersonFolders.length > 0) {
      setSelectedSalesPersonKey(salesPersonFolders[0].key);
    } else if (
      selectedSalesPersonKey &&
      salesPersonFolders.length > 0 &&
      !salesPersonFolders.some((f) => f.key === selectedSalesPersonKey)
    ) {
      setSelectedSalesPersonKey(salesPersonFolders[0].key);
    }
  }, [salesPersonFolders, selectedSalesPersonKey]);

  const activeFolder = useMemo(
    () => salesPersonFolders.find((f) => f.key === selectedSalesPersonKey) || null,
    [salesPersonFolders, selectedSalesPersonKey]
  );

  const filteredCustomers = useMemo(() => {
    if (!activeFolder) return [];
    const term = customerSearch.trim().toLowerCase();
    if (!term) return activeFolder.customers;
    return activeFolder.customers
      .map((cf) => {
        const nameMatches = cf.customerName.toLowerCase().includes(term);
        const matchingQuotes = nameMatches
          ? cf.quotations
          : cf.quotations.filter(
              (q) =>
                q.quotationNumber.toLowerCase().includes(term) ||
                q.store.toLowerCase().includes(term)
            );
        return matchingQuotes.length > 0 ? { ...cf, quotations: matchingQuotes } : null;
      })
      .filter((x): x is CustomerFolder => x !== null);
  }, [activeFolder, customerSearch]);

  const handleStatusChange = async (quotationId: string, newStatus: QuotationStatus) => {
    setUpdatingStatusId(quotationId);
    setStatusFeedback(null);
    try {
      const res = await fetch(`/api/quotations/${quotationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, source: 'sales-history' }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.quotation) {
        setQuotations((prev) =>
          prev.map((q) => (q.id === quotationId ? { ...q, status: data.quotation.status, updatedAt: data.quotation.updatedAt } : q))
        );
        setPreviewQuotation((cur) =>
          cur && cur.id === quotationId ? { ...cur, status: data.quotation.status, updatedAt: data.quotation.updatedAt } : cur
        );
        setStatusFeedback({ id: quotationId, text: `Saved: ${data.quotation.status}`, type: 'success' });
        await fetchData(true);
        setTimeout(() => {
          setStatusFeedback((cur) => (cur?.id === quotationId ? null : cur));
        }, 2500);
      } else {
        setStatusFeedback({ id: quotationId, text: data.error || 'Failed to update status', type: 'error' });
      }
    } catch (err: any) {
      setStatusFeedback({ id: quotationId, text: err.message || 'Error updating status', type: 'error' });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const customerCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of quotations) {
      const key = (q.customer?.name || '').trim().toLowerCase();
      if (key) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return counts;
  }, [quotations]);

  const handleDownloadFromModal = () => {
    if (previewQuotation) {
      window.open(`/api/quotations/${previewQuotation.id}/pdf`, '_blank');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation user={user} />

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Header Card */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-bold text-slate-900 text-lg uppercase tracking-wide">
                  SALES PERSON QUOTATION HISTORY
                </h1>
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
                Browse store quotations organized by sales person folders and customer subfolders.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {isAdminOrSuper && (
                <select
                  aria-label="Filter sales history by store"
                  value={storeFilter}
                  onChange={(e) => {
                    setStoreFilter(e.target.value);
                    setSelectedSalesPersonKey(null);
                  }}
                  className="px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-semibold text-slate-800"
                >
                  <option value="">All Accessible Stores</option>
                  {availableStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <Link
                href="/history"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-xs font-semibold border border-slate-300 transition-colors"
              >
                <span>All Quotations</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold transition-colors shadow-sm"
              >
                <span>+ Create New Quotation</span>
              </Link>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-12 text-center text-slate-500 flex flex-col items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-red-600 mb-2" />
            <span className="text-xs">Loading sales person folders...</span>
          </div>
        ) : salesPersonFolders.length === 0 ? (
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-12 text-center text-slate-500">
            <Folder className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <h3 className="font-semibold text-slate-700 text-sm sm:text-base">No Quotations Found</h3>
            <p className="text-xs text-slate-400 mt-1">
              Create your first quotation to see sales person folders here.
            </p>
            <Link
              href="/"
              className="inline-block mt-4 px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-bold transition-colors"
            >
              Create New Quotation
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Panel: Sales Person Folders */}
            <div className="lg:col-span-4 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden self-start">
              <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Users className="w-4 h-4 text-red-400" />
                  <span className="font-bold text-xs uppercase tracking-wider">Sales Persons ({salesPersonFolders.length})</span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 max-h-[65vh] overflow-y-auto">
                {salesPersonFolders.map((folder) => {
                  const isSelected = folder.key === selectedSalesPersonKey;
                  return (
                    <button
                      key={folder.key}
                      type="button"
                      onClick={() => {
                        setSelectedSalesPersonKey(folder.key);
                        setCustomerSearch('');
                      }}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between transition-colors ${
                        isSelected
                          ? 'bg-red-50/70 border-l-4 border-l-red-600'
                          : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        {isSelected ? (
                          <FolderOpen className="w-5 h-5 text-red-600 flex-shrink-0" />
                        ) : (
                          <Folder className="w-5 h-5 text-amber-500 flex-shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className={`font-bold text-xs sm:text-sm truncate ${isSelected ? 'text-red-900' : 'text-slate-900'}`}>
                            {folder.salesPersonName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {folder.customers.length} {folder.customers.length === 1 ? 'Customer' : 'Customers'} • {folder.quotations.length}{' '}
                            {folder.quotations.length === 1 ? 'Quotation' : 'Quotations'}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className={`w-4 h-4 flex-shrink-0 ${isSelected ? 'text-red-600' : 'text-slate-400'}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Panel: Customer Folders & Individual Quotations */}
            <div className="lg:col-span-8 space-y-4">
              {activeFolder && (
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-4">
                  {/* Active Folder Header & Customer Search */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center space-x-2">
                      <FolderOpen className="w-5 h-5 text-red-600" />
                      <div>
                        <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                          {activeFolder.salesPersonName}
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          {activeFolder.customers.length} Customers • {activeFolder.quotations.length} Quotations • Total Value:{' '}
                          <strong className="text-slate-800">{formatINR(activeFolder.totalValue)}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
                        <Search className="w-3.5 h-3.5" />
                      </div>
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Search by customer name..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900"
                      />
                    </div>
                  </div>

                  {/* Customer Subfolders */}
                  {filteredCustomers.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-xs">
                      No customer quotations match &ldquo;{customerSearch}&rdquo; under {activeFolder.salesPersonName}.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredCustomers.map((custFolder) => (
                        <div
                          key={custFolder.key}
                          className="border border-slate-200 rounded-md overflow-hidden bg-slate-50/40"
                        >
                          {/* Customer Folder Header */}
                          <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <User className="w-4 h-4 text-slate-700" />
                              <span className="font-bold text-slate-900 text-xs sm:text-sm">
                                {custFolder.customerName}
                              </span>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200">
                              {custFolder.quotations.length}{' '}
                              {custFolder.quotations.length === 1 ? 'Quotation' : 'Quotations'}
                            </span>
                          </div>

                          {/* Quotation Records List */}
                          <div className="divide-y divide-slate-200 bg-white">
                            {custFolder.quotations.map((q) => {
                              const pdfFilename = buildQuotationPdfFilename(q);
                              const followUp = formatFollowUpDate(q.nextFollowUpDate);
                              return (
                                <div
                                  key={q.id}
                                  className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-50/70 transition-colors"
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <FileText className="w-3.5 h-3.5 text-red-600 flex-shrink-0" />
                                      <span className="font-mono font-bold text-xs text-red-600">
                                        {q.quotationNumber}
                                      </span>
                                      <span className="text-[11px] text-slate-500 font-medium">
                                        Date: <strong className="text-slate-700">{q.date}</strong>
                                      </span>
                                      <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                                        <Building2 className="w-2.5 h-2.5" />
                                        <span>{q.store || 'Whitefield'}</span>
                                      </span>
                                      {followUp && (
                                        <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                          <CalendarClock className="w-2.5 h-2.5" />
                                          <span>Follow-up: {followUp}</span>
                                        </span>
                                      )}
                                    </div>

                                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                      <span>
                                        File: <span className="font-mono text-slate-700">{pdfFilename}</span>
                                      </span>
                                      {q.quotationCreatedBy && (
                                        <span>Created By: <strong className="text-slate-700">{q.quotationCreatedBy}</strong></span>
                                      )}
                                      {q.referenceArchitectName && (
                                        <span>Architect: <strong className="text-slate-700">{q.referenceArchitectName}</strong></span>
                                      )}
                                      <span>
                                        Total: <strong className="text-slate-900">{formatINR(q.grandTotal)}</strong> ({q.totalQty}{' '}
                                        {q.totalQty === 1 ? 'Unit' : 'Units'})
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                                    {/* Per-Quotation Status Dropdown Badge */}
                                    <div className="flex flex-col items-start sm:items-end">
                                      <QuotationStatusBadge
                                        ariaLabel={`Status for ${q.quotationNumber}`}
                                        status={q.status}
                                        loading={updatingStatusId === q.id}
                                        onChange={(newStatus) => handleStatusChange(q.id, newStatus)}
                                      />
                                      {statusFeedback?.id === q.id && (
                                        <span
                                          className={`text-[10px] font-semibold mt-0.5 ${
                                            statusFeedback.type === 'success' ? 'text-emerald-700' : 'text-red-600'
                                          }`}
                                        >
                                          {statusFeedback.text}
                                        </span>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => setPreviewQuotation(q)}
                                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-xs font-semibold flex items-center space-x-1 border border-slate-300 transition-colors"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Open</span>
                                    </button>
                                    <a
                                      href={`/api/quotations/${q.id}/pdf`}
                                      download={pdfFilename}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-bold flex items-center space-x-1 transition-colors shadow-sm"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Download PDF</span>
                                    </a>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Quotation Open / Preview Modal */}
      {previewQuotation && settings && (
        <PdfPreviewModal
          isOpen={!!previewQuotation}
          onClose={() => setPreviewQuotation(null)}
          onDownloadPdf={handleDownloadFromModal}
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
          onStatusChange={(newStatus) => handleStatusChange(previewQuotation.id, newStatus)}
          statusUpdating={updatingStatusId === previewQuotation.id}
        />
      )}
    </div>
  );
}
