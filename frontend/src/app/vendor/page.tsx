"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Store,
  MapPin,
  ChevronRight,
  CheckCircle2,
  Search,
  Loader2,
  Calendar,
} from 'lucide-react';
import Link from 'next/link';
import apiClient from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';
import { useRouter } from 'next/navigation';

interface OpenBooth {
  id: string;
  name: string;
  description?: string | null;
  rentalFee: number;
  isAssigned: boolean;
}

interface VendorCallEvent {
  id: string;
  title: string;
  slug: string;
  venueName?: string | null;
  startDatetime: string;
  organizer?: {
    fullName: string;
    businessName?: string | null;
  };
  booths: OpenBooth[];
}

export default function VendorStorefrontPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [events, setEvents] = useState<VendorCallEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedBoothId, setSelectedBoothId] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('Technology');
  const [requirements, setRequirements] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadCalls = useCallback(async () => {
    try {
      const res = await apiClient.get<VendorCallEvent[]>('/vendor/calls');
      setEvents(res.data);
      if (res.data.length > 0) {
        setSelectedEventId(res.data[0].id);
      }
    } catch {
      toast.error('Failed to load open vendor calls');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

  useEffect(() => {
    if (user?.businessName && !businessName) {
      setBusinessName(user.businessName);
    }
  }, [user, businessName]);

  const filteredEvents = events.filter((ev) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      (ev.venueName || '').toLowerCase().includes(q)
    );
  });

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in with a Vendor account to apply');
      router.push('/login');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/vendor/apply', {
        eventId: selectedEventId,
        boothId: selectedBoothId || undefined,
        businessName: businessName.trim() || undefined,
        category,
        boothRequirements: requirements.trim() || undefined,
      });
      toast.success('Vendor booth application submitted!');
      setRequirements('');
      setSelectedBoothId('');
      router.push('/dashboard/vendor');
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not submit application';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-cyan-500/30 pb-20">
      <nav className="border-b border-white/5 bg-neutral-950/80 sticky top-0 z-50 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="text-xl font-bold tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400"
          >
            MVEMS
          </Link>
          <div className="flex gap-6 text-sm font-medium items-center">
            <Link
              href="/events"
              className="text-neutral-400 hover:text-white transition-colors"
            >
              Events
            </Link>
            <Link
              href="/dashboard"
              className="text-neutral-400 hover:text-white transition-colors"
            >
              Dashboard
            </Link>
            <span className="text-cyan-400 font-bold">Vendor Hub</span>
          </div>
        </div>
      </nav>

      <header className="relative pt-16 pb-12 border-b border-white/5 bg-neutral-900/20">
        <div className="max-w-6xl mx-auto px-6">
          <span className="px-3 py-1 bg-cyan-500/10 text-cyan-400 text-xs font-semibold rounded-full border border-cyan-500/20">
            Vendor & Sponsor Ecosystem
          </span>
          <h1 className="text-4xl md:text-5xl font-black tracking-tight mt-4 mb-3">
            Open Booth Calls
          </h1>
          <p className="text-neutral-400 max-w-2xl">
            Browse live published events and apply for exhibition booth spaces directly from PostgreSQL.
          </p>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 pt-12 grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Left: Available Booths */}
        <div className="lg:col-span-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
            <h2 className="text-2xl font-bold text-white">
              Available Booth Spaces
            </h2>
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search events..."
                className="w-full sm:w-56 bg-neutral-900 border border-white/10 rounded-lg py-2 pl-9 pr-4 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="animate-spin text-cyan-500" size={40} />
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-12 text-center text-neutral-400">
              No open vendor events found.
            </div>
          ) : (
            <div className="space-y-6">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap justify-between items-start gap-2 border-b border-white/5 pb-4">
                    <div>
                      <h3 className="text-xl font-bold text-white">
                        {ev.title}
                      </h3>
                      <div className="flex flex-wrap gap-4 text-xs text-neutral-400 mt-1">
                        <span className="flex items-center gap-1">
                          <Calendar size={13} />{' '}
                          {new Date(ev.startDatetime).toLocaleDateString()}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin size={13} /> {ev.venueName || 'Online'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEventId(ev.id);
                        setSelectedBoothId('');
                      }}
                      className="text-xs font-bold text-cyan-400 hover:underline"
                    >
                      Apply for Event
                    </button>
                  </div>

                  {ev.booths.length === 0 ? (
                    <p className="text-xs text-neutral-500">
                      Open general vendor application (booths assigned upon approval).
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {ev.booths.map((booth) => (
                        <div
                          key={booth.id}
                          className="p-4 rounded-2xl bg-neutral-950/60 border border-white/5 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3">
                            <Store
                              size={18}
                              className={
                                booth.isAssigned
                                  ? 'text-neutral-600'
                                  : 'text-cyan-400'
                              }
                            />
                            <div>
                              <div className="font-bold text-sm text-white">
                                {booth.name}
                              </div>
                              {booth.description && (
                                <div className="text-xs text-neutral-500">
                                  {booth.description}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <div className="font-bold text-white text-sm">
                                ${booth.rentalFee.toLocaleString()}
                              </div>
                              <div
                                className={`text-[10px] font-black uppercase ${
                                  booth.isAssigned
                                    ? 'text-neutral-500'
                                    : 'text-emerald-400'
                                }`}
                              >
                                {booth.isAssigned ? 'ASSIGNED' : 'AVAILABLE'}
                              </div>
                            </div>
                            {!booth.isAssigned && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedEventId(ev.id);
                                  setSelectedBoothId(booth.id);
                                }}
                                className="px-3.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-400 border border-cyan-500/30 text-xs font-bold"
                              >
                                Select
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Application Form */}
        <div className="lg:col-span-5">
          <div className="bg-neutral-900/80 backdrop-blur-xl border border-white/10 rounded-3xl p-8 sticky top-24 shadow-2xl">
            <h2 className="text-2xl font-bold mb-2 text-white">
              Booth Application
            </h2>
            <p className="text-sm text-neutral-400 mb-6">
              Submit your business application for organizer review.
            </p>

            <form onSubmit={handleApply} className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Selected Event
                </label>
                <select
                  required
                  value={selectedEventId}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value);
                    setSelectedBoothId('');
                  }}
                  className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Business / Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="NXT Innovations"
                  className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Category
                </label>
                <input
                  type="text"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Hardware / SaaS / Food"
                  className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Showcase & Booth Requirements
                </label>
                <textarea
                  rows={4}
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="Describe your products, power/WiFi needs, or preferred booth..."
                  className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white resize-none"
                />
              </div>

              <div className="bg-cyan-500/10 border border-cyan-500/20 rounded-xl p-4 flex gap-3 items-start">
                <CheckCircle2
                  size={18}
                  className="text-cyan-400 shrink-0 mt-0.5"
                />
                <p className="text-xs text-cyan-100/75 leading-relaxed">
                  Applications are reviewed by the Event Organizer. You&apos;ll receive status updates in your Vendor Hub and via email.
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedEventId}
                className="w-full bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <>
                    Submit Application <ChevronRight size={18} />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
