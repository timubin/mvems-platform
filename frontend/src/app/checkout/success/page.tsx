"use client";

import React, { Suspense, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Calendar,
  ArrowRight,
  Download,
  Loader2,
  QrCode,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import apiClient from '@/lib/api-client';

interface OrderDetail {
  id: string;
  status: string;
  totalAmount: number;
  event: {
    title: string;
    startDatetime: string;
    venueName?: string;
  };
  items: {
    id: string;
    quantity: number;
    ticketTier: { name: string };
  }[];
}

interface IssuedTicketItem {
  id: string;
  orderId: string;
  ticketCode: string;
  qrDataUrl: string;
  ticketTier: { name: string };
}

function SuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId');
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [tickets, setTickets] = useState<IssuedTicketItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!orderId) {
        setLoading(false);
        return;
      }
      try {
        const [orderRes, ticketsRes] = await Promise.all([
          apiClient.get<OrderDetail>(`/orders/${orderId}`),
          apiClient.get<IssuedTicketItem[]>('/tickets/my'),
        ]);
        setOrder(orderRes.data);
        setTickets(ticketsRes.data.filter((t) => t.orderId === orderId));
      } catch (err) {
        console.error('Failed to load order confirmation:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [orderId]);

  const downloadQr = (ticket: IssuedTicketItem) => {
    const link = document.createElement('a');
    link.href = ticket.qrDataUrl;
    link.download = `${ticket.ticketCode}.png`;
    link.click();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center">
        <Loader2 className="animate-spin text-emerald-500" size={44} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-500/10 blur-[120px] rounded-full pointer-events-none" />

      <div className="max-w-xl w-full bg-neutral-900/50 backdrop-blur-xl border border-emerald-500/20 rounded-[3rem] p-8 md:p-12 shadow-2xl relative z-10">
        <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 size={44} />
        </div>

        <h1 className="text-3xl md:text-4xl font-black mb-3">
          Booking Confirmed!
        </h1>
        <p className="text-neutral-400 text-sm font-medium mb-8">
          Your order has been verified and your QR E-Tickets are ready.
        </p>

        {order ? (
          <div className="bg-neutral-950/60 rounded-3xl p-6 border border-white/5 text-left space-y-5 mb-8">
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="font-bold text-white text-lg">
                  {order.event.title}
                </h3>
                <div className="flex items-center gap-2 text-neutral-500 text-xs mt-1">
                  <Calendar size={14} />{' '}
                  {new Date(order.event.startDatetime).toLocaleDateString()}
                </div>
              </div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg">
                {order.status}
              </span>
            </div>

            <div className="pt-4 border-t border-white/5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500">Order ID</span>
                <span className="text-neutral-300 font-mono text-xs font-bold">
                  {order.id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Tickets</span>
                <span className="text-neutral-300 font-bold">
                  {order.items
                    .map((i) => `${i.quantity}x ${i.ticketTier.name}`)
                    .join(', ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Total Paid</span>
                <span className="text-white font-black">
                  ${Number(order.totalAmount).toFixed(2)}
                </span>
              </div>
            </div>

            {tickets.length > 0 && (
              <div className="pt-4 border-t border-white/5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-400">
                  <QrCode size={14} /> Issued QR E-Tickets
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tickets.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-2xl bg-neutral-900 border border-white/10 flex items-center gap-3"
                    >
                      <img
                        src={t.qrDataUrl}
                        alt={t.ticketCode}
                        className="w-16 h-16 rounded-lg bg-white p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">
                          {t.ticketTier.name}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-400">
                          {t.ticketCode}
                        </div>
                        <button
                          onClick={() => downloadQr(t)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-400 hover:underline"
                        >
                          <Download size={12} /> Save QR
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-neutral-500 text-sm mb-8">
            Order details available in your dashboard.
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-4">
          <Link
            href="/dashboard/my-tickets"
            className="flex-1 bg-white text-black py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-2 hover:bg-neutral-200 transition-all"
          >
            View My E-Tickets <ArrowRight size={18} />
          </Link>
          <Link
            href="/dashboard/orders"
            className="flex-1 bg-white/5 hover:bg-white/10 text-white py-4 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 border border-white/5 transition-all"
          >
            Order History
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center">
          <Loader2 className="animate-spin text-emerald-500" size={44} />
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
