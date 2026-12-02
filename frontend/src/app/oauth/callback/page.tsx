"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import apiClient from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';

function OAuthCallbackHandler() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { refreshUser } = useAuth();
  const code = searchParams.get('code');
  const [exchangeError, setExchangeError] = useState('');

  useEffect(() => {
    if (!code) {
      return;
    }

    let cancelled = false;
    apiClient
      .post<{ accessToken: string; refreshToken?: string; user: unknown }>(
        '/auth/oauth/exchange',
        { code },
      )
      .then(async (res) => {
        if (cancelled) return;
        const { accessToken, refreshToken, user } = res.data;
        localStorage.setItem('token', accessToken);
        if (refreshToken) {
          localStorage.setItem('refreshToken', refreshToken);
        }
        if (user) {
          localStorage.setItem('user', JSON.stringify(user));
        }
        await refreshUser();
        router.replace('/dashboard');
      })
      .catch(() => {
        if (!cancelled) {
          setExchangeError('OAuth sign-in failed or expired. Please try again.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, router, refreshUser]);

  const error = !code
    ? 'Missing authorization code from OAuth provider.'
    : exchangeError;

  if (error) {
    return (
      <div className="text-center space-y-4">
        <AlertCircle size={40} className="text-rose-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">{error}</h1>
        <Link
          href="/login"
          className="inline-block px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm font-bold text-white"
        >
          Back to Login
        </Link>
      </div>
    );
  }

  return (
    <div className="text-center space-y-4">
      <Loader2 size={40} className="animate-spin text-indigo-400 mx-auto" />
      <p className="text-neutral-300 text-sm font-medium">
        Completing your sign-in...
      </p>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-6 text-white">
      <Suspense fallback={<Loader2 className="animate-spin text-indigo-400" size={40} />}>
        <OAuthCallbackHandler />
      </Suspense>
    </div>
  );
}
