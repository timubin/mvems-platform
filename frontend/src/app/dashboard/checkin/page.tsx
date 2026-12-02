"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
  CheckCircle2,
  Loader2,
  Wifi,
  WifiOff,
  ScanLine,
  Users,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';
import { CheckInFeedEvent, useEventSocket } from '@/hooks/useEventSocket';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';

interface EventChoice {
  id: string;
  title: string;
  status: string;
}

interface CheckInSummary {
  eventId: string;
  totalIssued: number;
  checkedInCount: number;
  checkInRate: number;
  tickets: {
    id: string;
    ticketCode: string;
    tierName: string;
    isCheckedIn: boolean;
    checkedInAt: string | null;
    attendeeName: string;
    attendeeEmail: string;
  }[];
}

export default function LiveCheckInPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventChoice[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [summary, setSummary] = useState<CheckInSummary | null>(null);
  const [liveFeed, setLiveFeed] = useState<CheckInFeedEvent[]>([]);
  const [scanInput, setScanInput] = useState('');
  const [override, setOverride] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const loadEvents = async () => {
      try {
        if (user.role === 'STAFF') {
          const res = await apiClient.get<{ event: EventChoice }[]>(
            '/users/staff/my-events',
          );
          const list = res.data.map((a) => a.event);
          setEvents(list);
          if (list.length > 0) setSelectedEventId(list[0].id);
        } else {
          const res = await apiClient.get<EventChoice[]>('/events/my');
          setEvents(res.data);
          if (res.data.length > 0) setSelectedEventId(res.data[0].id);
        }
      } catch {
        toast.error('Failed to load events for check-in');
      } finally {
        setLoading(false);
      }
    };
    loadEvents();
  }, [user]);

  const loadCheckIns = useCallback(async () => {
    if (!selectedEventId) return;
    try {
      const res = await apiClient.get<CheckInSummary>(
        `/tickets/event/${selectedEventId}/checkins`,
      );
      setSummary(res.data);
    } catch {
      toast.error('Failed to load check-in summary');
    }
  }, [selectedEventId]);

  useEffect(() => {
    setLiveFeed([]);
    loadCheckIns();
  }, [loadCheckIns]);

  const { connected } = useEventSocket({
    eventId: selectedEventId || undefined,
    onCheckInUpdate: (evt) => {
      setLiveFeed((prev) => [evt, ...prev].slice(0, 20));
      setSummary((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          checkedInCount: evt.checkedInCount,
          totalIssued: evt.totalIssued,
          checkInRate:
            evt.totalIssued > 0
              ? Math.round((evt.checkedInCount / evt.totalIssued) * 100)
              : 0,
          tickets: prev.tickets.map((t) =>
            t.id === evt.ticketId
              ? { ...t, isCheckedIn: true, checkedInAt: evt.checkedInAt }
              : t,
          ),
        };
      });
    },
    onFallbackPoll: loadCheckIns,
  });

  const handleScanCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim() || !selectedEventId) return;

    setSubmitting(true);
    try {
      const res = await apiClient.post<{ message: string }>('/tickets/check-in', {
        ticketCode: scanInput.trim(),
        eventId: selectedEventId,
        override,
      });
      toast.success(res.data.message);
      setScanInput('');
      setOverride(false);
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Check-in failed';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-indigo-500" size={44} />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
              <QrCode size={14} /> Real-Time Admission
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                connected
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
              }`}
            >
              {connected ? <Wifi size={10} /> : <WifiOff size={10} />}
              {connected ? 'WS Connected' : 'Polling'}
            </span>
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white">
            Live QR Check-In
          </h1>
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

      {events.length === 0 ? (
        <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-12 text-center text-neutral-400">
          No events available for check-in.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Scanner Form */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleScanCheckIn}
              className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 space-y-5"
            >
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <ScanLine className="text-indigo-400" size={20} /> Scan or Enter
                Ticket
              </h2>
              <p className="text-xs text-neutral-400">
                Enter ticket code (e.g. <code>MVEMS-A1B2C3D4</code>) or paste full
                QR JSON payload.
              </p>

              <input
                type="text"
                required
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder='MVEMS-XXXXXXXX or {"ticketCode":...}'
                className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3.5 text-sm font-mono text-white focus:outline-none focus:border-indigo-500"
              />

              <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={override}
                  onChange={(e) => setOverride(e.target.checked)}
                  className="accent-indigo-500"
                />
                Allow manual re-admission override
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <CheckCircle2 size={18} />
                )}
                Verify & Admit Attendee
              </button>
            </form>

            {/* Live Metrics */}
            {summary && (
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-neutral-900/60 border border-white/5 rounded-2xl p-5">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    Checked In
                  </div>
                  <div className="text-2xl font-black text-emerald-400 mt-1">
                    {summary.checkedInCount}
                  </div>
                </div>
                <div className="bg-neutral-900/60 border border-white/5 rounded-2xl p-5">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    Total Issued
                  </div>
                  <div className="text-2xl font-black text-white mt-1">
                    {summary.totalIssued}
                  </div>
                </div>
                <div className="bg-neutral-900/60 border border-white/5 rounded-2xl p-5">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    Rate
                  </div>
                  <div className="text-2xl font-black text-indigo-400 mt-1">
                    {summary.checkInRate}%
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Real-Time Check-In Feed & Quick Admit List */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 space-y-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="text-emerald-400" size={18} /> Live Check-In
                Feed
              </h2>
              {liveFeed.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Waiting for real-time admissions on this event room...
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {liveFeed.map((item, idx) => (
                    <div
                      key={`${item.ticketId}-${idx}`}
                      className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">
                          {item.attendeeName}
                        </div>
                        <div className="text-xs text-emerald-300 font-mono">
                          {item.ticketCode} • {item.tierName}
                        </div>
                      </div>
                      <span className="text-[11px] text-neutral-400">
                        {new Date(item.checkedInAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {summary && (
              <div className="bg-neutral-900/60 border border-white/5 rounded-3xl overflow-hidden">
                <div className="px-6 py-4 border-b border-white/5 font-bold text-sm text-white">
                  Issued Tickets Roster ({summary.tickets.length})
                </div>
                <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
                  {summary.tickets.map((t) => (
                    <div
                      key={t.id}
                      className="px-6 py-3.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">
                          {t.attendeeName}
                        </div>
                        <div className="text-neutral-500 font-mono">
                          {t.ticketCode} • {t.tierName}
                        </div>
                      </div>
                      {t.isCheckedIn ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 font-bold">
                          Admitted
                        </span>
                      ) : (
                        <button
                          onClick={() => setScanInput(t.ticketCode)}
                          className="px-3 py-1 rounded-lg bg-white/5 hover:bg-indigo-600 text-neutral-300 hover:text-white font-bold transition-colors"
                        >
                          Select
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
