"use client";

import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  Ticket,
  Users,
  Loader2,
  Calendar,
  Clock,
  ShieldCheck,
  Store,
  QrCode,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

interface PlatformMetrics {
  totalPlatformRevenue: number;
  totalGmv: number;
  totalEvents: number;
  totalUsers: number;
  pendingApprovals: number;
}

interface OrganizerEventSummary {
  id: string;
  title: string;
  status: string;
  startDatetime: string;
}

interface StaffAssignment {
  assignmentId: string;
  event: {
    id: string;
    title: string;
    status: string;
    startDatetime: string;
    venueName?: string;
  };
}

export default function DashboardOverview() {
  const { user } = useAuth();
  const [platformMetrics, setPlatformMetrics] = useState<PlatformMetrics | null>(
    null,
  );
  const [organizerEvents, setOrganizerEvents] = useState<
    OrganizerEventSummary[]
  >([]);
  const [staffEvents, setStaffEvents] = useState<StaffAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;

    const loadDashboard = async () => {
      setLoading(true);
      setError('');
      try {
        if (user.role === 'SUPER_ADMIN') {
          const res = await apiClient.get<PlatformMetrics>('/analytics/platform');
          setPlatformMetrics(res.data);
        } else if (user.role === 'ORGANIZER') {
          const res = await apiClient.get<OrganizerEventSummary[]>('/events/my');
          setOrganizerEvents(res.data);
        } else if (user.role === 'STAFF') {
          const res = await apiClient.get<StaffAssignment[]>(
            '/users/staff/my-events',
          );
          setStaffEvents(res.data);
        }
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
        setError('Could not load live dashboard data from the server.');
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, [user]);

  if (!user || loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-indigo-500" size={48} />
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6">
        <div>
          <h1 className="text-4xl font-black tracking-tight text-white">
            Welcome, {user.fullName}
          </h1>
          <p className="text-neutral-400 mt-2 font-medium">
            Signed in as{' '}
            <span className="text-indigo-400 font-bold">
              {user.role.replace('_', ' ')}
            </span>{' '}
            — live data synced from PostgreSQL.
          </p>
        </div>

        {(user.role === 'ORGANIZER' || user.role === 'SUPER_ADMIN') && (
          <Link
            href="/dashboard/create-event"
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-indigo-600/20"
          >
            + Create New Event
          </Link>
        )}
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 p-5 rounded-2xl flex items-center gap-3 text-red-400 text-sm">
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      {/* SUPER ADMIN VIEW */}
      {user.role === 'SUPER_ADMIN' && platformMetrics && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7 shadow-2xl">
              <div className="p-3.5 bg-indigo-500/10 rounded-2xl text-indigo-400 w-fit mb-5">
                <DollarSign size={22} />
              </div>
              <p className="text-neutral-500 text-xs font-bold uppercase tracking-widest">
                Platform Service Fees
              </p>
              <h3 className="text-3xl font-black mt-2 text-white">
                ${platformMetrics.totalPlatformRevenue.toLocaleString()}
              </h3>
            </div>

            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7 shadow-2xl">
              <div className="p-3.5 bg-cyan-500/10 rounded-2xl text-cyan-400 w-fit mb-5">
                <Ticket size={22} />
              </div>
              <p className="text-neutral-500 text-xs font-bold uppercase tracking-widest">
                Total Events
              </p>
              <h3 className="text-3xl font-black mt-2 text-white">
                {platformMetrics.totalEvents}
              </h3>
            </div>

            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7 shadow-2xl">
              <div className="p-3.5 bg-emerald-500/10 rounded-2xl text-emerald-400 w-fit mb-5">
                <Users size={22} />
              </div>
              <p className="text-neutral-500 text-xs font-bold uppercase tracking-widest">
                Registered Users
              </p>
              <h3 className="text-3xl font-black mt-2 text-white">
                {platformMetrics.totalUsers}
              </h3>
            </div>

            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7 shadow-2xl">
              <div className="p-3.5 bg-amber-500/10 rounded-2xl text-amber-400 w-fit mb-5">
                <Clock size={22} />
              </div>
              <p className="text-neutral-500 text-xs font-bold uppercase tracking-widest">
                Pending Approvals
              </p>
              <h3 className="text-3xl font-black mt-2 text-white">
                {platformMetrics.pendingApprovals}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Link
              href="/dashboard/users"
              className="group bg-neutral-900/60 border border-white/5 hover:border-indigo-500/40 rounded-3xl p-8 flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-4">
                <div className="p-4 bg-indigo-500/10 text-indigo-400 rounded-2xl">
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Manage Users & Roles</h3>
                  <p className="text-sm text-neutral-400">
                    Assign roles, verify organizers, or suspend accounts
                  </p>
                </div>
              </div>
              <ArrowRight className="text-neutral-600 group-hover:text-white transition-colors" />
            </Link>

            <Link
              href="/dashboard/approvals"
              className="group bg-neutral-900/60 border border-white/5 hover:border-amber-500/40 rounded-3xl p-8 flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-4">
                <div className="p-4 bg-amber-500/10 text-amber-400 rounded-2xl">
                  <Clock size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Event Approval Queue ({platformMetrics.pendingApprovals})
                  </h3>
                  <p className="text-sm text-neutral-400">
                    Review and publish organizer-submitted events
                  </p>
                </div>
              </div>
              <ArrowRight className="text-neutral-600 group-hover:text-white transition-colors" />
            </Link>
          </div>
        </>
      )}

      {/* ORGANIZER VIEW */}
      {user.role === 'ORGANIZER' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7">
              <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                My Total Events
              </p>
              <h3 className="text-3xl font-black text-white mt-2">
                {organizerEvents.length}
              </h3>
            </div>
            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7">
              <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                Published Events
              </p>
              <h3 className="text-3xl font-black text-emerald-400 mt-2">
                {organizerEvents.filter((e) => e.status === 'PUBLISHED').length}
              </h3>
            </div>
            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7">
              <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                Pending / Drafts
              </p>
              <h3 className="text-3xl font-black text-amber-400 mt-2">
                {
                  organizerEvents.filter(
                    (e) => e.status === 'DRAFT' || e.status === 'PENDING_REVIEW',
                  ).length
                }
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Link
              href="/dashboard/my-events"
              className="bg-neutral-900/60 border border-white/5 hover:border-indigo-500/40 rounded-3xl p-7 flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-4">
                <Calendar className="text-indigo-400" size={24} />
                <div>
                  <h3 className="font-bold text-white">Manage My Events</h3>
                  <p className="text-xs text-neutral-400">
                    Submit drafts for admin approval or edit details
                  </p>
                </div>
              </div>
              <ArrowRight className="text-neutral-500" />
            </Link>
            <Link
              href="/dashboard/staff"
              className="bg-neutral-900/60 border border-white/5 hover:border-cyan-500/40 rounded-3xl p-7 flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-4">
                <Users className="text-cyan-400" size={24} />
                <div>
                  <h3 className="font-bold text-white">Assign Event Staff</h3>
                  <p className="text-xs text-neutral-400">
                    Invite moderators to check in attendees for your events
                  </p>
                </div>
              </div>
              <ArrowRight className="text-neutral-500" />
            </Link>
          </div>
        </div>
      )}

      {/* STAFF VIEW */}
      {user.role === 'STAFF' && (
        <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <QrCode className="text-amber-400" size={24} />
              <h2 className="text-xl font-bold text-white">
                Assigned Events ({staffEvents.length})
              </h2>
            </div>
            <Link
              href="/dashboard/staff-events"
              className="text-sm font-bold text-indigo-400 hover:underline"
            >
              View All Assigned Events
            </Link>
          </div>
          {staffEvents.length === 0 ? (
            <p className="text-neutral-400 text-sm">
              No events assigned yet. Ask an Organizer to assign your email ({user.email}) to their event.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {staffEvents.map((a) => (
                <div
                  key={a.assignmentId}
                  className="p-5 rounded-2xl bg-neutral-950/60 border border-white/5"
                >
                  <div className="font-bold text-white">{a.event.title}</div>
                  <div className="text-xs text-neutral-400 mt-1">
                    {a.event.venueName || 'Online'} •{' '}
                    {new Date(a.event.startDatetime).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VENDOR VIEW */}
      {user.role === 'VENDOR' && (
        <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="p-4 bg-cyan-500/10 text-cyan-400 rounded-2xl">
              <Store size={28} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">
                {user.businessName || 'Vendor Workspace'}
              </h2>
              <p className="text-sm text-neutral-400 mt-1">
                Account Verification:{' '}
                <span className={user.isVerified ? 'text-emerald-400' : 'text-amber-400'}>
                  {user.isVerified ? 'Verified Business' : 'Pending Admin Verification'}
                </span>
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/vendor"
            className="bg-cyan-600 hover:bg-cyan-500 text-white px-6 py-3 rounded-2xl font-bold text-sm"
          >
            Open Vendor Hub
          </Link>
        </div>
      )}

      {/* ATTENDEE VIEW */}
      {user.role === 'ATTENDEE' && (
        <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <h2 className="text-xl font-bold text-white">Attendee Portal</h2>
            <p className="text-sm text-neutral-400 mt-1">
              Discover live events, manage your orders, and organize your personal session schedule.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/events"
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-3 rounded-2xl font-bold text-sm"
            >
              Browse Events
            </Link>
            <Link
              href="/dashboard/profile"
              className="bg-white/5 hover:bg-white/10 text-white px-6 py-3 rounded-2xl font-bold text-sm border border-white/10"
            >
              Edit Profile
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
