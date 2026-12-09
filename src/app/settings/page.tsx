'use client';

import React, { useState, useEffect } from 'react';
import Navigation from '@/components/Navigation';
import { useCurrentUser } from '@/components/useCurrentUser';
import { useStores } from '@/components/useStores';
import {
  DealershipSettings,
  SalesPerson,
  StoreAccountPublic,
  StoreId,
} from '@/lib/types';
import {
  Save,
  CheckCircle2,
  Building,
  CreditCard,
  FileText,
  Loader2,
  KeyRound,
  Users,
  Plus,
  Trash2,
  ShieldAlert,
  Lock,
  Mail,
} from 'lucide-react';

export default function SettingsPage() {
  const { user, authLoading } = useCurrentUser();
  const isAdminOrSuper = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const availableStores = useStores(isAdminOrSuper);
  const [settings, setSettings] = useState<DealershipSettings | null>(null);
  const [accounts, setAccounts] = useState<StoreAccountPublic[]>([]);
  const [salesPersons, setSalesPersons] = useState<SalesPerson[]>([]);
  const [selectedSpStore, setSelectedSpStore] = useState<StoreId>('whitefield');
  const [newSpName, setNewSpName] = useState('');
  const [spBusy, setSpBusy] = useState(false);

  // Store-only credential reset form state (write-only; never stores or displays existing passwords)
  const [credDrafts, setCredDrafts] = useState<Record<string, { username: string; password: string }>>({});
  const [credStatus, setCredStatus] = useState<{ id: string; text: string; type: 'success' | 'error' } | null>(null);
  const [savingCredId, setSavingCredId] = useState<string | null>(null);

  // Admin self-service password change state
  const [ownCurrentPw, setOwnCurrentPw] = useState('');
  const [ownNewPw, setOwnNewPw] = useState('');
  const [ownConfirmPw, setOwnConfirmPw] = useState('');
  const [ownPwBusy, setOwnPwBusy] = useState(false);
  const [ownPwFeedback, setOwnPwFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Admin self-service recovery configuration state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryKeyDraft, setRecoveryKeyDraft] = useState('');
  const [recoveryCurrentPw, setRecoveryCurrentPw] = useState('');
  const [hasRecoveryKey, setHasRecoveryKey] = useState(false);
  const [recoveryCfgBusy, setRecoveryCfgBusy] = useState(false);
  const [recoveryCfgFeedback, setRecoveryCfgFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notesText, setNotesText] = useState('');
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdminOrSuper) {
      setLoading(false);
      return;
    }
    if (availableStores.length > 0 && !availableStores.some((s) => s.id === selectedSpStore)) {
      setSelectedSpStore(availableStores[0].id);
    }
    fetchAllAdminData();
  }, [authLoading, user, isAdminOrSuper]);

  useEffect(() => {
    if (!user || !isAdminOrSuper) return;
    fetchSalesPersons(selectedSpStore);
  }, [user, isAdminOrSuper, selectedSpStore]);

  const fetchAllAdminData = async () => {
    setLoading(true);
    try {
      const [sRes, cRes, spRes, recRes] = await Promise.all([
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/admin/credentials', { cache: 'no-store' }),
        fetch(`/api/sales-persons?storeId=${encodeURIComponent(selectedSpStore)}`, { cache: 'no-store' }),
        fetch('/api/admin/recovery-config', { cache: 'no-store' }),
      ]);
      const sData = await sRes.json();
      const cData = await cRes.json();
      const spData = await spRes.json();
      const recData = await recRes.json();

      if (sData.settings) {
        setSettings(sData.settings);
        setNotesText((sData.settings.defaultNotes || []).join('\n'));
      }
      if (Array.isArray(cData.accounts)) {
        setAccounts(cData.accounts);
        const initial: Record<string, { username: string; password: string }> = {};
        for (const acc of cData.accounts as StoreAccountPublic[]) {
          initial[acc.id] = { username: acc.username, password: '' };
        }
        setCredDrafts(initial);
      }
      if (Array.isArray(spData.salesPersons)) {
        setSalesPersons(spData.salesPersons);
      }
      if (recRes.ok) {
        setRecoveryEmail(recData.recoveryEmail || '');
        setHasRecoveryKey(!!recData.hasRecoveryKey);
      }
    } catch (e) {
      console.error('Error fetching admin settings:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleOwnPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnPwFeedback(null);
    if (ownNewPw !== ownConfirmPw) {
      setOwnPwFeedback({ text: 'New password and confirmation do not match.', type: 'error' });
      return;
    }
    setOwnPwBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: ownCurrentPw, newPassword: ownNewPw }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOwnCurrentPw('');
        setOwnNewPw('');
        setOwnConfirmPw('');
        setOwnPwFeedback({ text: data.message || 'Password updated successfully.', type: 'success' });
      } else {
        setOwnPwFeedback({ text: data.error || 'Failed to change password.', type: 'error' });
      }
    } catch (err: any) {
      setOwnPwFeedback({ text: err.message || 'Error changing password.', type: 'error' });
    } finally {
      setOwnPwBusy(false);
    }
  };

  const handleSaveRecoveryConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryCfgFeedback(null);
    setRecoveryCfgBusy(true);
    try {
      const res = await fetch('/api/admin/recovery-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: recoveryCurrentPw,
          recoveryEmail: recoveryEmail.trim(),
          recoveryKey: recoveryKeyDraft.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRecoveryCurrentPw('');
        setRecoveryKeyDraft('');
        setHasRecoveryKey(!!data.hasRecoveryKey);
        setRecoveryCfgFeedback({
          text: 'Administrator recovery email & key saved securely.',
          type: 'success',
        });
      } else {
        setRecoveryCfgFeedback({ text: data.error || 'Failed to save recovery configuration.', type: 'error' });
      }
    } catch (err: any) {
      setRecoveryCfgFeedback({ text: err.message || 'Error saving recovery configuration.', type: 'error' });
    } finally {
      setRecoveryCfgBusy(false);
    }
  };

  const fetchSalesPersons = async (storeId: StoreId) => {
    try {
      const res = await fetch(`/api/sales-persons?storeId=${encodeURIComponent(storeId)}`, { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data.salesPersons)) {
        setSalesPersons(data.salesPersons);
      }
    } catch (e) {
      console.error('Error loading sales persons:', e);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;

    setSaving(true);
    setSavedMsg(false);

    const notesArray = notesText
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...settings,
          defaultNotes: notesArray,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.settings) {
        setSettings(data.settings);
        setSavedMsg(true);
        setTimeout(() => setSavedMsg(false), 4000);
      } else {
        alert(data.error || 'Failed to save settings');
      }
    } catch (err: any) {
      alert(err.message || 'Error saving settings');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateCredentials = async (accountId: string) => {
    const draft = credDrafts[accountId];
    if (!draft) return;

    setSavingCredId(accountId);
    setCredStatus(null);
    try {
      const res = await fetch('/api/admin/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId,
          newUsername: draft.username.trim(),
          newPassword: draft.password || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.account) {
        setAccounts((prev) => prev.map((a) => (a.id === accountId ? data.account : a)));
        setCredDrafts((prev) => ({
          ...prev,
          [accountId]: { username: data.account.username, password: '' },
        }));
        setCredStatus({
          id: accountId,
          text: `Updated credentials for ${data.account.storeName}`,
          type: 'success',
        });
      } else {
        setCredStatus({ id: accountId, text: data.error || 'Update failed', type: 'error' });
      }
    } catch (err: any) {
      setCredStatus({ id: accountId, text: err.message || 'Error updating credentials', type: 'error' });
    } finally {
      setSavingCredId(null);
    }
  };

  const handleAddSalesPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSpName.trim();
    if (!clean) return;
    setSpBusy(true);
    try {
      const res = await fetch('/api/sales-persons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeId: selectedSpStore, name: clean }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setNewSpName('');
        await fetchSalesPersons(selectedSpStore);
      } else {
        alert(data.error || 'Failed to add sales person');
      }
    } finally {
      setSpBusy(false);
    }
  };

  const handleRemoveSalesPerson = async (id: string) => {
    setSpBusy(true);
    try {
      const res = await fetch(`/api/sales-persons/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchSalesPersons(selectedSpStore);
      }
    } finally {
      setSpBusy(false);
    }
  };

  const handleFieldChange = (field: keyof DealershipSettings, value: any) => {
    if (!settings) return;
    setSettings({
      ...settings,
      [field]: value,
    });
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
        <Navigation user={user} />
        <div className="flex-grow flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-red-600" />
        </div>
      </div>
    );
  }

  if (!user || !isAdminOrSuper) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
        <Navigation user={user} />
        <main className="flex-grow max-w-3xl w-full mx-auto px-4 py-12">
          <div className="bg-white rounded-lg border border-red-200 shadow-sm p-8 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">Administrator Access Required</h1>
            <p className="text-xs sm:text-sm text-slate-600">
              Store accounts cannot modify dealership settings, store login credentials, or store sales person assignments. Please sign in with an administrator account to access Settings.
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!settings) return null;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation user={user} />

      <main className="flex-grow max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h1 className="font-bold text-slate-900 text-lg sm:text-xl">Dealership &amp; Admin Settings</h1>
            <p className="text-xs text-slate-500">
              Manage store login credentials, store-specific sales persons, company details, and quotation defaults.
            </p>
          </div>

          {savedMsg && (
            <div className="flex items-center space-x-1.5 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded border border-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>Settings Saved Successfully!</span>
            </div>
          )}
        </div>

        {/* My Admin Account Security: Change Own Password & Configure Self-Recovery */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Change My Password */}
          <form
            onSubmit={handleOwnPasswordChange}
            className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center space-x-2 font-semibold text-slate-800 text-sm">
                <Lock className="w-4 h-4 text-red-600" />
                <span>Change My Admin Password</span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">{user.username}</span>
            </div>

            {ownPwFeedback && (
              <div
                className={`p-2.5 rounded text-xs font-semibold border ${
                  ownPwFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                {ownPwFeedback.text}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Current Password</label>
              <input
                type="password"
                value={ownCurrentPw}
                onChange={(e) => setOwnCurrentPw(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                New Password (min 8 chars, upper, lower, number)
              </label>
              <input
                type="password"
                value={ownNewPw}
                onChange={(e) => setOwnNewPw(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Confirm New Password</label>
              <input
                type="password"
                value={ownConfirmPw}
                onChange={(e) => setOwnConfirmPw(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>

            <button
              type="submit"
              disabled={ownPwBusy}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded transition-colors disabled:opacity-50"
            >
              {ownPwBusy ? 'Updating Password...' : 'Update My Password'}
            </button>
          </form>

          {/* Configure My Admin Recovery */}
          <form
            onSubmit={handleSaveRecoveryConfig}
            className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center space-x-2 font-semibold text-slate-800 text-sm">
                <Mail className="w-4 h-4 text-blue-600" />
                <span>My Admin Recovery Settings</span>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  hasRecoveryKey
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {hasRecoveryKey ? 'Recovery Key Active' : 'Key Not Set'}
              </span>
            </div>

            {recoveryCfgFeedback && (
              <div
                className={`p-2.5 rounded text-xs font-semibold border ${
                  recoveryCfgFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                {recoveryCfgFeedback.text}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Recovery Email</label>
              <input
                type="email"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="admin@harithaenterprises.in"
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Personal Recovery Key (min 8 chars; leave blank to keep current)
              </label>
              <input
                type="password"
                value={recoveryKeyDraft}
                onChange={(e) => setRecoveryKeyDraft(e.target.value)}
                placeholder={hasRecoveryKey ? '•••••••• (saved)' : 'Enter secret recovery key'}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Current Admin Password (Required to confirm)
              </label>
              <input
                type="password"
                value={recoveryCurrentPw}
                onChange={(e) => setRecoveryCurrentPw(e.target.value)}
                className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
                required
              />
            </div>

            <button
              type="submit"
              disabled={recoveryCfgBusy}
              className="w-full py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded transition-colors disabled:opacity-50"
            >
              {recoveryCfgBusy ? 'Saving Recovery Config...' : 'Save Recovery Settings'}
            </button>
          </form>
        </section>

        {/* Store Login Credentials Configuration (Store Accounts Only — Never Other Admins) */}
        <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2 font-semibold text-slate-800 text-sm">
              <KeyRound className="w-4 h-4 text-red-600" />
              <span>Store Login Credentials Management</span>
            </div>
            <span className="text-[11px] text-slate-500">Store accounts only • scrypt-hashed and never displayed</span>
          </div>

          <div className="space-y-2.5">
            {accounts.map((acc) => {
              const draft = credDrafts[acc.id] || { username: acc.username, password: '' };
              const isSavingAcc = savingCredId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 bg-slate-50 border border-slate-200 rounded-md"
                >
                  <div className="md:col-span-3">
                    <div className="font-bold text-xs text-slate-900">{acc.storeName}</div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">{acc.role}</div>
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Username</label>
                    <input
                      type="text"
                      value={draft.username}
                      onChange={(e) =>
                        setCredDrafts((prev) => ({
                          ...prev,
                          [acc.id]: { ...draft, username: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono font-semibold text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                      New Password (leave blank to keep unchanged)
                    </label>
                    <input
                      type="password"
                      value={draft.password}
                      onChange={(e) =>
                        setCredDrafts((prev) => ({
                          ...prev,
                          [acc.id]: { ...draft, password: e.target.value },
                        }))
                      }
                      placeholder="Min 8 chars, upper, lower & number"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="button"
                      disabled={isSavingAcc}
                      onClick={() => handleUpdateCredentials(acc.id)}
                      className="w-full md:w-auto px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded transition-colors disabled:opacity-50"
                    >
                      {isSavingAcc ? 'Saving...' : 'Update'}
                    </button>
                  </div>
                  {credStatus?.id === acc.id && (
                    <div
                      className={`md:col-span-12 text-xs font-semibold ${
                        credStatus.type === 'success' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {credStatus.text}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Store-Specific Sales Persons Management */}
        <section className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2 font-semibold text-slate-800 text-sm">
              <Users className="w-4 h-4 text-blue-600" />
              <span>Store Sales Person Assignments</span>
            </div>
            <select
              aria-label="Select store for sales persons"
              value={selectedSpStore}
              onChange={(e) => setSelectedSpStore(e.target.value as StoreId)}
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded font-bold text-slate-900"
            >
              {availableStores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddSalesPerson} className="flex gap-2">
            <input
              type="text"
              value={newSpName}
              onChange={(e) => setNewSpName(e.target.value)}
              placeholder={`Add sales person to ${availableStores.find((s) => s.id === selectedSpStore)?.name || selectedSpStore}...`}
              className="flex-grow px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900"
            />
            <button
              type="submit"
              disabled={spBusy || !newSpName.trim()}
              className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded flex items-center space-x-1 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Sales Person</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {salesPersons.map((sp) => (
              <span
                key={sp.id}
                className="inline-flex items-center space-x-2 px-3 py-1 bg-slate-100 border border-slate-300 rounded-full text-xs font-semibold text-slate-800"
              >
                <span>{sp.name}</span>
                <button
                  type="button"
                  disabled={spBusy}
                  onClick={() => handleRemoveSalesPerson(sp.id)}
                  className="text-slate-400 hover:text-red-600"
                  title={`Remove ${sp.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
            {salesPersons.length === 0 && (
              <p className="text-xs text-slate-500">No active sales persons assigned to this store.</p>
            )}
          </div>
        </section>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Company Information Card */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
            <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-slate-100 font-semibold text-slate-800 text-sm">
              <Building className="w-4 h-4 text-red-600" />
              <span>Company &amp; Dealership Info</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  value={settings.companyName}
                  onChange={(e) => handleFieldChange('companyName', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline / Subheading</label>
                <input
                  type="text"
                  value={settings.tagline}
                  onChange={(e) => handleFieldChange('tagline', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={settings.address}
                  onChange={(e) => handleFieldChange('address', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number(s)</label>
                <input
                  type="text"
                  value={settings.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={settings.email}
                  onChange={(e) => handleFieldChange('email', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
                <input
                  type="text"
                  value={settings.gstNumber}
                  onChange={(e) => handleFieldChange('gstNumber', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded uppercase font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Quotation Discount (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={settings.defaultDiscount}
                  onChange={(e) => handleFieldChange('defaultDiscount', parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded font-bold text-red-600 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Bank & Payment Information Card */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
            <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-slate-100 font-semibold text-slate-800 text-sm">
              <CreditCard className="w-4 h-4 text-blue-600" />
              <span>Banking &amp; Payment Details</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Beneficiary / Account Name</label>
                <input
                  type="text"
                  value={settings.accountName}
                  onChange={(e) => handleFieldChange('accountName', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number</label>
                <input
                  type="text"
                  value={settings.accountNumber}
                  onChange={(e) => handleFieldChange('accountNumber', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={settings.bankName}
                  onChange={(e) => handleFieldChange('bankName', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code</label>
                <input
                  type="text"
                  value={settings.ifscCode}
                  onChange={(e) => handleFieldChange('ifscCode', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded uppercase font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">SWIFT Code</label>
                <input
                  type="text"
                  value={settings.swiftCode}
                  onChange={(e) => handleFieldChange('swiftCode', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded uppercase font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
                <input
                  type="text"
                  value={settings.branch}
                  onChange={(e) => handleFieldChange('branch', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Quotation Numbering & Notes */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
            <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-slate-100 font-semibold text-slate-800 text-sm">
              <FileText className="w-4 h-4 text-emerald-600" />
              <span>Quotation Numbering &amp; Default Notes</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quotation Prefix</label>
                <input
                  type="text"
                  value={settings.quotationPrefix}
                  onChange={(e) => handleFieldChange('quotationPrefix', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Next Sequence Number</label>
                <input
                  type="number"
                  min="1"
                  value={settings.nextSequence}
                  onChange={(e) => handleFieldChange('nextSequence', parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded font-mono font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Terms &amp; Statutory Notes (1 per line)
              </label>
              <textarea
                rows={10}
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-800 leading-relaxed font-mono"
              />
            </div>
          </div>

          {/* Submit Action */}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm rounded-md flex items-center space-x-2 shadow transition-colors disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-red-400" />
                  <span>Saving Settings...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>SAVE SETTINGS</span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
