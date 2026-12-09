'use client';

import React, { useState, useEffect } from 'react';
import { AuditLogEntry, DealershipSettings } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import {
  Activity,
  Save,
  Building,
  CreditCard,
  FileText,
  CheckCircle2,
  Loader2,
  Shield,
} from 'lucide-react';

export function GlobalSettingsPanel({
  settings,
  onSaved,
}: {
  settings: DealershipSettings | null;
  onSaved: (updated: DealershipSettings) => void;
}) {
  const [draft, setDraft] = useState<DealershipSettings | null>(settings);
  const [notesText, setNotesText] = useState((settings?.defaultNotes || []).join('\n'));
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
    setNotesText((settings?.defaultNotes || []).join('\n'));
  }, [settings]);

  if (!draft) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedMsg(false);
    try {
      const payload: DealershipSettings = {
        ...draft,
        defaultNotes: notesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
      };
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success && data.settings) {
        onSaved(data.settings);
        setSavedMsg(true);
        setTimeout(() => setSavedMsg(false), 3500);
      } else {
        setErrorMsg(data.error || 'Failed to save global settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 font-semibold">
          {errorMsg}
        </div>
      )}
      {savedMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-bold flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4" />
          <span>Global Settings saved and audit-logged successfully.</span>
        </div>
      )}

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center space-x-2 pb-2 border-b border-slate-100 font-bold text-slate-900 text-sm">
          <Building className="w-4 h-4 text-red-600" />
          <span>Dealership Information</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Company Name</label>
            <input
              type="text"
              value={draft.companyName}
              onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-bold"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">GST Number</label>
            <input
              type="text"
              value={draft.gstNumber || ''}
              onChange={(e) => setDraft({ ...draft, gstNumber: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={draft.phone || ''}
              onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={draft.email || ''}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Dealership Address</label>
            <input
              type="text"
              value={draft.address || ''}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center space-x-2 pb-2 border-b border-slate-100 font-bold text-slate-900 text-sm">
          <CreditCard className="w-4 h-4 text-emerald-600" />
          <span>Banking Information</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Account Name</label>
            <input
              type="text"
              value={draft.accountName}
              onChange={(e) => setDraft({ ...draft, accountName: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Account Number</label>
            <input
              type="text"
              value={draft.accountNumber}
              onChange={(e) => setDraft({ ...draft, accountNumber: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">IFSC Code</label>
            <input
              type="text"
              value={draft.ifscCode}
              onChange={(e) => setDraft({ ...draft, ifscCode: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">SWIFT Code</label>
            <input
              type="text"
              value={draft.swiftCode || ''}
              onChange={(e) => setDraft({ ...draft, swiftCode: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Bank Name</label>
            <input
              type="text"
              value={draft.bankName}
              onChange={(e) => setDraft({ ...draft, bankName: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Branch</label>
            <input
              type="text"
              value={draft.branch}
              onChange={(e) => setDraft({ ...draft, branch: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center space-x-2 pb-2 border-b border-slate-100 font-bold text-slate-900 text-sm">
          <FileText className="w-4 h-4 text-blue-600" />
          <span>Quotation Defaults &amp; Sequence</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Quotation Prefix</label>
            <input
              type="text"
              value={draft.quotationPrefix}
              onChange={(e) => setDraft({ ...draft, quotationPrefix: e.target.value })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Next Sequence Number</label>
            <input
              type="number"
              min={1}
              value={draft.nextSequence}
              onChange={(e) => setDraft({ ...draft, nextSequence: Math.max(1, parseInt(e.target.value) || 1) })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Default Discount (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={draft.defaultDiscount}
              onChange={(e) => setDraft({ ...draft, defaultDiscount: Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)) })}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Default Quotation Notes (One note per line)
          </label>
          <textarea
            rows={6}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded font-mono"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving...' : 'Save Global Settings'}</span>
          </button>
        </div>
      </section>
    </form>
  );
}

export function SystemMonitoringPanel({ overview }: { overview: any }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>(overview?.recentActivity || []);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '150' });
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      const res = await fetch(`/api/super-admin/audit-logs?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [actionFilter]);

  return (
    <div className="space-y-6">
      {overview && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-[11px] font-semibold text-slate-500">Active / Inactive Stores</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {overview.activeStores} <span className="text-xs font-normal text-slate-400">/ {overview.inactiveStores} inactive</span>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-[11px] font-semibold text-slate-500">Active / Inactive Admins</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {overview.activeAdmins} <span className="text-xs font-normal text-slate-400">/ {overview.inactiveAdmins} inactive</span>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-[11px] font-semibold text-slate-500">Active / Inactive Store Accounts</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {overview.activeStoreAccounts} <span className="text-xs font-normal text-slate-400">/ {overview.inactiveStoreAccounts} inactive</span>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-[11px] font-semibold text-slate-500">Total Quoted Volume</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {formatINR(overview.totalQuotationValue || 0)}
            </div>
          </div>
        </section>
      )}

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            <Shield className="w-4 h-4 text-amber-400" />
            <span>Immutable Security &amp; Administrative Audit Log ({logs.length})</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Filter action (e.g. CREATE_ADMIN_ACCOUNT)"
              className="px-2.5 py-1 text-xs bg-slate-800 border border-slate-700 text-white rounded w-60"
            />
            <button
              type="button"
              onClick={fetchLogs}
              className="px-3 py-1 text-xs bg-red-600 hover:bg-red-700 text-white font-bold rounded flex items-center gap-1"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex justify-center text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-red-600 mr-2" />
            Loading audit logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No audit events recorded matching filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Actor</th>
                  <th className="py-2 px-3">Role</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Target</th>
                  <th className="py-2 px-3">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-3 whitespace-nowrap text-[11px] text-slate-600">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900">
                      {log.actorUsername}
                    </td>
                    <td className="py-2 px-3 text-[11px] font-bold text-slate-700">{log.actorRole}</td>
                    <td className="py-2 px-3 font-mono text-[11px] font-bold text-red-700">{log.action}</td>
                    <td className="py-2 px-3 text-[11px] text-slate-700">
                      {log.targetType}: <span className="font-mono">{log.targetId}</span>
                    </td>
                    <td className="py-2 px-3 font-mono text-[10px] text-slate-600 max-w-xs truncate">
                      {JSON.stringify(log.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
