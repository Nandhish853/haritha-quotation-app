'use client';

import React, { useState } from 'react';
import { StoreAccountPublic, StoreInfo } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { Building2, Plus, Edit3, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

export interface StoreWithStats extends StoreInfo {
  quotationCount: number;
  totalValue: number;
  salesPersonCount: number;
  assignedAdmins: Array<{ id: string; username: string; fullName: string }>;
}

interface StoresPanelProps {
  stores: StoreWithStats[];
  admins: StoreAccountPublic[];
  onRefresh: () => Promise<void>;
}

export default function StoresPanel({ stores, admins, onRefresh }: StoresPanelProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [initialUsername, setInitialUsername] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAssignedAdmins, setEditAssignedAdmins] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/super-admin/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          address: address.trim(),
          phone: phone.trim(),
          email: email.trim(),
          initialUsername: initialUsername.trim() || undefined,
          initialPassword: initialPassword || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setName('');
        setAddress('');
        setPhone('');
        setEmail('');
        setInitialUsername('');
        setInitialPassword('');
        setFeedback({ text: `Created store "${data.store.name}" (ID: ${data.store.id}).`, type: 'success' });
        await onRefresh();
      } else {
        setFeedback({ text: data.error || 'Failed to create store.', type: 'error' });
      }
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (s: StoreWithStats) => {
    setEditingStoreId(s.id);
    setEditName(s.name);
    setEditAddress(s.address || '');
    setEditPhone(s.phone || '');
    setEditEmail(s.email || '');
    setEditAssignedAdmins(
      admins.filter((a) => a.storeScope === 'ASSIGNED' && (a.assignedStoreIds || []).includes(s.id)).map((a) => a.id)
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStoreId) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/stores/${editingStoreId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          address: editAddress.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim(),
          assignedAdminIds: editAssignedAdmins,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingStoreId(null);
        setFeedback({ text: `Updated store "${data.store.name}".`, type: 'success' });
        await onRefresh();
      } else {
        setFeedback({ text: data.error || 'Failed to update store.', type: 'error' });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStoreActive = async (s: StoreWithStats) => {
    setFeedback(null);
    const res = await fetch(`/api/super-admin/stores/${s.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: s.isActive === false }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setFeedback({
        text: `${s.name} is now ${s.isActive === false ? 'Active' : 'Deactivated'}.`,
        type: 'success',
      });
      await onRefresh();
    } else {
      setFeedback({ text: data.error || 'Failed to change store status.', type: 'error' });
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

      {/* Add Store */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <Plus className="w-4 h-4 text-red-600" />
            <h2 className="text-sm font-bold text-slate-900">Add New Showroom / Store</h2>
          </div>
          <span className="text-[11px] text-slate-500">Existing store IDs are preserved untouched</span>
        </div>

        <form onSubmit={handleCreateStore} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Store Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Indiranagar"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Store phone"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="store@haritha.in"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Showroom address"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Optional Store Login Username
              </label>
              <input
                type="text"
                value={initialUsername}
                onChange={(e) => setInitialUsername(e.target.value)}
                placeholder="Auto slug if password set"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Optional Store Login Password
              </label>
              <input
                type="password"
                value={initialPassword}
                onChange={(e) => setInitialPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower & number"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-md flex items-center gap-1.5 disabled:opacity-50"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{creating ? 'Creating Store...' : 'Add Store'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Registered Stores */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
            <Building2 className="w-4 h-4 text-red-400" />
            <span>Registered Stores ({stores.length})</span>
          </h3>
        </div>

        <div className="divide-y divide-slate-200">
          {stores.map((s) => {
            const isEditing = editingStoreId === s.id;
            return (
              <div key={s.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{s.name}</span>
                      <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 border border-slate-300 rounded">
                        ID: {s.id}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          s.isActive !== false
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-red-50 text-red-700 border-red-300'
                        }`}
                      >
                        {s.isActive !== false ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {s.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-4">
                      <span>Quotations: <strong>{s.quotationCount}</strong></span>
                      <span>Total Value: <strong>{formatINR(s.totalValue)}</strong></span>
                      <span>Sales Persons: <strong>{s.salesPersonCount}</strong></span>
                      {s.phone && <span>Phone: {s.phone}</span>}
                      {s.email && <span>Email: {s.email}</span>}
                    </div>
                    {s.assignedAdmins && s.assignedAdmins.length > 0 && (
                      <div className="text-[11px] text-slate-500 mt-1">
                        Admins with access: {s.assignedAdmins.map((a) => `@${a.username}`).join(', ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingStoreId(null) : startEditing(s))}
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded border border-slate-300 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleStoreActive(s)}
                      className={`px-2.5 py-1 text-xs font-bold rounded border ${
                        s.isActive !== false
                          ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-300'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                      }`}
                    >
                      {s.isActive !== false ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form onSubmit={handleSaveEdit} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Name</label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Phone</label>
                        <input
                          type="text"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Email</label>
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Address</label>
                        <input
                          type="text"
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>

                    {admins.some((a) => a.storeScope === 'ASSIGNED') && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-700">
                          Assign Scoped Admins to this Store (ALL-scope admins always have access):
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {admins
                            .filter((a) => a.storeScope === 'ASSIGNED')
                            .map((adm) => (
                              <label key={adm.id} className="inline-flex items-center gap-1.5 text-xs bg-white px-2 py-1 rounded border">
                                <input
                                  type="checkbox"
                                  checked={editAssignedAdmins.includes(adm.id)}
                                  onChange={() =>
                                    setEditAssignedAdmins((prev) =>
                                      prev.includes(adm.id) ? prev.filter((x) => x !== adm.id) : [...prev, adm.id]
                                    )
                                  }
                                />
                                <span>{adm.fullName || adm.username} (@{adm.username})</span>
                              </label>
                            ))}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingStoreId(null)}
                        className="px-3 py-1 text-xs bg-white border border-slate-300 rounded"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="px-3 py-1 text-xs font-bold bg-slate-900 text-white rounded"
                      >
                        {savingEdit ? 'Saving...' : 'Save Store'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
