"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Search, Loader2, Wifi, CheckCircle2 } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';
import { useEventSocket } from '@/hooks/useEventSocket';
import toast from 'react-hot-toast';

interface EventOption {
  id: string;
  title: string;
}

interface AttendeeTicketRow {
  id: string;
  ticketCode: string;
  tierName: string;
  isCheckedIn: boolean;
  checkedInAt: string | null;
  attendeeName: string;
  attendeeEmail: string;
  phone: string;
}

interface CheckInRosterResponse {
  totalIssued: number;
  checkedInCount: number;
  checkInRate: number;
  tickets: AttendeeTicketRow[];
}

export default function AttendeesPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [roster, setRoster] = useState<CheckInRosterResponse | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const loadEvents = async () => {
      try {
        if (user.role === 'STAFF') {
          const res = await apiClient.get<{ event: EventOption }[]>(
            '/users/staff/my-events',
          );
          const list = res.data.map((a) => a.event);
          setEvents(list);
          if (list.length > 0) setSelectedEventId(list[0].id);
        } else {
          const res = await apiClient.get<EventOption[]>('/events/my');
          setEvents(res.data);
          if (res.data.length > 0) setSelectedEventId(res.data[0].id);
        }
      } catch {
        toast.error('Failed to load events');
      } finally {
        setLoading(false);
      }
    };
    loadEvents();
  }, [user]);

  const loadRoster = useCallback(async () => {
    if (!selectedEventId) return;
    try {
      const res = await apiClient.get<CheckInRosterResponse>(
        `/tickets/event/${selectedEventId}/checkins`,
      );
      setRoster(res.data);
    } catch {
      toast.error('Failed to load attendee list');
    }
  }, [selectedEventId]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const { connected } = useEventSocket({
    eventId: selectedEventId || undefined,
    onCheckInUpdate: () => {
      loadRoster();
    },
    onDashboardUpdate: () => {
      loadRoster();
    },
    onFallbackPoll: loadRoster,
  });

  const filtered = (roster?.tickets || []).filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.attendeeName.toLowerCase().includes(q) ||
      t.attendeeEmail.toLowerCase().includes(q) ||
      t.ticketCode.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-indigo-500" size={44} />
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-400">
              Live Participant Roster
            </span>
            {connected && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                <Wifi size={10} /> Live Sync
              </span>
            )}
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white">
            Attendees
          </h1>
          <p className="text-neutral-400 mt-2 font-medium">
            Real-time check-in status across issued event tickets.
          </p>
        </div>

        {events.length > 0 && (
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="bg-neutral-900 border border-white/10 rounded-xl px-4 py-3 text-sm font-bold text-white"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        )}
      </header>

      <div className="bg-neutral-900/60 backdrop-blur-sm border border-white/5 rounded-[2.5rem] overflow-hidden shadow-2xl">
        <div className="p-8 bg-white/5 border-b border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-96">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search attendees by name, email, or ticket code..."
              className="w-full bg-neutral-950 border border-white/10 rounded-xl py-2.5 pl-12 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          {roster && (
            <div className="text-xs font-bold text-neutral-300">
              Checked In:{' '}
              <span className="text-emerald-400">
                {roster.checkedInCount} / {roster.totalIssued}
              </span>{' '}
              ({roster.checkInRate}%)
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="p-16 text-center text-neutral-500 text-sm">
            No issued attendee tickets found for this event yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-neutral-500 text-[10px] font-black uppercase tracking-[0.2em] bg-white/[0.02]">
                  <th className="px-8 py-5">Name & Email</th>
                  <th className="px-8 py-5">Ticket Code</th>
                  <th className="px-8 py-5">Ticket Type</th>
                  <th className="px-8 py-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-white/[0.01]">
                    <td className="px-8 py-5">
                      <div className="font-bold text-white">
                        {a.attendeeName}
                      </div>
                      <div className="text-xs text-neutral-500 mt-0.5">
                        {a.attendeeEmail}
                      </div>
                    </td>
                    <td className="px-8 py-5 font-mono text-xs text-neutral-300">
                      {a.ticketCode}
                    </td>
                    <td className="px-8 py-5">
                      <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 text-xs font-bold rounded-lg border border-indigo-500/20">
                        {a.tierName}
                      </span>
                    </td>
                    <td className="px-8 py-5">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        {a.isCheckedIn ? (
                          <span className="text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 size={14} /> Checked In
                          </span>
                        ) : (
                          <span className="text-neutral-500">Registered</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
