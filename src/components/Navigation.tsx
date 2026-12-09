'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, Settings, Database, PlusCircle, FolderOpen, Building2, ShieldCheck, Crown, LogOut } from 'lucide-react';
import { AuthUser } from '@/lib/types';
import { useCurrentUser } from './useCurrentUser';

interface NavigationProps {
  user?: AuthUser | null;
}

export default function Navigation({ user: userProp }: NavigationProps) {
  const pathname = usePathname();
  const { user: fetchedUser } = useCurrentUser();
  const activeUser = userProp !== undefined ? userProp : fetchedUser;
  const [loggingOut, setLoggingOut] = useState(false);

  const isAdminOrSuper = activeUser?.role === 'ADMIN' || activeUser?.role === 'SUPER_ADMIN';

  const navItems = [
    ...(activeUser?.role === 'SUPER_ADMIN' ? [{ href: '/super-admin', label: 'Super Admin', icon: Crown }] : []),
    { href: '/', label: 'New Quotation', icon: PlusCircle },
    { href: '/history', label: 'Quotation History', icon: History },
    { href: '/sales-history', label: 'Sales Person History', icon: FolderOpen },
    { href: '/cache', label: 'Product Cache', icon: Database },
    ...(isAdminOrSuper ? [{ href: '/settings', label: 'Settings', icon: Settings }] : []),
  ];

  const handleLogout = async () => {
    const redirectPath = activeUser?.role === 'SUPER_ADMIN' ? '/super-admin/login' : '/login';
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = redirectPath;
    }
  };

  return (
    <header className="bg-slate-900 text-white shadow-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 sm:py-0 sm:min-h-[4rem]">
          {/* Brand Logo & Name */}
          <div className="flex items-center space-x-3">
            <Link href="/" className="flex items-center space-x-2.5">
              <div className="h-10 w-14 rounded-md bg-black border border-slate-700/80 flex items-center justify-center overflow-hidden shadow flex-shrink-0">
                <img
                  src="/haritha-logo.png"
                  alt="Haritha Enterprises Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h1 className="font-bold text-base sm:text-lg tracking-wide text-white leading-tight">
                  HARITHA ENTERPRISES
                </h1>
                <p className="text-xs text-slate-300 font-medium">
                  <span className="font-extrabold tracking-wide" style={{ color: '#E20015' }}>BOSCH</span>{' '}
                  |{' '}
                  <span className="font-extrabold tracking-wider" style={{ color: '#009999' }}>SIEMENS</span>{' '}
                  Smart Quotation Generator
                </p>
              </div>
            </Link>
          </div>

          {/* Navigation Links + Active Store / Logout */}
          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center space-x-1 sm:space-x-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-800 text-white shadow-sm border border-slate-700'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-red-400' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {activeUser && (
              <div className="flex items-center space-x-2 pl-2 border-l border-slate-700">
                <span
                  data-testid="active-store-badge"
                  className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                    activeUser.role === 'SUPER_ADMIN'
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                      : activeUser.role === 'ADMIN'
                        ? 'bg-red-600/20 text-red-200 border-red-500/40'
                        : 'bg-emerald-600/20 text-emerald-200 border-emerald-500/40'
                  }`}
                >
                  {activeUser.role === 'SUPER_ADMIN' ? (
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                  ) : activeUser.role === 'ADMIN' ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span>
                    {activeUser.role === 'SUPER_ADMIN'
                      ? 'Super Admin'
                      : activeUser.role === 'ADMIN'
                        ? 'Admin'
                        : activeUser.storeName}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700 transition-colors"
                  title="Log out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
