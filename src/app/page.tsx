'use client';

import React, { useState, useEffect } from 'react';
import Navigation from '@/components/Navigation';
import CustomerForm from '@/components/CustomerForm';
import ProductSearchBox from '@/components/ProductSearchBox';
import QuotationTable from '@/components/QuotationTable';
import QuotationSummary from '@/components/QuotationSummary';
import ManualProductModal from '@/components/ManualProductModal';
import PdfPreviewModal from '@/components/PdfPreviewModal';
import { useCurrentUser } from '@/components/useCurrentUser';
import { CustomerDetails, DealershipSettings, Quotation, QuotationItem, SalesPerson } from '@/lib/types';
import { CheckCircle2, AlertCircle, Download } from 'lucide-react';

export default function Home() {
  const { user } = useCurrentUser();
  const [customer, setCustomer] = useState<CustomerDetails>({
    name: '',
    phone: '',
    email: '',
    address: '',
    date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    store: '', // Required store selection
    salesPersonName: '',
    quotationCreatedBy: '',
    referenceArchitectName: '',
    nextFollowUpDate: '',
  });

  const [salesPersons, setSalesPersons] = useState<SalesPerson[]>([]);
  const [loadingSalesPersons, setLoadingSalesPersons] = useState(false);

  const [items, setItems] = useState<QuotationItem[]>([]);
  const [settings, setSettings] = useState<DealershipSettings | null>(null);
  const [quotationNumber, setQuotationNumber] = useState<string>('HE-2026-0001');

  // Modals & UI States
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualInitialModel, setManualInitialModel] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedQuotation, setLastSavedQuotation] = useState<Quotation | null>(null);
  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch dealership settings on load
  useEffect(() => {
    fetchSettings();
  }, []);

  // Lock store for STORE accounts automatically
  useEffect(() => {
    if (user?.role === 'STORE' && user.storeName) {
      setCustomer((prev) =>
        prev.store === user.storeName
          ? prev
          : {
              ...prev,
              store: user.storeName,
              salesPersonName: '',
            }
      );
    }
  }, [user]);

  // Fetch store-specific sales persons from backend whenever active store changes
  useEffect(() => {
    if (!user) return;
    const effectiveStore = user.role === 'STORE' ? user.storeId : customer.store;
    if (!effectiveStore) {
      setSalesPersons([]);
      return;
    }

    let cancelled = false;
    setLoadingSalesPersons(true);
    const url =
      (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') && customer.store
        ? `/api/sales-persons?storeId=${encodeURIComponent(customer.store)}`
        : '/api/sales-persons';

    fetch(url, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const list: SalesPerson[] = Array.isArray(data.salesPersons) ? data.salesPersons : [];
        setSalesPersons(list);
        setCustomer((prev) => {
          if (prev.salesPersonName && !list.some((sp) => sp.name === prev.salesPersonName)) {
            return { ...prev, salesPersonName: '' };
          }
          return prev;
        });
      })
      .catch(() => {
        if (!cancelled) setSalesPersons([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSalesPersons(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, customer.store]);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
        const prefix = data.settings.quotationPrefix || 'HE-2026-';
        const seq = String(data.settings.nextSequence || 1).padStart(4, '0');
        setQuotationNumber(`${prefix}${seq}`);
      }
    } catch (e) {
      console.error('Failed to load settings:', e);
    }
  };

  const handleCustomerChange = (updated: CustomerDetails) => {
    setCustomer(updated);
    setLastSavedQuotation(null);
  };

  const handleAddProduct = (item: QuotationItem) => {
    setItems((prev) => [...prev, { ...item, slNo: prev.length + 1 }]);
    setLastSavedQuotation(null);
    setAlertMsg({ type: 'success', text: `Added ${item.brand} ${item.model} to quotation.` });
    setTimeout(() => setAlertMsg(null), 4000);
  };

  const handleUpdateItem = (index: number, updated: QuotationItem) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = updated;
      return copy;
    });
    setLastSavedQuotation(null);
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.map((it, idx) => ({ ...it, slNo: idx + 1 }));
    });
    setLastSavedQuotation(null);
  };

  const handleClearAll = () => {
    if (confirm('Are you sure you want to clear all items in this quotation?')) {
      setItems([]);
      setLastSavedQuotation(null);
    }
  };

  const handleOpenManualModal = (model?: string) => {
    setManualInitialModel(model || '');
    setIsManualModalOpen(true);
  };

  const handleGenerateQuotation = async () => {
    if (isSaving) return;

    if (!customer.store || !customer.store.trim()) {
      alert('Please select a store before generating the quotation.');
      return;
    }
    if (!customer.salesPersonName || !customer.salesPersonName.trim()) {
      alert('Please enter the Sales Person Name.');
      return;
    }
    if (!customer.quotationCreatedBy || !customer.quotationCreatedBy.trim()) {
      alert('Please enter Quotation Created By (staff/employee name).');
      return;
    }
    if (!customer.name || !customer.name.trim()) {
      alert('Please enter the Customer Name.');
      return;
    }
    if (items.length === 0) {
      alert('Please add at least one appliance to the quotation.');
      return;
    }

    setIsSaving(true);
    setAlertMsg(null);

    try {
      const res = await fetch('/api/quotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer,
          store: customer.store,
          salesPersonName: customer.salesPersonName,
          quotationCreatedBy: customer.quotationCreatedBy,
          referenceArchitectName: customer.referenceArchitectName || '',
          nextFollowUpDate: customer.nextFollowUpDate || '',
          items,
          notes: settings?.defaultNotes,
        }),
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (res.ok && data.success && data.quotation) {
        setLastSavedQuotation(data.quotation);
        setAlertMsg({
          type: 'success',
          text: `Quotation ${data.quotation.quotationNumber} (${data.quotation.store}) generated and saved successfully!`,
        });

        // Trigger automatic PDF download
        window.open(`/api/quotations/${data.quotation.id}/pdf`, '_blank');

        // Refresh sequence
        fetchSettings();
      } else {
        const errText = data.error || `Failed to save quotation (HTTP ${res.status}).`;
        setAlertMsg({ type: 'error', text: errText });
        alert(errText);
      }
    } catch (err: any) {
      const errText = err.message || 'Error generating quotation.';
      setAlertMsg({ type: 'error', text: errText });
      alert(errText);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreviewQuotation = () => {
    if (!customer.store || !customer.store.trim()) {
      alert('Please select a store before previewing the quotation.');
      return;
    }
    setIsPreviewOpen(true);
  };

  const handleDownloadPdf = () => {
    if (lastSavedQuotation) {
      window.open(`/api/quotations/${lastSavedQuotation.id}/pdf`, '_blank');
    } else {
      handleGenerateQuotation();
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation user={user} />

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Success / Info Banner */}
        {alertMsg && (
          <div
            className={`p-3.5 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-between shadow-sm transition-all ${
              alertMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-300 text-red-900'
            }`}
          >
            <div className="flex items-center space-x-2">
              {alertMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              )}
              <span>{alertMsg.text}</span>
            </div>
            {lastSavedQuotation && (
              <a
                href={`/api/quotations/${lastSavedQuotation.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-bold flex items-center space-x-1 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </a>
            )}
          </div>
        )}

        {/* 1. Customer & Store Information Card */}
        <CustomerForm
          customer={customer}
          onChange={handleCustomerChange}
          quotationNumber={quotationNumber}
          user={user}
          salesPersons={salesPersons}
          loadingSalesPersons={loadingSalesPersons}
        />

        {/* 2. Universal Product Search Card */}
        <ProductSearchBox
          onAddProduct={handleAddProduct}
          onOpenManualModal={handleOpenManualModal}
          defaultDiscount={settings?.defaultDiscount || 25}
        />

        {/* 3. Added Products Table */}
        <QuotationTable
          items={items}
          onUpdateItem={handleUpdateItem}
          onRemoveItem={handleRemoveItem}
        />

        {/* 4. Grand Total Summary & PDF Actions */}
        <QuotationSummary
          items={items}
          onPreview={handlePreviewQuotation}
          onGenerate={handleGenerateQuotation}
          onClear={handleClearAll}
          isSaving={isSaving}
        />
      </main>

      {/* Manual Entry Fallback Modal */}
      <ManualProductModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        onAddManualProduct={handleAddProduct}
        initialModel={manualInitialModel}
        defaultDiscount={settings?.defaultDiscount || 25}
      />

      {/* PDF Realistic Preview Modal */}
      {settings && (
        <PdfPreviewModal
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          onDownloadPdf={handleDownloadPdf}
          customer={customer}
          items={items}
          settings={settings}
          quotationNumber={lastSavedQuotation?.quotationNumber || quotationNumber}
        />
      )}

      {/* Simple Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-700">HARITHA ENTERPRISES — Smart Bosch &amp; Siemens Home Appliance Quotation Generator</p>
        <p className="text-[11px] text-slate-400 mt-0.5">Whitefield • Battarahalli • Basavanagudi • Hoskote • Kolar • Automated Official Fetching &amp; Quotation Generator</p>
      </footer>
    </div>
  );
}
