"use client";

import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Calendar,
  MapPin,
  Trash,
  Loader2,
  Send,
  ExternalLink,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import Link from 'next/link';
import toast from 'react-hot-toast';

interface MyEvent {
  id: string;
  title: string;
  slug: string;
  status: string;
  startDatetime: string;
  venueName?: string;
  coverImage?: string;
}

const STATUS_BADGE: Record<string, string> = {
  PUBLISHED: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  LIVE: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  PENDING_REVIEW: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  DRAFT: 'bg-neutral-800 text-neutral-300 border-white/10',
  CANCELLED: 'bg-red-500/15 text-red-400 border-red-500/30',
};

export default function MyEventsPage() {
  const [events, setEvents] = useState<MyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchMyEvents = useCallback(async () => {
    try {
      const response = await apiClient.get<MyEvent[]>('/events/my');
      setEvents(response.data);
    } catch (error) {
      console.error('Error fetching my events:', error);
      toast.error('Failed to load your events');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyEvents();
  }, [fetchMyEvents]);

  const handleSubmitForReview = async (id: string) => {
    setBusyId(id);
    try {
      const res = await apiClient.post<MyEvent>(`/events/${id}/submit`);
      setEvents((prev) =>
        prev.map((e) => (e.id === id ? { ...e, status: res.data.status } : e)),
      );
      toast.success(
        res.data.status === 'PUBLISHED'
          ? 'Event published!'
          : 'Submitted for admin approval!',
      );
    } catch {
      toast.error('Could not submit event');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await apiClient.delete(`/events/${id}`);
      setEvents((prev) => prev.filter((e) => e.id !== id));
      toast.success('Event removed');
    } catch {
      toast.error('Could not delete event');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-10">
      <header className="flex justify-between items-end">
        <div>
          <h1 className="text-4xl font-black tracking-tight text-white">
            My Events
          </h1>
          <p className="text-neutral-400 mt-2 font-medium">
            Manage and monitor all your organized events.
          </p>
        </div>
        <Link
          href="/dashboard/create-event"
          className="bg-white text-black px-6 py-3 rounded-2xl font-bold transition-all flex items-center gap-2 hover:bg-neutral-200"
        >
          <Plus size={18} /> Create Event
        </Link>
      </header>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <Loader2 className="animate-spin text-indigo-500" size={48} />
        </div>
      ) : events.length === 0 ? (
        <div className="text-center py-24 bg-neutral-900/40 border border-white/5 rounded-[2rem] border-dashed">
          <Calendar size={48} className="mx-auto text-neutral-800 mb-4" />
          <h3 className="text-xl font-bold text-neutral-300">
            No events created yet
          </h3>
          <p className="text-neutral-500 mt-2">
            Start by creating your first event today.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((event) => (
            <div
              key={event.id}
              className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 flex gap-5 hover:border-white/10 transition-all group"
            >
              <div className="w-24 h-24 rounded-2xl overflow-hidden flex-shrink-0">
                <img
                  src={
                    event.coverImage ||
                    'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=400&q=80'
                  }
                  className="w-full h-full object-cover"
                  alt={event.title}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <h3 className="text-lg font-bold text-white truncate">
                    {event.title}
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border shrink-0 ${
                      STATUS_BADGE[event.status] || STATUS_BADGE.DRAFT
                    }`}
                  >
                    {event.status}
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  <div className="flex items-center text-xs text-neutral-500 gap-2">
                    <Calendar size={14} />{' '}
                    {new Date(event.startDatetime).toLocaleDateString()}
                  </div>
                  <div className="flex items-center text-xs text-neutral-500 gap-2">
                    <MapPin size={14} /> {event.venueName || 'Online'}
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  {event.status === 'DRAFT' && (
                    <button
                      disabled={busyId === event.id}
                      onClick={() => handleSubmitForReview(event.id)}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs py-2 px-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Send size={13} /> Submit for Approval
                    </button>
                  )}
                  {event.status === 'PUBLISHED' && (
                    <Link
                      href={`/events/${event.slug}`}
                      className="flex-1 bg-white/5 hover:bg-white/10 text-white text-xs py-2 px-3 rounded-xl font-bold transition-all border border-white/5 flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink size={13} /> View Public
                    </Link>
                  )}
                  <button
                    disabled={busyId === event.id}
                    onClick={() => handleDelete(event.id)}
                    className="px-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs py-2 rounded-xl font-bold transition-all border border-red-500/10 disabled:opacity-50"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
