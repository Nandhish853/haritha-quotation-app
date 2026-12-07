'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, Settings, Database, PlusCircle, FolderOpen } from 'lucide-react';

export default function Navigation() {
  const pathname = usePathname();

  const navItems = [
    { href: '/', label: 'New Quotation', icon: PlusCircle },
    { href: '/history', label: 'Quotation History', icon: History },
    { href: '/sales-history', label: 'Sales Person History', icon: FolderOpen },
    { href: '/cache', label: 'Product Cache', icon: Database },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <header className="bg-slate-900 text-white shadow-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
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

          {/* Simple Navigation Links */}
          <nav className="flex items-center space-x-1 sm:space-x-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center space-x-1.5 px-3 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors ${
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
        </div>
      </div>
    </header>
  );
}
