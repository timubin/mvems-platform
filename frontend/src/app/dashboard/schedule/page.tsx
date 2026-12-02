"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Trash2,
  CalendarDays,
  PlusCircle,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';

interface SessionItem {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  locationRoom?: string | null;
  type: string;
  event: {
    id: string;
    title: string;
    slug: string;
  };
}

export default function AttendeeSchedulePage() {
  const [mySchedule, setMySchedule] = useState<SessionItem[]>([]);
  const [upcomingSessions, setUpcomingSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [myRes, upRes] = await Promise.all([
        apiClient.get<SessionItem[]>('/events/schedule/my'),
        apiClient.get<SessionItem[]>('/events/sessions/upcoming'),
      ]);
      setMySchedule(myRes.data);
      setUpcomingSessions(upRes.data);
    } catch {
      toast.error('Failed to load schedule');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddSession = async (sessionId: string) => {
    try {
      await apiClient.post(`/events/schedule/${sessionId}`);
      toast.success('Session added to your personal agenda');
      await loadData();
    } catch {
      toast.error('Failed to add session');
    }
  };

  const handleRemoveSession = async (sessionId: string) => {
    try {
      await apiClient.delete(`/events/schedule/${sessionId}`);
      setMySchedule((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success('Session removed from schedule');
    } catch {
      toast.error('Failed to remove session');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-indigo-500" size={44} />
      </div>
    );
  }

  const savedIds = new Set(mySchedule.map((s) => s.id));
  const availableToAdd = upcomingSessions.filter((s) => !savedIds.has(s.id));

  return (
    <div className="space-y-10 pb-20">
      <header>
        <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-widest mb-2">
          <CalendarDays size={14} /> My Personal Agenda
        </div>
        <h1 className="text-4xl font-extrabold text-white tracking-tight">
          Your Schedule
        </h1>
        <p className="text-neutral-400 mt-1">
          Build your personal session agenda synced with PostgreSQL.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white">
          Saved Sessions ({mySchedule.length})
        </h2>
        {mySchedule.length === 0 ? (
          <div className="py-16 text-center bg-white/5 border border-dashed border-white/10 rounded-3xl">
            <Calendar size={40} className="mx-auto text-neutral-700 mb-3" />
            <p className="text-neutral-400 text-sm">
              No sessions saved yet. Pick from upcoming sessions below!
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {mySchedule.map((session) => (
              <div
                key={session.id}
                className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 bg-white/5 border border-white/10 rounded-full text-[10px] font-bold text-neutral-400 uppercase">
                      {session.type}
                    </span>
                    <Link
                      href={`/events/${session.event.slug}`}
                      className="text-xs font-bold text-indigo-400 hover:underline"
                    >
                      {session.event.title}
                    </Link>
                  </div>
                  <h3 className="text-lg font-bold text-white">
                    {session.title}
                  </h3>
                  <div className="flex flex-wrap gap-4 text-xs text-neutral-400">
                    <span className="flex items-center gap-1">
                      <Clock size={13} />{' '}
                      {new Date(session.startTime).toLocaleString()}
                    </span>
                    {session.locationRoom && (
                      <span className="flex items-center gap-1">
                        <MapPin size={13} /> {session.locationRoom}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => handleRemoveSession(session.id)}
                  className="p-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-2xl border border-red-500/20 self-start sm:self-center"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {availableToAdd.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white">
            Available Upcoming Sessions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availableToAdd.map((s) => (
              <div
                key={s.id}
                className="bg-neutral-900/40 border border-white/5 rounded-3xl p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase text-cyan-400">
                    {s.event.title}
                  </span>
                  <h4 className="font-bold text-white mt-1">{s.title}</h4>
                  <p className="text-xs text-neutral-500 mt-1">
                    {new Date(s.startTime).toLocaleString()} •{' '}
                    {s.locationRoom || 'Main Hall'}
                  </p>
                </div>
                <button
                  onClick={() => handleAddSession(s.id)}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <PlusCircle size={15} /> Add to My Schedule
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
