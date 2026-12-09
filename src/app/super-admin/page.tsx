'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Navigation from '@/components/Navigation';
import { useCurrentUser } from '@/components/useCurrentUser';
import { DealershipSettings, StoreAccountPublic } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import AdminsPanel from '@/components/super-admin/AdminsPanel';
import StoresPanel, { StoreWithStats } from '@/components/super-admin/StoresPanel';
import QuotationsPanel from '@/components/super-admin/QuotationsPanel';
import SalesPersonsPanel from '@/components/super-admin/SalesPersonsPanel';
import CredentialsPanel from '@/components/super-admin/CredentialsPanel';
import {
  GlobalSettingsPanel,
  SystemMonitoringPanel,
} from '@/components/super-admin/MonitoringAndSettingsPanels';
import {
  LayoutDashboard,
  ShieldCheck,
  Building2,
  FileText,
  Users,
  KeyRound,
  Settings,
  Activity,
  LogOut,
  Crown,
  Loader2,
  ShieldAlert,
} from 'lucide-react';

type SuperAdminTab =
  | 'overview'
  | 'admins'
  | 'stores'
  | 'quotations'
  | 'sales-persons'
  | 'credentials'
  | 'settings'
  | 'monitoring';

export default function SuperAdminDashboardPage() {
  const { user, authLoading } = useCurrentUser();
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const [admins, setAdmins] = useState<StoreAccountPublic[]>([]);
  const [stores, setStores] = useState<StoreWithStats[]>([]);
  const [manageableAccounts, setManageableAccounts] = useState<StoreAccountPublic[]>([]);
  const [settings, setSettings] = useState<DealershipSettings | null>(null);

  const loadSuperAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, admRes, stRes, credRes, setRes] = await Promise.all([
        fetch('/api/super-admin/overview', { cache: 'no-store' }),
        fetch('/api/super-admin/admins', { cache: 'no-store' }),
        fetch('/api/super-admin/stores', { cache: 'no-store' }),
        fetch('/api/super-admin/credentials', { cache: 'no-store' }),
        fetch('/api/settings', { cache: 'no-store' }),
      ]);
      const [ovData, admData, stData, credData, setData] = await Promise.all([
        ovRes.json(),
        admRes.json(),
        stRes.json(),
        credRes.json(),
        setRes.json(),
      ]);
      if (ovData.overview) setOverview(ovData.overview);
      if (Array.isArray(admData.admins)) setAdmins(admData.admins);
      if (Array.isArray(stData.stores)) setStores(stData.stores);
      if (Array.isArray(credData.accounts)) setManageableAccounts(credData.accounts);
      if (setData.settings) setSettings(setData.settings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'SUPER_ADMIN') {
      setLoading(false);
      return;
    }
    loadSuperAdminData();
  }, [authLoading, user, loadSuperAdminData]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/super-admin/login';
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col">
        <Navigation user={user} />
        <div className="flex-grow flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-red-600" />
        </div>
      </div>
    );
  }

  if (!user || user.role !== 'SUPER_ADMIN') {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
        <Navigation user={user} />
        <main className="flex-grow max-w-2xl w-full mx-auto px-4 py-12">
          <div className="bg-white rounded-xl border border-red-200 shadow-sm p-8 text-center space-y-3">
            <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">Super Admin Authority Required</h1>
            <p className="text-xs text-slate-600">
              Only an authenticated SUPER_ADMIN account may access this governance console.
            </p>
            <a
              href="/super-admin/login"
              className="inline-block px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-md"
            >
              Open Super Admin Login
            </a>
          </div>
        </main>
      </div>
    );
  }

  const sidebarItems: Array<{ id: SuperAdminTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'admins', label: 'Admin Management', icon: ShieldCheck },
    { id: 'stores', label: 'Store Management', icon: Building2 },
    { id: 'quotations', label: 'Quotation Management', icon: FileText },
    { id: 'sales-persons', label: 'Sales Person Management', icon: Users },
    { id: 'credentials', label: 'Credential Management', icon: KeyRound },
    { id: 'settings', label: 'Global Settings', icon: Settings },
    { id: 'monitoring', label: 'System Monitoring', icon: Activity },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation user={user} />

      <div className="bg-slate-950 text-white border-b-2 border-red-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <Crown className="w-5 h-5 text-amber-400" />
            <div>
              <h1 className="text-sm sm:text-base font-extrabold tracking-wide uppercase">
                SUPER ADMIN CONTROL CONSOLE
              </h1>
              <p className="text-[11px] text-slate-400">
                Highest-level governance &bull; Signed in as <span className="text-amber-300 font-mono">@{user.username}</span>
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold">
            ROLE: SUPER_ADMIN (LEVEL 1)
          </span>
        </div>
      </div>

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 9-Item Super Admin Navigation */}
          <aside className="lg:col-span-3">
            <div className="bg-slate-900 text-white rounded-xl shadow-md border border-slate-800 overflow-hidden sticky top-4">
              <div className="px-4 py-3 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Super Admin Modules
              </div>
              <nav className="p-2 space-y-1">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors text-left ${
                        active
                          ? 'bg-red-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 flex-shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <div className="pt-2 mt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-300 hover:bg-red-600 hover:text-white transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4 flex-shrink-0" />
                    <span>Logout</span>
                  </button>
                </div>
              </nav>
            </div>
          </aside>

          {/* Active Module Panel */}
          <div className="lg:col-span-9">
            {activeTab === 'overview' && overview && (
              <div className="space-y-6">
                <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Total Stores</div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">{overview.totalStores}</div>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                      {overview.activeStores} Active
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Active ADMINs</div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">{overview.activeAdmins}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">of {overview.totalAdmins} registered</div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Active STORE Accounts</div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">{overview.activeStoreAccounts}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">of {overview.totalStoreAccounts} accounts</div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                    <div className="text-[11px] font-semibold text-slate-500">Total Quotations</div>
                    <div className="text-2xl font-extrabold text-slate-900 mt-1">{overview.totalQuotations}</div>
                    <div className="text-[11px] text-red-700 font-bold mt-0.5">
                      {formatINR(overview.totalQuotationValue || 0)}
                    </div>
                  </div>
                </section>

                <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-3 bg-slate-900 text-white text-xs font-bold uppercase tracking-wider">
                    Store-Wise Quotation Performance
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                          <th className="py-2.5 px-4">Store</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Sales Persons</th>
                          <th className="py-2.5 px-4 text-right">Quotations</th>
                          <th className="py-2.5 px-4 text-right">Total Quoted Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {(overview.storeStats || []).map((st: any) => (
                          <tr key={st.storeId} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-bold text-slate-900">{st.storeName}</td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  st.isActive
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                                }`}
                              >
                                {st.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right font-semibold">{st.salesPersonCount}</td>
                            <td className="py-2.5 px-4 text-right font-semibold">{st.quotationCount}</td>
                            <td className="py-2.5 px-4 text-right font-extrabold text-slate-900">
                              {formatINR(st.totalValue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider">Recent System Activity</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('monitoring')}
                      className="text-[11px] font-semibold text-amber-300 hover:underline"
                    >
                      View Full Audit Log &rarr;
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(overview.recentActivity || []).slice(0, 8).map((ev: any) => (
                      <div key={ev.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono font-bold text-red-700 mr-2">{ev.action}</span>
                          <span className="text-slate-700">
                            by <strong>@{ev.actorUsername}</strong> ({ev.actorRole}) on {ev.targetType}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'admins' && (
              <AdminsPanel admins={admins} stores={stores} onRefresh={loadSuperAdminData} />
            )}

            {activeTab === 'stores' && (
              <StoresPanel stores={stores} admins={admins} onRefresh={loadSuperAdminData} />
            )}

            {activeTab === 'quotations' && (
              <QuotationsPanel stores={stores} settings={settings} />
            )}

            {activeTab === 'sales-persons' && <SalesPersonsPanel stores={stores} />}

            {activeTab === 'credentials' && (
              <CredentialsPanel accounts={manageableAccounts} onRefresh={loadSuperAdminData} />
            )}

            {activeTab === 'settings' && (
              <GlobalSettingsPanel
                settings={settings}
                onSaved={(updated) => setSettings(updated)}
              />
            )}

            {activeTab === 'monitoring' && <SystemMonitoringPanel overview={overview} />}
          </div>
        </div>
      </main>
    </div>
  );
}
