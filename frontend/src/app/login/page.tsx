"use client";

import React, { useEffect, useState } from 'react';
import { Mail, Lock, ArrowRight, Loader2, Shield } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AxiosError } from 'axios';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import apiClient from '@/lib/api-client';

const TEST_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@mvems.com', pass: 'Admin@123' },
  { label: 'Organizer', email: 'organizer@mvems.com', pass: 'Organizer@123' },
  { label: 'Vendor', email: 'vendor@mvems.com', pass: 'Vendor@123' },
  { label: 'Staff', email: 'staff@mvems.com', pass: 'Staff@123' },
  { label: 'Attendee', email: 'attendee@mvems.com', pass: 'Attendee@123' },
];

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [oauthProviders, setOauthProviders] = useState<{
    google: boolean;
    github: boolean;
  }>({ google: false, github: false });
  const router = useRouter();
  const { login } = useAuth();

  useEffect(() => {
    let active = true;
    apiClient
      .get<{ google: boolean; github: boolean }>('/auth/providers')
      .then((res) => {
        if (active && res.data) {
          setOauthProviders(res.data);
        }
      })
      .catch(() => {
        // OAuth provider check optional
      });
    return () => {
      active = false;
    };
  }, []);

  const handleOAuthLogin = (provider: 'google' | 'github') => {
    if (!oauthProviders[provider]) {
      toast.error(
        `${provider === 'google' ? 'Google' : 'GitHub'} OAuth is not configured on the server yet.`,
      );
      return;
    }
    const baseUrl = (apiClient.defaults.baseURL || '').replace(/\/+$/, '');
    window.location.href = `${baseUrl}/auth/oauth/${provider}`;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await login(email, password);
      router.push('/dashboard');
      router.refresh();
    } catch (err: unknown) {
      const axiosError = err as AxiosError<{ message: string | string[] }>;
      const msg = axiosError.response?.data?.message;
      setError(
        Array.isArray(msg)
          ? msg.join(', ')
          : msg || 'Login failed. Please check your credentials.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-indigo-600/20 blur-[100px] rounded-full pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] bg-cyan-600/10 blur-[100px] rounded-full pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-10">
          <Link
            href="/"
            className="inline-block text-3xl font-bold tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400 mb-2"
          >
            MVEMS
          </Link>
          <h1 className="text-2xl font-semibold text-white tracking-tight">
            Welcome back
          </h1>
          <p className="text-sm text-neutral-400 mt-2">
            Sign in with your verified account credentials
          </p>
        </div>

        <div className="bg-neutral-900/50 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
          <form className="space-y-6" onSubmit={handleLogin}>
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-3.5 rounded-xl">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-300 ml-1">
                  Email Address
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-500 group-focus-within:text-indigo-400 transition-colors">
                    <Mail size={18} />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="name@example.com"
                    className="w-full bg-neutral-950/50 border border-white/10 rounded-xl py-3.5 pl-11 pr-4 text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between ml-1">
                  <label className="text-sm font-medium text-neutral-300">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-500 group-focus-within:text-indigo-400 transition-colors">
                    <Lock size={18} />
                  </div>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="w-full bg-neutral-950/50 border border-white/10 rounded-xl py-3.5 pl-11 pr-4 text-white placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl py-3.5 font-medium transition-all transform hover:-translate-y-0.5 shadow-[0_0_20px_rgba(79,70,229,0.3)] flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="animate-spin" size={18} /> : 'Sign In'}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          {/* OAuth Providers */}
          <div className="mt-7 flex items-center gap-4">
            <div className="flex-1 h-px bg-white/5" />
            <span className="text-[10px] text-neutral-500 font-bold tracking-widest uppercase">
              Or continue with
            </span>
            <div className="flex-1 h-px bg-white/5" />
          </div>

          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => handleOAuthLogin('google')}
              className={`flex-1 border py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                oauthProviders.google
                  ? 'bg-white/5 hover:bg-white/10 border-white/15 text-white'
                  : 'bg-white/[0.02] border-white/5 text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Google
              {!oauthProviders.google && (
                <span className="text-[10px] text-neutral-600">(Setup)</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleOAuthLogin('github')}
              className={`flex-1 border py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                oauthProviders.github
                  ? 'bg-white/5 hover:bg-white/10 border-white/15 text-white'
                  : 'bg-white/[0.02] border-white/5 text-neutral-500 hover:text-neutral-300'
              }`}
            >
              GitHub
              {!oauthProviders.github && (
                <span className="text-[10px] text-neutral-600">(Setup)</span>
              )}
            </button>
          </div>

          {/* Quick-fill for seeded database roles (still authenticates via real backend API) */}
          <div className="mt-7 pt-6 border-t border-white/5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-neutral-500 mb-3">
              <Shield size={12} className="text-indigo-400" />
              Quick Fill Seeded Roles (Real DB Auth)
            </div>
            <div className="flex flex-wrap gap-2">
              {TEST_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    setError('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-500/40 text-xs font-semibold text-neutral-300 hover:text-white transition-all"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="text-center text-sm text-neutral-500 mt-8">
          Don&apos;t have an account?{' '}
          <Link
            href="/register"
            className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
          >
            Sign up for free
          </Link>
        </div>
      </div>
    </div>
  );
}
