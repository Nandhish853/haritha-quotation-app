'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Crown,
  Lock,
  User,
  Loader2,
  AlertCircle,
  LogIn,
  KeyRound,
  Mail,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';

type AuthViewMode = 'LOGIN' | 'RECOVERY_REQUEST' | 'RECOVERY_CONFIRM';

function SuperAdminLoginInner() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/super-admin';
  const initialToken = searchParams.get('recoveryToken') || '';

  const [viewMode, setViewMode] = useState<AuthViewMode>(initialToken ? 'RECOVERY_CONFIRM' : 'LOGIN');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Super Admin Forgot Password state
  const [recoveryConfigured, setRecoveryConfigured] = useState<boolean | null>(null);
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState(false);
  const [keyVerificationConfigured, setKeyVerificationConfigured] = useState(false);
  const [recoveryIdentity, setRecoveryIdentity] = useState('');
  const [recoverySecret, setRecoverySecret] = useState('');
  const [recoveryToken, setRecoveryToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  useEffect(() => {
    if (viewMode !== 'LOGIN' && recoveryConfigured === null) {
      fetch('/api/auth/admin-recovery/status?portal=SUPER_ADMIN', { cache: 'no-store' })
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
      const res = await fetch('/api/auth/super-admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const safeNext =
          nextPath.startsWith('/super-admin') || (nextPath.startsWith('/') && !nextPath.startsWith('//'))
            ? nextPath
            : '/super-admin';
        window.location.href = safeNext;
      } else {
        setErrorMsg(data.error || 'Invalid Super Admin credentials.');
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
          portal: 'SUPER_ADMIN',
          recoveryIdentity: recoveryIdentity.trim(),
          recoverySecret,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.mode === 'RECOVERY_KEY' && data.recoveryToken) {
          setRecoveryToken(data.recoveryToken);
          setRecoverySecret('');
          setSuccessMsg(data.message || 'Ownership verified. Enter your new Super Admin password below.');
          setViewMode('RECOVERY_CONFIRM');
        } else {
          setSuccessMsg(
            data.message ||
              'If your email matches the configured Super Admin recovery email, a single-use link has been sent.'
          );
        }
      } else {
        setErrorMsg(data.error || 'Recovery verification failed.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to process recovery request.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleRecoveryConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }

    setRecoveryBusy(true);
    try {
      const res = await fetch('/api/auth/admin-recovery/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          portal: 'SUPER_ADMIN',
          token: recoveryToken.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRecoveryToken('');
        setNewPassword('');
        setConfirmPassword('');
        setSuccessMsg(data.message || 'Super Admin password updated. Please sign in.');
        setViewMode('LOGIN');
      } else {
        setErrorMsg(data.error || 'Password recovery failed.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to complete password recovery.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-11 w-16 rounded-md bg-black border border-slate-700/80 flex items-center justify-center overflow-hidden shadow">
              <img
                src="/haritha-logo.png"
                alt="Haritha Enterprises Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-wide text-white leading-tight flex items-center gap-2">
                <span>HARITHA ENTERPRISES</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[10px] font-extrabold uppercase tracking-wider">
                  <Crown className="w-3 h-3" />
                  Super Admin
                </span>
              </h1>
              <p className="text-xs text-slate-300 font-medium">
                <span className="font-extrabold tracking-wide" style={{ color: '#E20015' }}>
                  BOSCH
                </span>{' '}
                |{' '}
                <span className="font-extrabold tracking-wider" style={{ color: '#009999' }}>
                  SIEMENS
                </span>{' '}
                Enterprise Governance &amp; Control Center
              </p>
            </div>
          </div>

          <Link
            href="/login"
            className="text-xs font-semibold text-slate-300 hover:text-white border border-slate-700 px-3 py-1.5 rounded-md transition-colors"
          >
            Store / Admin Login &rarr;
          </Link>
        </div>
      </header>

      <main className="flex-grow flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-slate-900 px-6 py-4 border-b-2 border-red-600 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Crown className="w-5 h-5 text-amber-400" />
              <h2 className="text-white font-bold text-base">
                {viewMode === 'LOGIN'
                  ? 'Super Admin Authentication'
                  : 'Super Admin Password Recovery'}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-400/30">
              <ShieldCheck className="w-3 h-3" />
              Level 1 Authority
            </span>
          </div>

          {viewMode === 'LOGIN' && (
            <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs text-slate-600">
                Dedicated portal for <strong className="text-slate-900">SUPER_ADMIN</strong> authority. Store and standard Admin accounts cannot authenticate here.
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
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="superadmin-username">
                  Super Admin Username
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="superadmin-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter Super Admin username"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-800 font-medium text-slate-900"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="superadmin-password">
                    Password
                  </label>
                  <button
                    type="button"
                    data-testid="superadmin-forgot-password-link"
                    onClick={() => {
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setViewMode('RECOVERY_REQUEST');
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:text-red-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    id="superadmin-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter Super Admin password"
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
                    <span>Verifying Super Admin...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In to Super Admin Console</span>
                  </>
                )}
              </button>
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
                <span>Back to Super Admin Login</span>
              </button>

              <p className="text-xs text-slate-600">
                Verify Super Admin recovery identity and personal recovery key. This flow cannot modify Store or standard Admin accounts.
              </p>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <span className="font-medium">{errorMsg}</span>
                </div>
              )}

              {recoveryConfigured === false && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
                  Super Admin recovery is not configured yet. Set{' '}
                  <code className="font-mono">HARITHA_SUPER_ADMIN_RECOVERY_EMAIL</code> and{' '}
                  <code className="font-mono">HARITHA_SUPER_ADMIN_RECOVERY_KEY</code> in server environment variables, or configure your Recovery Email &amp; Key in Settings once signed in.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="sa-recovery-email">
                  Configured Recovery Email
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="sa-recovery-email"
                    type="email"
                    value={recoveryIdentity}
                    onChange={(e) => setRecoveryIdentity(e.target.value)}
                    placeholder="superadmin@harithaenterprises.in"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                    required
                  />
                </div>
              </div>

              {(keyVerificationConfigured || !emailDeliveryConfigured) && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="sa-recovery-key">
                    Super Admin Recovery Key
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <input
                      id="sa-recovery-key"
                      type="password"
                      value={recoverySecret}
                      onChange={(e) => setRecoverySecret(e.target.value)}
                      placeholder="Enter Super Admin recovery key"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                      required={!emailDeliveryConfigured}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={recoveryBusy || recoveryConfigured === false}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-md transition-colors disabled:opacity-60"
              >
                {recoveryBusy ? 'Verifying...' : 'Verify & Issue Recovery Token'}
              </button>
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
                <span>Back to Login</span>
              </button>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">
                  {successMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Single-Use Recovery Token</label>
                <input
                  type="text"
                  value={recoveryToken}
                  onChange={(e) => setRecoveryToken(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-md text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Super Admin Password</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={recoveryBusy}
                className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-md transition-colors disabled:opacity-60"
              >
                {recoveryBusy ? 'Updating Password...' : 'Reset Super Admin Password'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default function SuperAdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-100 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-red-600" />
        </div>
      }
    >
      <SuperAdminLoginInner />
    </Suspense>
  );
}
