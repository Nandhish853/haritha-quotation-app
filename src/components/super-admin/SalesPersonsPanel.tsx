'use client';

import React, { useState, useEffect } from 'react';
import { SalesPerson, StoreInfo } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { Users, Plus, Edit3, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

interface SalesPersonWithPerf extends SalesPerson {
  storeName: string;
  quotationCount: number;
  totalValue: number;
  orderTakenCount: number;
}

interface SalesPersonsPanelProps {
  stores: StoreInfo[];
}

export default function SalesPersonsPanel({ stores }: SalesPersonsPanelProps) {
  const [list, setList] = useState<SalesPersonWithPerf[]>([]);
  const [loading, setLoading] = useState(true);
  const [storeFilter, setStoreFilter] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [targetStoreId, setTargetStoreId] = useState(stores[0]?.id || 'whitefield');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editStoreId, setEditStoreId] = useState('');

  const fetchSalesPersons = async () => {
    setLoading(true);
    try {
      const url = storeFilter
        ? `/api/super-admin/sales-persons?storeId=${encodeURIComponent(storeFilter)}`
        : '/api/super-admin/sales-persons';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.salesPersons)) {
        setList(data.salesPersons);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalesPersons();
  }, [storeFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/super-admin/sales-persons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeId: targetStoreId,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setName('');
        setPhone('');
        setEmail('');
        setFeedback({ text: `Added sales person "${data.salesPerson.name}".`, type: 'success' });
        await fetchSalesPersons();
      } else {
        setFeedback({ text: data.error || 'Failed to add sales person.', type: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/sales-persons/${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim(),
          storeId: editStoreId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingId(null);
        setFeedback({ text: `Updated "${data.salesPerson.name}".`, type: 'success' });
        await fetchSalesPersons();
      } else {
        setFeedback({ text: data.error || 'Update failed.', type: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (sp: SalesPersonWithPerf) => {
    const res = await fetch(`/api/super-admin/sales-persons/${sp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !sp.isActive }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      await fetchSalesPersons();
    } else {
      setFeedback({ text: data.error || 'Status change failed.', type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs font-semibold border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Add Sales Person */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
        <div className="flex items-center space-x-2 pb-2 border-b border-slate-100">
          <Plus className="w-4 h-4 text-red-600" />
          <h2 className="text-sm font-bold text-slate-900">Add Sales Person to Any Store</h2>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Store *</label>
            <select
              value={targetStoreId}
              onChange={(e) => setTargetStoreId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-semibold"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sales person name"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Optional phone"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Optional email"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Sales Person</span>
          </button>
        </form>
      </section>

      {/* Sales Person Directory & Performance */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            <Users className="w-4 h-4 text-red-400" />
            <span>Sales Persons &amp; Store Performance ({list.length})</span>
          </div>
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 text-white rounded"
          >
            <option value="">All Stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-8 flex justify-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-red-600 mr-2" />
            Loading sales persons...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Assigned Store</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Quotations</th>
                  <th className="py-2.5 px-3 text-right">Orders Taken</th>
                  <th className="py-2.5 px-3 text-right">Total Quoted Value</th>
                  <th className="py-2.5 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {list.map((sp) => (
                  <React.Fragment key={sp.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-bold text-slate-900">{sp.name}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700">{sp.storeName}</td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-500">
                        {[sp.phone, sp.email].filter(Boolean).join(' • ') || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            sp.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {sp.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          {sp.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">{sp.quotationCount}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700">
                        {sp.orderTakenCount}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                        {formatINR(sp.totalValue)}
                      </td>
                      <td className="py-2.5 px-3 text-center space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === sp.id) {
                              setEditingId(null);
                            } else {
                              setEditingId(sp.id);
                              setEditName(sp.name);
                              setEditPhone(sp.phone || '');
                              setEditEmail(sp.email || '');
                              setEditStoreId(sp.storeId);
                            }
                          }}
                          className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-semibold inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(sp)}
                          className={`px-2 py-1 text-[11px] font-bold rounded border ${
                            sp.isActive
                              ? 'bg-red-50 text-red-700 border-red-300'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          }`}
                        >
                          {sp.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                    {editingId === sp.id && (
                      <tr>
                        <td colSpan={8} className="bg-slate-50 p-3 border-b border-slate-200">
                          <form onSubmit={handleSaveEdit} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                              required
                            />
                            <select
                              value={editStoreId}
                              onChange={(e) => setEditStoreId(e.target.value)}
                              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded font-semibold"
                            >
                              {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editPhone}
                              onChange={(e) => setEditPhone(e.target.value)}
                              placeholder="Phone"
                              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              placeholder="Email"
                              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <div className="flex gap-2 justify-end">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="px-3 py-1 text-xs font-bold bg-slate-900 text-white rounded"
                              >
                                Save
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
