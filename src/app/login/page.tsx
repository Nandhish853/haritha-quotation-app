'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { HARITHA_STORES } from '@/lib/types';
import {
  Lock,
  User,
  Building2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  LogIn,
  KeyRound,
  Mail,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';

type AuthViewMode = 'LOGIN' | 'RECOVERY_REQUEST' | 'RECOVERY_CONFIRM';

function LoginFormInner() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/';
  const initialToken = searchParams.get('recoveryToken') || '';

  const [viewMode, setViewMode] = useState<AuthViewMode>(initialToken ? 'RECOVERY_CONFIRM' : 'LOGIN');

  // Sign-in state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Admin Forgot Password state
  const [recoveryConfigured, setRecoveryConfigured] = useState<boolean | null>(null);
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState(false);
  const [keyVerificationConfigured, setKeyVerificationConfigured] = useState(false);
  const [recoveryIdentity, setRecoveryIdentity] = useState('');
  const [recoverySecret, setRecoverySecret] = useState('');
  const [recoveryToken, setRecoveryToken] = useState(initialToken);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  useEffect(() => {
    if (viewMode !== 'LOGIN' && recoveryConfigured === null) {
      fetch('/api/auth/admin-recovery/status', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          setRecoveryConfigured(!!d.configured);
          setEmailDeliveryConfigured(!!d.emailDeliveryConfigured);
          setKeyVerificationConfigured(!!d.keyVerificationConfigured);
        })
        .catch(() => {
          setRecoveryConfigured(false);
        });
    }
  }, [viewMode, recoveryConfigured]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setSuccessMsg(null);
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

  const handleRecoveryRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setRecoveryBusy(true);

    try {
      const res = await fetch('/api/auth/admin-recovery/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recoveryIdentity: recoveryIdentity.trim(),
          recoverySecret,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.recoveryToken) {
          setRecoveryToken(data.recoveryToken);
        }
        setRecoverySecret('');
        setSuccessMsg(data.message || 'Recovery verified. Set your new administrator password below.');
        setViewMode('RECOVERY_CONFIRM');
      } else {
        setErrorMsg(data.error || 'Recovery verification failed.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to verify recovery details.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleRecoveryConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newAdminPassword !== confirmAdminPassword) {
      setErrorMsg('New password and confirmation password do not match.');
      return;
    }

    setRecoveryBusy(true);
    try {
      const res = await fetch('/api/auth/admin-recovery/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: recoveryToken.trim(),
          newPassword: newAdminPassword,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRecoveryToken('');
        setNewAdminPassword('');
        setConfirmAdminPassword('');
        setPassword('');
        setUsername('admin');
        setViewMode('LOGIN');
        setSuccessMsg(
          data.message || 'Administrator password reset successfully. Sign in with your new password.'
        );
      } else {
        setErrorMsg(data.error || 'Failed to complete password recovery.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to reset administrator password.');
    } finally {
      setRecoveryBusy(false);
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

      {/* Main Auth / Admin Recovery Card */}
      <main className="flex-grow flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-slate-900 px-6 py-5 text-white border-b-4 border-red-600">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 rounded-lg bg-red-600/20 border border-red-500/40 text-red-400">
                {viewMode === 'LOGIN' ? (
                  <Building2 className="w-5 h-5" />
                ) : (
                  <KeyRound className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-wide">
                  {viewMode === 'LOGIN' ? 'STORE LOGIN' : 'ADMIN ACCOUNT RECOVERY'}
                </h2>
                <p className="text-xs text-slate-300">
                  {viewMode === 'LOGIN'
                    ? 'Sign in with your assigned store or administrator credentials'
                    : 'Verify your configured administrator recovery credentials'}
                </p>
              </div>
            </div>
          </div>

          {viewMode === 'LOGIN' && (
            <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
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

              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span className="font-medium">{successMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="store-username">
                  Store / Admin Username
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
                    placeholder="e.g. whitefield, battarahalli, hoskote, admin..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 font-medium text-slate-900"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="store-password">
                    Password
                  </label>
                  <button
                    type="button"
                    data-testid="admin-forgot-password-link"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setViewMode('RECOVERY_REQUEST');
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:text-red-700 hover:underline"
                  >
                    Admin Forgot Password?
                  </button>
                </div>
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
                    placeholder="Enter your store or admin password"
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
                Each store’s quotations, customers, and sales persons are strictly isolated. Store users must contact an administrator to reset store passwords.
              </p>

              <div className="pt-2 border-t border-slate-100 text-center">
                <a
                  href="/super-admin/login"
                  className="text-[11px] font-semibold text-slate-600 hover:text-red-600 transition-colors"
                >
                  Enterprise Super Admin Portal &rarr;
                </a>
              </div>
            </form>
          )}

          {viewMode === 'RECOVERY_REQUEST' && (
            <form onSubmit={handleRecoveryRequest} className="p-6 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setViewMode('LOGIN');
                }}
                className="inline-flex items-center space-x-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>

              {recoveryConfigured === false && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>Admin Recovery Not Configured</span>
                  </div>
                  <p>
                    Set <code className="font-mono">HARITHA_ADMIN_RECOVERY_EMAIL</code> and{' '}
                    <code className="font-mono">HARITHA_ADMIN_RECOVERY_KEY</code> (or configure Recovery Email &amp; Key in Admin Settings) to enable self-recovery.
                  </p>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <span className="font-medium">{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="recovery-email">
                  Configured Admin Recovery Email
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="recovery-email"
                    type="email"
                    value={recoveryIdentity}
                    onChange={(e) => setRecoveryIdentity(e.target.value)}
                    placeholder="admin@harithaenterprises.in"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 text-slate-900"
                    required
                  />
                </div>
              </div>

              {(keyVerificationConfigured || !emailDeliveryConfigured) && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="recovery-key">
                    Configured Admin Recovery Key
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      id="recovery-key"
                      type="password"
                      value={recoverySecret}
                      onChange={(e) => setRecoverySecret(e.target.value)}
                      placeholder="Enter your configured recovery key"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 text-slate-900"
                      required={!emailDeliveryConfigured}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={recoveryBusy || recoveryConfigured === false}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-md shadow-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                {recoveryBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Verify &amp; Continue Recovery</span>
                )}
              </button>

              {emailDeliveryConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setViewMode('RECOVERY_CONFIRM');
                  }}
                  className="w-full text-center text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                >
                  Already have a recovery token? Enter it here
                </button>
              )}
            </form>
          )}

          {viewMode === 'RECOVERY_CONFIRM' && (
            <form onSubmit={handleRecoveryConfirm} className="p-6 space-y-4">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setViewMode('LOGIN');
                }}
                className="inline-flex items-center space-x-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Sign In</span>
              </button>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <span className="font-medium">{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <span className="font-medium">{successMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="recovery-token">
                  Single-Use Recovery Token
                </label>
                <input
                  id="recovery-token"
                  type="text"
                  value={recoveryToken}
                  onChange={(e) => setRecoveryToken(e.target.value)}
                  placeholder="Paste recovery token"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="recovery-new-password">
                  New Administrator Password
                </label>
                <input
                  id="recovery-new-password"
                  type="password"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="recovery-confirm-password">
                  Confirm New Password
                </label>
                <input
                  id="recovery-confirm-password"
                  type="password"
                  value={confirmAdminPassword}
                  onChange={(e) => setConfirmAdminPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 text-slate-900"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={recoveryBusy}
                className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-md shadow-sm transition-colors flex items-center justify-center space-x-2 disabled:opacity-60"
              >
                {recoveryBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <span>Reset Administrator Password</span>
                )}
              </button>
            </form>
          )}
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
