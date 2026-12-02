"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { Search, Loader2, Download, XCircle } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';

interface OrderItemSummary {
  id: string;
  quantity: number;
  ticketTier: { name: string };
}

interface OrderRecord {
  id: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  event: { id: string; title: string };
  attendee?: { fullName: string; email: string };
  items: OrderItemSummary[];
}

export default function OrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const isManager =
    user?.role === 'ORGANIZER' || user?.role === 'SUPER_ADMIN';

  const fetchOrders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const endpoint = isManager ? '/orders/manage' : '/orders/my';
      const res = await apiClient.get<OrderRecord[]>(endpoint);
      setOrders(res.data);
    } catch (error) {
      console.error('Error fetching orders:', error);
      toast.error('Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [user, isManager]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleExportCsv = async () => {
    try {
      const res = await apiClient.get<Blob>('/orders/export/csv', {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mvems-orders.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to export orders CSV');
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      await apiClient.post(`/orders/${orderId}/cancel`, {
        reason: 'Requested by user',
      });
      toast.success('Order cancelled / refunded');
      await fetchOrders();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not cancel order';
      toast.error(msg);
    } finally {
      setCancellingId(null);
    }
  };

  const filtered = orders.filter((o) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      o.id.toLowerCase().includes(q) ||
      o.event?.title?.toLowerCase().includes(q) ||
      o.attendee?.fullName?.toLowerCase().includes(q) ||
      o.attendee?.email?.toLowerCase().includes(q)
    );
  });

  const badgeStyle = (status: string) => {
    if (status === 'COMPLETED') {
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
    }
    if (status === 'REFUNDED') {
      return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
    }
    if (status === 'EXPIRED' || status === 'FAILED') {
      return 'bg-red-500/10 text-red-400 border-red-500/20';
    }
    return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
  };

  return (
    <div className="space-y-10">
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
        <div>
          <h1 className="text-4xl font-black tracking-tight text-white">
            {isManager ? 'Manage Orders' : 'My Orders'}
          </h1>
          <p className="text-neutral-400 mt-2 font-medium">
            {isManager
              ? 'Track real-time sales and manage ticket transactions.'
              : 'View your ticket orders, payment statuses, and cancellations.'}
          </p>
        </div>

        {isManager && (
          <button
            onClick={handleExportCsv}
            className="bg-white/5 hover:bg-white/10 text-white px-6 py-3 rounded-2xl font-bold transition-all flex items-center gap-2 border border-white/10"
          >
            <Download size={18} /> Export CSV
          </button>
        )}
      </header>

      <div className="bg-neutral-900/60 backdrop-blur-sm border border-white/5 rounded-[2.5rem] overflow-hidden shadow-2xl">
        <div className="p-6 md:p-8 border-b border-white/5 bg-white/5">
          <div className="relative max-w-md">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search orders by ID, event, or attendee..."
              className="w-full bg-neutral-950 border border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-500" size={48} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center text-neutral-500 text-sm">
            No orders found yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-neutral-500 text-xs font-bold uppercase tracking-widest bg-white/[0.02]">
                  <th className="px-6 py-5">Order ID</th>
                  {isManager && <th className="px-6 py-5">Attendee</th>}
                  <th className="px-6 py-5">Event & Tickets</th>
                  <th className="px-6 py-5">Date</th>
                  <th className="px-6 py-5">Amount</th>
                  <th className="px-6 py-5">Status</th>
                  <th className="px-6 py-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-6 py-5 font-mono text-neutral-400 font-bold text-xs">
                      {order.id.slice(0, 8)}...
                    </td>
                    {isManager && (
                      <td className="px-6 py-5">
                        <div className="font-bold text-white">
                          {order.attendee?.fullName || 'Attendee'}
                        </div>
                        <div className="text-xs text-neutral-500">
                          {order.attendee?.email}
                        </div>
                      </td>
                    )}
                    <td className="px-6 py-5">
                      <div className="font-bold text-white">
                        {order.event?.title}
                      </div>
                      <div className="text-xs text-neutral-400 mt-0.5">
                        {order.items
                          .map((i) => `${i.quantity}x ${i.ticketTier.name}`)
                          .join(', ')}
                      </div>
                    </td>
                    <td className="px-6 py-5 text-neutral-500 text-xs">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-5 font-black text-indigo-400">
                      ${Number(order.totalAmount).toFixed(2)}
                    </td>
                    <td className="px-6 py-5">
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${badgeStyle(
                          order.status,
                        )}`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-right">
                      {(order.status === 'PENDING' ||
                        order.status === 'COMPLETED') && (
                        <button
                          disabled={cancellingId === order.id}
                          onClick={() => handleCancelOrder(order.id)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg border border-red-500/20 disabled:opacity-50"
                        >
                          <XCircle size={13} /> Cancel
                        </button>
                      )}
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
