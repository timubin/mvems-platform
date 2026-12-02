"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Store,
  Clock,
  CheckCircle2,
  Loader2,
  ExternalLink,
  FileText,
} from 'lucide-react';
import Link from 'next/link';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';

interface VendorAppRecord {
  id: string;
  businessName: string;
  category: string;
  boothRequirements?: string | null;
  status: string;
  createdAt: string;
  event: {
    id: string;
    title: string;
    slug: string;
    startDatetime: string;
    venueName?: string | null;
  };
}

interface AssignedBoothRecord {
  id: string;
  name: string;
  rentalFee: number;
  event: {
    id: string;
    title: string;
    startDatetime: string;
    venueName?: string | null;
  };
}

interface VendorMyAppsResponse {
  stats: {
    totalApplications: number;
    approvedCount: number;
    activeBooths: number;
    pendingCount: number;
  };
  applications: VendorAppRecord[];
  assignedBooths: AssignedBoothRecord[];
}

export default function VendorDashboardPage() {
  const [data, setData] = useState<VendorMyAppsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMyApps = useCallback(async () => {
    try {
      const res = await apiClient.get<VendorMyAppsResponse>(
        '/vendor/my-applications',
      );
      setData(res.data);
    } catch {
      toast.error('Failed to load vendor applications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMyApps();
  }, [loadMyApps]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-cyan-500" size={44} />
      </div>
    );
  }

  const stats = [
    {
      name: 'Active Booths',
      value: data?.stats.activeBooths ?? 0,
      icon: Store,
      color: 'text-cyan-400',
    },
    {
      name: 'Total Applications',
      value: data?.stats.totalApplications ?? 0,
      icon: FileText,
      color: 'text-indigo-400',
    },
    {
      name: 'Approved / Assigned',
      value: data?.stats.approvedCount ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-400',
    },
    {
      name: 'Pending Review',
      value: data?.stats.pendingCount ?? 0,
      icon: Clock,
      color: 'text-amber-400',
    },
  ];

  return (
    <div className="space-y-10 pb-20">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            Vendor Dashboard
          </h1>
          <p className="text-neutral-500 mt-1">
            Track your booth applications and assigned exhibition spaces in real time.
          </p>
        </div>
        <Link
          href="/vendor"
          className="px-6 py-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold text-sm inline-flex items-center gap-2 transition-all"
        >
          Browse Open Calls <ExternalLink size={16} />
        </Link>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => (
          <div
            key={stat.name}
            className="p-6 rounded-3xl bg-neutral-900/50 border border-white/5"
          >
            <div
              className={`w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center ${stat.color} mb-4`}
            >
              <stat.icon size={24} />
            </div>
            <p className="text-sm font-medium text-neutral-500">{stat.name}</p>
            <h3 className="text-2xl font-bold text-white mt-1">{stat.value}</h3>
          </div>
        ))}
      </div>

      {/* Assigned Booths */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-white">Assigned Booths</h2>
        {!data?.assignedBooths.length ? (
          <div className="p-8 rounded-3xl bg-neutral-900/40 border border-white/5 text-neutral-500 text-sm">
            No booths assigned yet. Submit an application from the Vendor Hub.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.assignedBooths.map((b) => (
              <div
                key={b.id}
                className="p-6 rounded-3xl bg-neutral-900/60 border border-cyan-500/20 flex items-center justify-between"
              >
                <div>
                  <h4 className="font-bold text-white">{b.name}</h4>
                  <p className="text-xs text-neutral-400 mt-1">
                    {b.event.title} • {b.event.venueName || 'Online'}
                  </p>
                </div>
                <span className="font-black text-cyan-400">
                  ${b.rentalFee.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Applications */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-white">My Applications</h2>
        {!data?.applications.length ? (
          <div className="p-8 rounded-3xl bg-neutral-900/40 border border-white/5 text-neutral-500 text-sm">
            You haven&apos;t submitted any vendor applications yet.
          </div>
        ) : (
          <div className="space-y-3">
            {data.applications.map((app) => (
              <div
                key={app.id}
                className="p-6 rounded-3xl bg-white/5 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <h4 className="font-bold text-white">{app.event.title}</h4>
                  <p className="text-xs text-neutral-400 mt-1">
                    {app.businessName} • {app.category}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest w-fit ${
                    app.status === 'APPROVED' || app.status === 'BOOTH_ASSIGNED'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : app.status === 'REJECTED'
                        ? 'bg-red-500/15 text-red-400'
                        : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {app.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
