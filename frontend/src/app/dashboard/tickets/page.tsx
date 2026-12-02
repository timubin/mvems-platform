"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { Ticket, Plus, Trash2, Tag, Loader2 } from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';

interface EventOption {
  id: string;
  title: string;
  status: string;
}

interface TierRecord {
  id: string;
  name: string;
  price: number;
  capacity: number;
  soldCount: number;
  type: string;
  saleEnd: string;
}

interface CouponRecord {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  usesCount: number;
  maxUses: number;
  validUntil: string;
}

export default function ManageTicketsPage() {
  const [events, setEvents] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [tiers, setTiers] = useState<TierRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [tierForm, setTierForm] = useState({
    name: '',
    price: 0,
    capacity: 100,
    saleStart: new Date().toISOString().slice(0, 16),
    saleEnd: new Date(Date.now() + 90 * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 16),
  });

  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'PERCENTAGE',
    discountValue: 10,
    maxUses: 50,
    validUntil: new Date(Date.now() + 90 * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 16),
  });

  useEffect(() => {
    const loadEvents = async () => {
      try {
        const res = await apiClient.get<EventOption[]>('/events/my');
        setEvents(res.data);
        if (res.data.length > 0) setSelectedEventId(res.data[0].id);
      } catch {
        toast.error('Failed to load your events');
      } finally {
        setLoading(false);
      }
    };
    loadEvents();
  }, []);

  const loadTiersAndCoupons = useCallback(async () => {
    if (!selectedEventId) return;
    try {
      const [tiersRes, couponsRes] = await Promise.all([
        apiClient.get<TierRecord[]>(`/tickets/event/${selectedEventId}/manage`),
        apiClient.get<CouponRecord[]>(
          `/tickets/coupons/event/${selectedEventId}`,
        ),
      ]);
      setTiers(tiersRes.data);
      setCoupons(couponsRes.data);
    } catch {
      toast.error('Failed to load ticket tiers or coupons');
    }
  }, [selectedEventId]);

  useEffect(() => {
    loadTiersAndCoupons();
  }, [loadTiersAndCoupons]);

  const handleCreateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/tickets', {
        eventId: selectedEventId,
        name: tierForm.name,
        price: Number(tierForm.price),
        capacity: Number(tierForm.capacity),
        type: Number(tierForm.price) === 0 ? 'FREE' : 'PAID',
        saleStart: new Date(tierForm.saleStart).toISOString(),
        saleEnd: new Date(tierForm.saleEnd).toISOString(),
      });
      toast.success('Ticket tier created');
      setTierForm((prev) => ({ ...prev, name: '' }));
      await loadTiersAndCoupons();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Failed to create ticket tier';
      toast.error(msg);
    }
  };

  const handleDeleteTier = async (tierId: string) => {
    try {
      await apiClient.delete(`/tickets/${tierId}`);
      toast.success('Ticket tier deleted');
      await loadTiersAndCoupons();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Cannot delete ticket tier';
      toast.error(msg);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/tickets/coupons', {
        eventId: selectedEventId,
        code: couponForm.code,
        discountType: couponForm.discountType,
        discountValue: Number(couponForm.discountValue),
        maxUses: Number(couponForm.maxUses),
        validFrom: new Date().toISOString(),
        validUntil: new Date(couponForm.validUntil).toISOString(),
      });
      toast.success('Promo coupon created');
      setCouponForm((prev) => ({ ...prev, code: '' }));
      await loadTiersAndCoupons();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Failed to create coupon';
      toast.error(msg);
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
          <h1 className="text-4xl font-black tracking-tight text-white">
            Tickets & Promo Coupons
          </h1>
          <p className="text-neutral-400 mt-2 font-medium">
            Configure ticket tiers, pricing, capacities, and discount codes.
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
                {ev.title} ({ev.status})
              </option>
            ))}
          </select>
        )}
      </header>

      {events.length === 0 ? (
        <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-12 text-center text-neutral-400">
          Create an event first to add ticket tiers and coupons.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Ticket Tiers */}
          <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 space-y-6">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Ticket className="text-indigo-400" size={20} /> Ticket Tiers
            </h2>

            <form onSubmit={handleCreateTier} className="space-y-4">
              <input
                type="text"
                required
                placeholder="Tier name (e.g. VIP Pass)"
                value={tierForm.name}
                onChange={(e) =>
                  setTierForm({ ...tierForm, name: e.target.value })
                }
                className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-neutral-500 font-bold uppercase">
                    Price (USD, 0 = Free)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={tierForm.price}
                    onChange={(e) =>
                      setTierForm({
                        ...tierForm,
                        price: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full mt-1 bg-neutral-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-neutral-500 font-bold uppercase">
                    Capacity
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={tierForm.capacity}
                    onChange={(e) =>
                      setTierForm({
                        ...tierForm,
                        capacity: parseInt(e.target.value, 10) || 1,
                      })
                    }
                    className="w-full mt-1 bg-neutral-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
              >
                <Plus size={16} /> Add Ticket Tier
              </button>
            </form>

            <div className="space-y-3 pt-4 border-t border-white/5">
              {tiers.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-2xl bg-neutral-950/60 border border-white/5 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-white">{t.name}</div>
                    <div className="text-xs text-neutral-400">
                      {t.price === 0 ? 'FREE' : `$${t.price}`} • {t.soldCount}/
                      {t.capacity} sold
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteTier(t.id)}
                    className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Promo Coupons */}
          <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 space-y-6">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Tag className="text-emerald-400" size={20} /> Promo Coupons
            </h2>

            <form onSubmit={handleCreateCoupon} className="space-y-4">
              <input
                type="text"
                required
                placeholder="Coupon Code (e.g. LAUNCH25)"
                value={couponForm.code}
                onChange={(e) =>
                  setCouponForm({
                    ...couponForm,
                    code: e.target.value.toUpperCase(),
                  })
                }
                className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white uppercase font-mono"
              />
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={couponForm.discountType}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      discountType: e.target.value,
                    })
                  }
                  className="bg-neutral-950 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white font-bold"
                >
                  <option value="PERCENTAGE">% Off</option>
                  <option value="FIXED_AMOUNT">$ Fixed</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={couponForm.discountValue}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      discountValue: parseFloat(e.target.value) || 1,
                    })
                  }
                  placeholder="Value"
                  className="bg-neutral-950 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={couponForm.maxUses}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      maxUses: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  placeholder="Max Uses"
                  className="bg-neutral-950 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
              >
                <Plus size={16} /> Create Coupon
              </button>
            </form>

            <div className="space-y-3 pt-4 border-t border-white/5">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl bg-neutral-950/60 border border-white/5 flex items-center justify-between"
                >
                  <div>
                    <div className="font-mono font-bold text-emerald-400">
                      {c.code}
                    </div>
                    <div className="text-xs text-neutral-400">
                      {c.discountType === 'PERCENTAGE'
                        ? `${c.discountValue}% OFF`
                        : `$${c.discountValue} OFF`}{' '}
                      • {c.usesCount}/{c.maxUses || '∞'} used
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
