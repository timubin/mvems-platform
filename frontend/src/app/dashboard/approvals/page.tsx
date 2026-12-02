"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Calendar,
  MapPin,
  Clock,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';

interface PendingEvent {
  id: string;
  title: string;
  slug: string;
  description?: string;
  venueName?: string;
  startDatetime: string;
  capacity: number;
  organizer: {
    fullName: string;
    email: string;
    businessName?: string | null;
    isVerified: boolean;
  };
}

export default function EventApprovalsPage() {
  const [events, setEvents] = useState<PendingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<PendingEvent[]>('/events/admin/pending');
      setEvents(res.data);
    } catch {
      toast.error('Failed to load pending events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPending();
  }, [fetchPending]);

  const handleAction = async (id: string, action: 'approve' | 'reject') => {
    setProcessingId(id);
    try {
      await apiClient.patch(`/events/${id}/${action}`);
      setEvents((prev) => prev.filter((e) => e.id !== id));
      toast.success(
        action === 'approve'
          ? 'Event approved and published!'
          : 'Event returned to draft.',
      );
    } catch {
      toast.error(`Failed to ${action} event`);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">
          <Clock size={14} /> Moderation Queue
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white">
          Event Approvals
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Review organizer-submitted events before they appear in public discovery.
        </p>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="animate-spin text-indigo-500" size={44} />
        </div>
      ) : events.length === 0 ? (
        <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-16 text-center space-y-3">
          <CheckCircle2 size={44} className="mx-auto text-emerald-500" />
          <h3 className="text-xl font-bold text-white">All caught up!</h3>
          <p className="text-neutral-400 text-sm">
            There are no pending events waiting for approval right now.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((event) => {
            const busy = processingId === event.id;
            return (
              <div
                key={event.id}
                className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      PENDING REVIEW
                    </span>
                    <span className="text-xs text-neutral-400">
                      Organizer: <strong className="text-white">{event.organizer.businessName || event.organizer.fullName}</strong> ({event.organizer.email})
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white">{event.title}</h3>
                  {event.description && (
                    <p className="text-sm text-neutral-400 line-clamp-2 max-w-2xl">
                      {event.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-4 text-xs text-neutral-500 pt-1">
                    <span className="flex items-center gap-1.5">
                      <Calendar size={14} />{' '}
                      {new Date(event.startDatetime).toLocaleString()}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin size={14} /> {event.venueName || 'Online'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    disabled={busy}
                    onClick={() => handleAction(event.id, 'reject')}
                    className="px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <XCircle size={15} /> Reject
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleAction(event.id, 'approve')}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 size={15} /> Approve & Publish
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
