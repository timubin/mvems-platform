"use client";

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Server, Database, Globe, ArrowLeft, Activity, AlertTriangle, Loader2 } from 'lucide-react';
import Link from 'next/link';
import apiClient from '@/lib/api-client';

interface HealthResponse {
  status: string;
  database: string;
  redis: string;
  timestamp: string;
}

export default function StatusPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await apiClient.get<HealthResponse>('/health');
        setHealth(res.data);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    checkHealth();
  }, []);

  const isHealthy = !error && health?.status === 'ok';

  const services = [
    {
      name: 'Core API',
      status: error ? 'Unreachable' : health?.status === 'ok' ? 'Operational' : 'Degraded',
      icon: Server,
      color: error ? 'text-rose-400' : health?.status === 'ok' ? 'text-emerald-400' : 'text-amber-400',
    },
    {
      name: 'Real-Time Seat Locking (Redis)',
      status: health?.redis === 'connected' ? 'Operational' : error ? 'Unknown' : health?.redis || 'Unknown',
      icon: Activity,
      color: health?.redis === 'connected' ? 'text-emerald-400' : 'text-amber-400',
    },
    {
      name: 'PostgreSQL Database',
      status: health?.database === 'connected' ? 'Operational' : 'Disconnected',
      icon: Database,
      color: health?.database === 'connected' ? 'text-emerald-400' : 'text-rose-400',
    },
    {
      name: 'Frontend Web App',
      status: 'Operational',
      icon: Globe,
      color: 'text-emerald-400',
    },
  ];

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center">
      <Link href="/" className="inline-flex items-center gap-2 text-indigo-400 mb-12 font-bold text-sm hover:-translate-x-1 transition-transform">
        <ArrowLeft size={16} /> Back to Home
      </Link>

      <div className="max-w-xl w-full">
        <div
          className={`inline-flex items-center justify-center w-20 h-20 rounded-full border mb-8 ${
            loading
              ? 'bg-neutral-900 border-white/10 text-neutral-400'
              : isHealthy
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
          }`}
        >
          {loading ? <Loader2 className="animate-spin" size={36} /> : isHealthy ? <ShieldCheck size={40} /> : <AlertTriangle size={40} />}
        </div>

        <h1 className="text-4xl font-black mb-4">
          {loading ? 'Checking Systems...' : isHealthy ? 'All Systems Operational' : 'Service Degradation Detected'}
        </h1>
        <p className="text-neutral-500 font-medium mb-12">
          {health?.timestamp
            ? `Checked at ${new Date(health.timestamp).toLocaleString()}`
            : `Checked at ${new Date().toLocaleString()}`}
        </p>

        <div className="space-y-4 text-left">
          {services.map((s) => (
            <div key={s.name} className="bg-neutral-900/50 border border-white/5 rounded-2xl p-6 flex items-center justify-between group hover:border-white/10 transition-all">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-white/5 rounded-xl text-neutral-400 group-hover:text-white transition-colors">
                  <s.icon size={18} />
                </div>
                <span className="font-bold text-neutral-300">{s.name}</span>
              </div>
              <span className={`text-xs font-black uppercase tracking-widest ${s.color}`}>{s.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
