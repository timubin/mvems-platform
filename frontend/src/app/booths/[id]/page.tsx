"use client";

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Store,
  MapPin,
  Mail,
  Calendar,
  ArrowLeft,
  Share2,
  ShieldCheck,
  CheckCircle2,
  ChevronRight,
  Loader2,
  DollarSign,
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import apiClient from '@/lib/api-client';

interface BoothDetails {
  id: string;
  name: string;
  description?: string | null;
  rentalFee: number;
  isAssigned: boolean;
  event?: {
    id: string;
    title: string;
    slug: string;
    venueName?: string | null;
    startDatetime: string;
    endDatetime: string;
    organizer?: {
      fullName: string;
      businessName?: string | null;
      isVerified?: boolean;
    };
  };
  vendor?: {
    id: string;
    fullName: string;
    businessName?: string | null;
    email: string;
    isVerified?: boolean;
  } | null;
}

export default function BoothProfilePage() {
  const { id } = useParams();
  const router = useRouter();
  const [booth, setBooth] = useState<BoothDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchBooth = async () => {
      if (!id) return;
      try {
        const res = await apiClient.get<BoothDetails>(`/vendor/booths/${id}`);
        setBooth(res.data);
      } catch (err: unknown) {
        console.error('Failed to load booth', err);
        setError('Booth not found or unavailable.');
      } finally {
        setLoading(false);
      }
    };
    fetchBooth();
  }, [id]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Booth link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-cyan-400" size={36} />
        <p className="text-neutral-400 text-sm">Loading booth details...</p>
      </div>
    );
  }

  if (error || !booth) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
        <Store size={48} className="text-neutral-600" />
        <h1 className="text-2xl font-bold">{error || 'Booth not found'}</h1>
        <Link
          href="/vendor"
          className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 rounded-xl font-bold text-sm transition-colors"
        >
          Back to Vendor Hub
        </Link>
      </div>
    );
  }

  const vendorTitle = booth.vendor?.businessName || booth.vendor?.fullName || booth.name;
  const initials = vendorTitle
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-cyan-500/30 pb-20 relative overflow-hidden">
      <div className="fixed top-0 left-0 w-full h-full pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[600px] h-[600px] bg-cyan-600/10 blur-[120px] rounded-full" />
      </div>

      <nav className="relative z-50 border-b border-white/5 bg-neutral-950/80 backdrop-blur-md sticky top-0">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 hover:bg-white/5 rounded-full text-neutral-400">
              <ArrowLeft size={20} />
            </button>
            <span className="h-4 w-px bg-white/10 mx-2" />
            <Link
              href="/"
              className="text-xl font-bold tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400"
            >
              MVEMS
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleShare}
              aria-label="Share booth link"
              className="p-2.5 bg-white/5 rounded-full text-neutral-400 hover:text-white transition-colors"
            >
              <Share2 size={18} />
            </button>
            <Link href="/vendor" className="text-sm font-bold bg-cyan-600 hover:bg-cyan-500 px-6 py-2 rounded-full transition-colors">
              Vendor Hub
            </Link>
          </div>
        </div>
      </nav>

      <main className="relative z-10 max-w-7xl mx-auto px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 lg:gap-16">
          <div className="lg:col-span-2 space-y-10">
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center border-4 border-neutral-900 shadow-2xl">
                  <span className="text-2xl font-black text-white tracking-tighter">{initials || 'BO'}</span>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-3 mb-1">
                    <span
                      className={`px-2.5 py-0.5 border text-[10px] font-bold rounded-full uppercase tracking-widest ${
                        booth.isAssigned
                          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                          : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                      }`}
                    >
                      {booth.isAssigned ? 'Assigned Booth' : 'Open for Application'}
                    </span>
                    {booth.vendor?.isVerified && (
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 uppercase tracking-widest">
                        <ShieldCheck size={14} /> Verified Vendor
                      </span>
                    )}
                  </div>
                  <h1 className="text-4xl font-extrabold text-white">{booth.name}</h1>
                  {booth.vendor && (
                    <p className="text-cyan-400 text-sm font-semibold mt-1">Exhibited by {vendorTitle}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-8 py-6 border-y border-white/5">
                <div className="space-y-1">
                  <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest">Venue</p>
                  <p className="font-bold flex items-center gap-2">
                    <MapPin size={16} className="text-cyan-400" />
                    {booth.event?.venueName || 'Venue TBA'}
                  </p>
                </div>
                {booth.event && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest">Event</p>
                    <p className="font-bold flex items-center gap-2">
                      <Calendar size={16} className="text-indigo-400" />
                      {booth.event.title}
                    </p>
                  </div>
                )}
                <div className="space-y-1">
                  <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest">Rental Fee</p>
                  <p className="font-bold flex items-center gap-2">
                    <DollarSign size={16} className="text-emerald-400" />
                    ${booth.rentalFee.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            <section className="space-y-4">
              <h2 className="text-2xl font-bold">Booth Specifications</h2>
              <p className="text-neutral-400 text-lg leading-relaxed">
                {booth.description || 'Standard exhibition booth space provided by the event organizer.'}
              </p>
            </section>
          </div>

          <div className="space-y-6">
            <div className="p-8 rounded-[2rem] bg-neutral-900/50 backdrop-blur-2xl border border-white/10 shadow-2xl space-y-6">
              <h3 className="text-xl font-bold text-white">
                {booth.vendor ? 'Exhibitor Contact' : 'Interested in This Booth?'}
              </h3>

              {booth.vendor?.email ? (
                <a
                  href={`mailto:${booth.vendor.email}?subject=Inquiry about ${encodeURIComponent(booth.name)}`}
                  className="w-full py-4 bg-white text-black rounded-2xl font-bold hover:bg-neutral-200 transition-all flex items-center justify-center gap-3"
                >
                  <Mail size={18} /> Email Exhibitor
                </a>
              ) : (
                <Link
                  href="/vendor"
                  className="w-full py-4 bg-cyan-600 text-white rounded-2xl font-bold hover:bg-cyan-500 transition-all flex items-center justify-center gap-3"
                >
                  <Store size={18} /> Apply for This Booth
                </Link>
              )}

              <div className="pt-4 border-t border-white/5 space-y-3 text-xs text-neutral-400">
                <div className="flex items-center gap-3">
                  <CheckCircle2 size={16} className="text-emerald-500" />
                  Organizer: {booth.event?.organizer?.businessName || booth.event?.organizer?.fullName || 'MVEMS Organizer'}
                </div>
                {booth.event?.startDatetime && (
                  <div className="flex items-center gap-3">
                    <CheckCircle2 size={16} className="text-emerald-500" />
                    Starts {new Date(booth.event.startDatetime).toLocaleDateString()}
                  </div>
                )}
              </div>
            </div>

            {booth.event && (
              <Link
                href={`/events/${booth.event.slug}`}
                className="group p-6 rounded-3xl bg-indigo-600/10 border border-indigo-500/20 flex items-center gap-4 hover:border-indigo-500/50 transition-all"
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
                  <Store size={24} />
                </div>
                <div>
                  <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest">View Event</p>
                  <h4 className="font-bold text-white group-hover:text-indigo-400 transition-colors">
                    {booth.event.title}
                  </h4>
                </div>
                <ChevronRight className="ml-auto text-neutral-600 group-hover:text-white transition-colors" />
              </Link>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
