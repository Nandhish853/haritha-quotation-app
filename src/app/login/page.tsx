'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { HARITHA_STORES } from '@/lib/types';
import { Lock, User, Building2, ShieldCheck, Loader2, AlertCircle, LogIn } from 'lucide-react';

function LoginFormInner() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';
        window.location.href = safeNext;
      } else {
        setErrorMsg(data.error || 'Invalid credentials.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between text-slate-900">
      {/* Matching Brand Header */}
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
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
                <span className="font-extrabold tracking-wide" style={{ color: '#E20015' }}>
                  BOSCH
                </span>{' '}
                |{' '}
                <span className="font-extrabold tracking-wider" style={{ color: '#009999' }}>
                  SIEMENS
                </span>{' '}
                Store Quotation Portal
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold text-slate-300 hidden sm:flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-red-400" />
            <span>Store-Isolated Access</span>
          </div>
        </div>
      </header>

      {/* Main Login Card */}
      <main className="flex-grow flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-slate-900 px-6 py-5 text-white border-b-4 border-red-600">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-lg bg-red-600/20 border border-red-500/40 text-red-400">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-wide">STORE LOGIN</h2>
                <p className="text-xs text-slate-300">
                  Sign in with your assigned store or administrator credentials
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Quick Store Account Selector (fills username only — never passwords) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Select Store Account
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {HARITHA_STORES.map((s) => {
                  const selected = username.trim().toLowerCase() === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setUsername(s.id);
                        setErrorMsg(null);
                      }}
                      className={`px-2 py-1.5 rounded text-xs font-semibold border transition-colors ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setUsername('admin');
                    setErrorMsg(null);
                  }}
                  className={`px-2 py-1.5 rounded text-xs font-semibold border transition-colors ${
                    username.trim().toLowerCase() === 'admin'
                      ? 'bg-red-600 text-white border-red-600 shadow-sm'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  Admin
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <span className="font-medium">{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="store-username">
                Store Username
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="store-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. whitefield, battarahalli, hoskote..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 font-medium text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="store-password">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="store-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your store password"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 text-slate-900"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-md shadow-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Sign In to Store Portal</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-slate-500 text-center pt-1">
              Each store’s quotations, customers, and sales persons are strictly isolated. Contact your administrator to reset store credentials.
            </p>
          </form>
        </div>
      </main>

      <footer className="bg-white border-t border-slate-200 py-3.5 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-700">HARITHA ENTERPRISES — Store Quotation Portal</p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Whitefield • Battarahalli • Basavanagudi • Hoskote • Kolar
        </p>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-100 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-red-600" />
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
