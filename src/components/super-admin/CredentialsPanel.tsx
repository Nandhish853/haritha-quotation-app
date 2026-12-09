'use client';

import React, { useState, useEffect } from 'react';
import { StoreAccountPublic } from '@/lib/types';
import { KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';

interface CredentialsPanelProps {
  accounts: StoreAccountPublic[];
  onRefresh: () => Promise<void>;
}

export default function CredentialsPanel({ accounts, onRefresh }: CredentialsPanelProps) {
  const [drafts, setDrafts] = useState<Record<string, { username: string; password: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [credFeedback, setCredFeedback] = useState<{ id: string; text: string; type: 'success' | 'error' } | null>(null);

  // Own Super Admin password change
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [ownBusy, setOwnBusy] = useState(false);
  const [ownMsg, setOwnMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Own Super Admin recovery config
  const [recEmail, setRecEmail] = useState('');
  const [recKey, setRecKey] = useState('');
  const [recCurrPw, setRecCurrPw] = useState('');
  const [hasRecKey, setHasRecKey] = useState(false);
  const [recBusy, setRecBusy] = useState(false);
  const [recMsg, setRecMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const next: Record<string, { username: string; password: string }> = {};
    for (const acc of accounts) {
      next[acc.id] = { username: acc.username, password: '' };
    }
    setDrafts(next);
  }, [accounts]);

  useEffect(() => {
    fetch('/api/admin/recovery-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setRecEmail(d.recoveryEmail || '');
          setHasRecKey(!!d.hasRecoveryKey);
        }
      })
      .catch(() => {});
  }, []);

  const handleResetAccount = async (accountId: string) => {
    const draft = drafts[accountId];
    if (!draft) return;
    setSavingId(accountId);
    setCredFeedback(null);
    try {
      const res = await fetch('/api/super-admin/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId,
          newUsername: draft.username.trim(),
          newPassword: draft.password || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCredFeedback({
          id: accountId,
          text: `Updated credentials for ${data.account.role} "${data.account.username}".`,
          type: 'success',
        });
        await onRefresh();
      } else {
        setCredFeedback({ id: accountId, text: data.error || 'Update failed.', type: 'error' });
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnMsg(null);
    if (newPw !== confirmPw) {
      setOwnMsg({ text: 'New passwords do not match.', type: 'error' });
      return;
    }
    setOwnBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCurrentPw('');
        setNewPw('');
        setConfirmPw('');
        setOwnMsg({ text: data.message || 'Password updated.', type: 'success' });
      } else {
        setOwnMsg({ text: data.error || 'Password update failed.', type: 'error' });
      }
    } finally {
      setOwnBusy(false);
    }
  };

  const handleSaveRecoveryConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecBusy(true);
    setRecMsg(null);
    try {
      const res = await fetch('/api/admin/recovery-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: recCurrPw,
          recoveryEmail: recEmail.trim(),
          recoveryKey: recKey || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRecCurrPw('');
        setRecKey('');
        setHasRecKey(!!data.hasRecoveryKey);
        setRecMsg({ text: 'Super Admin recovery settings saved.', type: 'success' });
      } else {
        setRecMsg({ text: data.error || 'Failed to save recovery config.', type: 'error' });
      }
    } finally {
      setRecBusy(false);
    }
  };

  const adminAccounts = accounts.filter((a) => a.role === 'ADMIN');
  const storeAccounts = accounts.filter((a) => a.role === 'STORE');

  const renderGroup = (title: string, items: StoreAccountPublic[]) => (
    <div className="space-y-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">{title}</h3>
      {items.map((acc) => {
        const draft = drafts[acc.id] || { username: acc.username, password: '' };
        return (
          <div
            key={acc.id}
            className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 bg-slate-50 border border-slate-200 rounded-lg"
          >
            <div className="md:col-span-3">
              <div className="font-bold text-xs text-slate-900">{acc.fullName || acc.storeName}</div>
              <div className="text-[10px] font-bold uppercase text-slate-500">
                {acc.role} {acc.isActive ? '' : '(INACTIVE)'}
              </div>
            </div>
            <div className="md:col-span-3">
              <input
                type="text"
                value={draft.username}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [acc.id]: { ...draft, username: e.target.value } }))
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono font-semibold"
              />
            </div>
            <div className="md:col-span-4">
              <input
                type="password"
                value={draft.password}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [acc.id]: { ...draft, password: e.target.value } }))
                }
                placeholder="New password (leave blank to keep)"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="button"
                disabled={savingId === acc.id}
                onClick={() => handleResetAccount(acc.id)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded disabled:opacity-50"
              >
                {savingId === acc.id ? 'Saving...' : 'Reset'}
              </button>
            </div>
            {credFeedback?.id === acc.id && (
              <div
                className={`md:col-span-12 text-xs font-semibold ${
                  credFeedback.type === 'success' ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {credFeedback.text}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Own Super Admin Password & Recovery */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleChangeOwnPassword}
          className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center space-x-2 font-bold text-slate-900 text-sm">
              <Lock className="w-4 h-4 text-red-600" />
              <span>Change My Super Admin Password</span>
            </div>
            <span className="text-[11px] text-slate-500">Self-only</span>
          </div>

          {ownMsg && (
            <div
              className={`p-2 rounded text-xs font-semibold border ${
                ownMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {ownMsg.text}
            </div>
          )}

          <input
            type="password"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            placeholder="Current Super Admin password"
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            required
          />
          <input
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="New password (min 8 chars, upper, lower, number)"
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            required
          />
          <input
            type="password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="Confirm new password"
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            required
          />
          <button
            type="submit"
            disabled={ownBusy}
            className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded"
          >
            {ownBusy ? 'Updating...' : 'Update My Password'}
          </button>
        </form>

        <form
          onSubmit={handleSaveRecoveryConfig}
          className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center space-x-2 font-bold text-slate-900 text-sm">
              <Mail className="w-4 h-4 text-red-600" />
              <span>My Super Admin Self-Recovery Settings</span>
            </div>
            <span className="text-[11px] text-slate-500">
              {hasRecKey ? 'Key Configured' : 'Not Configured'}
            </span>
          </div>

          {recMsg && (
            <div
              className={`p-2 rounded text-xs font-semibold border ${
                recMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {recMsg.text}
            </div>
          )}

          <input
            type="email"
            value={recEmail}
            onChange={(e) => setRecEmail(e.target.value)}
            placeholder="Recovery email"
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            required
          />
          <input
            type="password"
            value={recKey}
            onChange={(e) => setRecKey(e.target.value)}
            placeholder={hasRecKey ? '•••••••• (leave blank to keep current)' : 'Recovery key (min 8 chars)'}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
          />
          <input
            type="password"
            value={recCurrPw}
            onChange={(e) => setRecCurrPw(e.target.value)}
            placeholder="Current Super Admin password to confirm"
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            required
          />
          <button
            type="submit"
            disabled={recBusy}
            className="w-full py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded"
          >
            {recBusy ? 'Saving...' : 'Save Recovery Configuration'}
          </button>
        </form>
      </section>

      {/* Reset ADMIN & STORE Passwords */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2 font-bold text-slate-900 text-sm">
            <KeyRound className="w-4 h-4 text-red-600" />
            <span>ADMIN &amp; STORE Credential Management</span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            SUPER_ADMIN cannot reset other SUPER_ADMIN accounts
          </span>
        </div>

        {renderGroup(`Administrator Accounts (${adminAccounts.length})`, adminAccounts)}
        {renderGroup(`Store Accounts (${storeAccounts.length})`, storeAccounts)}
      </section>
    </div>
  );
}
