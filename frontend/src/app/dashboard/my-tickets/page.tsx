"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
  Download,
  Send,
  Calendar,
  MapPin,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';

interface MyTicket {
  id: string;
  ticketCode: string;
  isCheckedIn: boolean;
  qrDataUrl: string;
  ticketTier: { name: string; price: number };
  order: {
    id: string;
    status: string;
    event: {
      title: string;
      startDatetime: string;
      venueName?: string;
    };
  };
}

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState<MyTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [transferTarget, setTransferTarget] = useState<Record<string, string>>(
    {},
  );
  const [transferringId, setTransferringId] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<MyTicket[]>('/tickets/my');
      setTickets(res.data);
    } catch {
      toast.error('Failed to load your E-Tickets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleTransfer = async (ticketId: string) => {
    const email = transferTarget[ticketId]?.trim();
    if (!email) return;
    setTransferringId(ticketId);
    try {
      await apiClient.post(`/tickets/${ticketId}/transfer`, {
        recipientEmail: email,
      });
      toast.success(`Ticket transferred to ${email}`);
      await loadTickets();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not transfer ticket';
      toast.error(msg);
    } finally {
      setTransferringId(null);
    }
  };

  const downloadQr = (t: MyTicket) => {
    const link = document.createElement('a');
    link.href = t.qrDataUrl;
    link.download = `${t.ticketCode}.png`;
    link.click();
  };

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-400 mb-2">
          <QrCode size={14} /> E-Ticket Wallet
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white">
          My E-Tickets
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Present your QR code at the venue entrance or transfer a ticket to another user.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="animate-spin text-indigo-500" size={44} />
        </div>
      ) : tickets.length === 0 ? (
        <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-16 text-center text-neutral-400">
          You don&apos;t have any confirmed E-Tickets yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">
                    {t.ticketTier.name}
                  </span>
                  <h3 className="text-xl font-bold text-white mt-1">
                    {t.order.event.title}
                  </h3>
                  <div className="flex flex-wrap gap-3 text-xs text-neutral-400 mt-2">
                    <span className="flex items-center gap-1">
                      <Calendar size={13} />{' '}
                      {new Date(t.order.event.startDatetime).toLocaleDateString()}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin size={13} /> {t.order.event.venueName || 'Online'}
                    </span>
                  </div>
                </div>
                {t.isCheckedIn && (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <CheckCircle2 size={12} /> Checked In
                  </span>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-neutral-950/60 border border-white/5 flex items-center gap-5">
                <img
                  src={t.qrDataUrl}
                  alt={t.ticketCode}
                  className="w-24 h-24 rounded-xl bg-white p-1.5 shrink-0"
                />
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="text-xs text-neutral-500 font-bold uppercase">
                    Ticket Code
                  </div>
                  <div className="font-mono font-bold text-white text-sm">
                    {t.ticketCode}
                  </div>
                  <button
                    onClick={() => downloadQr(t)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-indigo-400 border border-white/10"
                  >
                    <Download size={13} /> Download QR
                  </button>
                </div>
              </div>

              {!t.isCheckedIn && (
                <div className="pt-3 border-t border-white/5 flex gap-2">
                  <input
                    type="email"
                    placeholder="Transfer to user email..."
                    value={transferTarget[t.id] || ''}
                    onChange={(e) =>
                      setTransferTarget({
                        ...transferTarget,
                        [t.id]: e.target.value,
                      })
                    }
                    className="flex-1 bg-neutral-950 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                  <button
                    disabled={transferringId === t.id || !transferTarget[t.id]}
                    onClick={() => handleTransfer(t.id)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Send size={13} /> Transfer
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
