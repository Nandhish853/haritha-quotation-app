'use client';

import React, { useState } from 'react';
import {
  ADMIN_PERMISSION_OPTIONS,
  StoreAccountPublic,
  StoreInfo,
} from '@/lib/types';

const ADMIN_PERMISSION_LABELS: Record<string, string> = {
  MANAGE_STORE_CREDENTIALS: 'Manage Store Credentials',
  MANAGE_SALES_PERSONS: 'Manage Sales Persons',
  MANAGE_SETTINGS: 'Manage Global Settings',
  VIEW_ALL_QUOTATIONS: 'View Quotations',
  UPDATE_QUOTATION_STATUS: 'Update Quotation Status',
};
import {
  UserPlus,
  Edit3,
  KeyRound,
  CheckCircle2,
  XCircle,
  Shield,
  Building2,
  Loader2,
} from 'lucide-react';

interface AdminsPanelProps {
  admins: StoreAccountPublic[];
  stores: StoreInfo[];
  onRefresh: () => Promise<void>;
}

export default function AdminsPanel({ admins, stores, onRefresh }: AdminsPanelProps) {
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [storeScope, setStoreScope] = useState<'ALL' | 'ASSIGNED'>('ALL');
  const [assignedStoreIds, setAssignedStoreIds] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([...ADMIN_PERMISSION_OPTIONS]);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Edit modal / inline drawer state
  const [editingAdminId, setEditingAdminId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editScope, setEditScope] = useState<'ALL' | 'ASSIGNED'>('ALL');
  const [editStoreIds, setEditStoreIds] = useState<string[]>([]);
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Password reset state
  const [resetAdminId, setResetAdminId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const toggleItem = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/super-admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          fullName: fullName.trim(),
          email: email.trim(),
          storeScope,
          assignedStoreIds: storeScope === 'ASSIGNED' ? assignedStoreIds : [],
          permissions,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUsername('');
        setPassword('');
        setFullName('');
        setEmail('');
        setStoreScope('ALL');
        setAssignedStoreIds([]);
        setPermissions([...ADMIN_PERMISSION_OPTIONS]);
        setFeedback({ text: `Created ADMIN account "${data.admin.username}".`, type: 'success' });
        await onRefresh();
      } else {
        setFeedback({ text: data.error || 'Failed to create admin account.', type: 'error' });
      }
    } catch (err: any) {
      setFeedback({ text: err.message || 'Request failed.', type: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (adm: StoreAccountPublic) => {
    setEditingAdminId(adm.id);
    setEditFullName(adm.fullName || '');
    setEditEmail(adm.email || '');
    setEditScope(adm.storeScope === 'ASSIGNED' ? 'ASSIGNED' : 'ALL');
    setEditStoreIds(adm.assignedStoreIds || []);
    setEditPerms(adm.permissions && adm.permissions.length > 0 ? adm.permissions : [...ADMIN_PERMISSION_OPTIONS]);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdminId) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/admins/${editingAdminId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editFullName.trim(),
          email: editEmail.trim(),
          storeScope: editScope,
          assignedStoreIds: editScope === 'ASSIGNED' ? editStoreIds : [],
          permissions: editPerms,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingAdminId(null);
        setFeedback({ text: `Updated ADMIN "${data.admin.username}".`, type: 'success' });
        await onRefresh();
      } else {
        setFeedback({ text: data.error || 'Failed to update admin.', type: 'error' });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (adm: StoreAccountPublic) => {
    setFeedback(null);
    const res = await fetch(`/api/super-admin/admins/${adm.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !adm.isActive }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      setFeedback({
        text: `${adm.username} is now ${!adm.isActive ? 'Active' : 'Deactivated'}.`,
        type: 'success',
      });
      await onRefresh();
    } else {
      setFeedback({ text: data.error || 'Status update failed.', type: 'error' });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetAdminId || !resetPassword) return;
    setResetBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/super-admin/admins/${resetAdminId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: resetPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setResetAdminId(null);
        setResetPassword('');
        setFeedback({
          text: `Password reset for "${data.account.username}". All prior sessions invalidated.`,
          type: 'success',
        });
        await onRefresh();
      } else {
        setFeedback({ text: data.error || 'Password reset failed.', type: 'error' });
      }
    } finally {
      setResetBusy(false);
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

      {/* Create New ADMIN Account */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center space-x-2 pb-3 border-b border-slate-100">
          <UserPlus className="w-4 h-4 text-red-600" />
          <h2 className="text-sm font-bold text-slate-900">Provision New ADMIN Account</h2>
        </div>

        <form onSubmit={handleCreateAdmin} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Username *</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. admin_east"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Manager Name"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="manager@haritha.in"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Initial Password *</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower & number"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-600" />
                  Store Access Scope
                </span>
                <select
                  value={storeScope}
                  onChange={(e) => setStoreScope(e.target.value as 'ALL' | 'ASSIGNED')}
                  className="px-2 py-1 text-xs bg-white border border-slate-300 rounded font-semibold"
                >
                  <option value="ALL">All Stores</option>
                  <option value="ASSIGNED">Assigned Stores Only</option>
                </select>
              </div>
              {storeScope === 'ASSIGNED' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {stores.map((s) => (
                    <label
                      key={s.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={assignedStoreIds.includes(s.id)}
                        onChange={() => toggleItem(assignedStoreIds, s.id, setAssignedStoreIds)}
                      />
                      <span>{s.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-slate-600" />
                Permissions
              </span>
              <div className="flex flex-wrap gap-2">
                {ADMIN_PERMISSION_OPTIONS.map((perm) => (
                  <label
                    key={perm}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={permissions.includes(perm)}
                      onChange={() => toggleItem(permissions, perm, setPermissions)}
                    />
                    <span>{ADMIN_PERMISSION_LABELS[perm]}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-md flex items-center gap-1.5 disabled:opacity-50"
            >
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>{creating ? 'Creating Admin...' : 'Create ADMIN Account'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Registered ADMIN Accounts List */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider">Registered ADMIN Accounts ({admins.length})</h3>
          <span className="text-[11px] text-slate-300">SUPER_ADMIN cannot create or reset other SUPER_ADMIN accounts</span>
        </div>

        <div className="divide-y divide-slate-200">
          {admins.map((adm) => {
            const isEditing = editingAdminId === adm.id;
            const isResetting = resetAdminId === adm.id;

            return (
              <div key={adm.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{adm.fullName || adm.username}</span>
                      <span className="font-mono text-xs px-2 py-0.5 bg-slate-100 border border-slate-300 rounded text-slate-800">
                        @{adm.username}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          adm.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-red-50 text-red-700 border-red-300'
                        }`}
                      >
                        {adm.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {adm.isActive ? 'Active' : 'Inactive'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                        {adm.storeScope === 'ASSIGNED'
                          ? `Assigned (${adm.assignedStoreIds?.length || 0} stores)`
                          : 'All Stores'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 space-x-3">
                      {adm.email && <span>Email: {adm.email}</span>}
                      <span>Created: {new Date(adm.createdAt).toLocaleDateString()}</span>
                      <span>Updated: {new Date(adm.updatedAt).toLocaleString()}</span>
                      {adm.lastLoginAt && <span>Last Login: {new Date(adm.lastLoginAt).toLocaleString()}</span>}
                    </div>
                    {adm.storeScope === 'ASSIGNED' && adm.assignedStoreIds && adm.assignedStoreIds.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {adm.assignedStoreIds.map((sid) => {
                          const s = stores.find((st) => st.id === sid);
                          return (
                            <span
                              key={sid}
                              className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded border border-slate-200"
                            >
                              {s?.name || sid}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingAdminId(null) : startEditing(adm))}
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded border border-slate-300 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetAdminId(isResetting ? null : adm.id);
                        setResetPassword('');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 rounded border border-amber-300 flex items-center gap-1"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(adm)}
                      className={`px-2.5 py-1 text-xs font-bold rounded border ${
                        adm.isActive
                          ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-300'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                      }`}
                    >
                      {adm.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form onSubmit={handleSaveEdit} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Full Name</label>
                        <input
                          type="text"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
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
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Store Scope</label>
                        <select
                          value={editScope}
                          onChange={(e) => setEditScope(e.target.value as 'ALL' | 'ASSIGNED')}
                          className="w-full px-2.5 py-1 text-xs bg-white border border-slate-300 rounded font-semibold"
                        >
                          <option value="ALL">All Stores</option>
                          <option value="ASSIGNED">Assigned Stores Only</option>
                        </select>
                      </div>
                    </div>

                    {editScope === 'ASSIGNED' && (
                      <div className="flex flex-wrap gap-2">
                        {stores.map((s) => (
                          <label key={s.id} className="inline-flex items-center gap-1.5 text-xs bg-white px-2 py-1 rounded border">
                            <input
                              type="checkbox"
                              checked={editStoreIds.includes(s.id)}
                              onChange={() => toggleItem(editStoreIds, s.id, setEditStoreIds)}
                            />
                            <span>{s.name}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {ADMIN_PERMISSION_OPTIONS.map((perm) => (
                        <label key={perm} className="inline-flex items-center gap-1.5 text-xs bg-white px-2 py-1 rounded border">
                          <input
                            type="checkbox"
                            checked={editPerms.includes(perm)}
                            onChange={() => toggleItem(editPerms, perm, setEditPerms)}
                          />
                          <span>{ADMIN_PERMISSION_LABELS[perm]}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingAdminId(null)}
                        className="px-3 py-1 text-xs font-semibold bg-white border border-slate-300 rounded"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="px-3 py-1 text-xs font-bold bg-slate-900 text-white rounded"
                      >
                        {savingEdit ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                )}

                {isResetting && (
                  <form onSubmit={handleResetPassword} className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex flex-wrap items-center gap-2">
                    <input
                      type="password"
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="New password (min 8 chars, upper, lower & number)"
                      className="flex-grow min-w-[240px] px-3 py-1.5 text-xs bg-white border border-amber-300 rounded"
                      required
                    />
                    <button
                      type="submit"
                      disabled={resetBusy}
                      className="px-3 py-1.5 bg-red-600 text-white text-xs font-bold rounded"
                    >
                      {resetBusy ? 'Resetting...' : 'Confirm Password Reset'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetAdminId(null)}
                      className="px-3 py-1.5 bg-white border border-slate-300 text-xs rounded"
                    >
                      Cancel
                    </button>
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
