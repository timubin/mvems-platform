"use client";

import React, { useEffect, useState, useCallback, Suspense } from 'react';
import {
  CreditCard,
  Lock,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Tag,
  Clock,
  AlertTriangle,
  Globe,
  Minus,
  Plus,
  Armchair,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import apiClient from '@/lib/api-client';
import { useAuth } from '@/context/AuthContext';
import { useEventSocket } from '@/hooks/useEventSocket';
import { SeatMap, VenueSeat } from '@/components/SeatMap';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';
import { loadStripe } from '@stripe/stripe-js';
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from '@stripe/react-stripe-js';

const stripePublishableKey =
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
const stripePromise = stripePublishableKey
  ? loadStripe(stripePublishableKey)
  : null;

interface TicketTier {
  id: string;
  name: string;
  description?: string;
  price: number;
  earlyBirdPrice?: number | null;
  earlyBirdUntil?: string | null;
  capacity: number;
  soldCount: number;
  minPerOrder: number;
  maxPerOrder: number;
  type: string;
}

interface CheckoutEvent {
  id: string;
  title: string;
  slug: string;
  coverImage?: string;
  venueName?: string;
  startDatetime: string;
  tickets: TicketTier[];
}

interface CreatedOrder {
  id: string;
  status: string;
  subtotal: number;
  discountAmount: number;
  serviceFee: number;
  taxAmount: number;
  totalAmount: number;
  expiresAt: string;
}

interface GatewayConfig {
  stripeEnabled: boolean;
  sslcommerzEnabled: boolean;
}

function StripeCheckoutForm({
  orderId,
  amount,
}: {
  orderId: string;
  amount: number;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [paying, setPaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setPaying(true);
    setErrorMsg('');

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/checkout/success?orderId=${encodeURIComponent(orderId)}`,
      },
    });

    if (error) {
      setErrorMsg(error.message || 'Payment failed');
      setPaying(false);
    }
  };

  return (
    <form onSubmit={handleConfirm} className="space-y-6">
      <PaymentElement />
      {errorMsg && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs p-3 rounded-xl">
          {errorMsg}
        </div>
      )}
      <button
        type="submit"
        disabled={!stripe || paying}
        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-4 rounded-2xl font-black text-base flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {paying ? (
          <Loader2 className="animate-spin" size={20} />
        ) : (
          <>
            <Lock size={18} /> Pay ${amount.toFixed(2)} Now
          </>
        )}
      </button>
    </form>
  );
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const eventIdParam = searchParams.get('eventId');
  const tierIdParam = searchParams.get('tierId');
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [event, setEvent] = useState<CheckoutEvent | null>(null);
  const [seats, setSeats] = useState<VenueSeat[]>([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [busySeatId, setBusySeatId] = useState<string | null>(null);

  const [selectedTierId, setSelectedTierId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [gatewayConfig, setGatewayConfig] = useState<GatewayConfig>({
    stripeEnabled: false,
    sslcommerzEnabled: false,
  });
  const [createdOrder, setCreatedOrder] = useState<CreatedOrder | null>(null);
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(
    null,
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchSeats = useCallback(async (eventId: string) => {
    try {
      const seatRes = await apiClient.get<VenueSeat[]>(`/seats/event/${eventId}`);
      setSeats(seatRes.data);
      const alreadyLockedByMe = seatRes.data
        .filter((s) => s.lockedByMe)
        .map((s) => s.id);
      if (alreadyLockedByMe.length > 0) {
        setSelectedSeatIds(alreadyLockedByMe);
        setQuantity(alreadyLockedByMe.length);
      }
    } catch {
      // No seats configured
    }
  }, []);

  const fetchEventAndConfig = useCallback(async () => {
    try {
      const [cfgRes, evRes] = await Promise.all([
        apiClient.get<GatewayConfig>('/payment/config'),
        eventIdParam
          ? apiClient.get<CheckoutEvent>(`/events/id/${eventIdParam}`)
          : apiClient.get<CheckoutEvent[]>('/events').then((r) => ({
              data: r.data[0],
            })),
      ]);

      setGatewayConfig(cfgRes.data);
      if (evRes.data) {
        setEvent(evRes.data);
        const tiers = evRes.data.tickets || [];
        const initialTier =
          tiers.find((t) => t.id === tierIdParam) || tiers[0];
        if (initialTier) {
          setSelectedTierId(initialTier.id);
          setQuantity(initialTier.minPerOrder || 1);
        }
        await fetchSeats(evRes.data.id);
      }
    } catch (error) {
      console.error('Error loading checkout:', error);
      toast.error('Failed to load event checkout details');
    } finally {
      setLoading(false);
    }
  }, [eventIdParam, tierIdParam, fetchSeats]);

  useEffect(() => {
    fetchEventAndConfig();
  }, [fetchEventAndConfig]);

  const { connected, viewers } = useEventSocket({
    eventId: event?.id,
    onSeatChange: (evt) => {
      setSeats((prev) =>
        prev.map((s) => {
          if (s.id !== evt.seatId) return s;
          const lockedByMe =
            evt.status === 'LOCKED' &&
            !!user &&
            evt.lockedByUserId === user.id;
          return {
            ...s,
            status: evt.status,
            lockedByMe,
          };
        }),
      );
      if (evt.status === 'AVAILABLE' || evt.status === 'BOOKED') {
        setSelectedSeatIds((prev) => prev.filter((id) => id !== evt.seatId));
      }
    },
    onOrderStatus: (evt) => {
      if (createdOrder && evt.orderId === createdOrder.id) {
        if (evt.status === 'COMPLETED') {
          router.push(`/checkout/success?orderId=${evt.orderId}`);
        } else if (evt.status === 'EXPIRED') {
          toast.error('Your order reservation expired.');
          setCreatedOrder(null);
        }
      }
    },
    onFallbackPoll: () => {
      if (event?.id) fetchSeats(event.id);
    },
  });

  useEffect(() => {
    if (!createdOrder?.expiresAt) return;
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor(
          (new Date(createdOrder.expiresAt).getTime() - Date.now()) / 1000,
        ),
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [createdOrder]);

  const handleToggleSeat = async (seat: VenueSeat) => {
    if (!event) return;
    if (!user) {
      toast.error('Please sign in first to lock a seat');
      router.push('/login');
      return;
    }

    const isMine = selectedSeatIds.includes(seat.id) || !!seat.lockedByMe;
    setBusySeatId(seat.id);

    try {
      if (isMine) {
        await apiClient.delete(`/seats/${seat.id}/lock`, {
          data: { eventId: event.id },
        });
        const nextIds = selectedSeatIds.filter((id) => id !== seat.id);
        setSelectedSeatIds(nextIds);
        setSeats((prev) =>
          prev.map((s) =>
            s.id === seat.id ? { ...s, status: 'AVAILABLE', lockedByMe: false } : s,
          ),
        );
        if (nextIds.length > 0) setQuantity(nextIds.length);
      } else {
        await apiClient.post(`/seats/${seat.id}/lock`, {
          eventId: event.id,
        });
        const nextIds = [...selectedSeatIds, seat.id];
        setSelectedSeatIds(nextIds);
        setSeats((prev) =>
          prev.map((s) =>
            s.id === seat.id ? { ...s, status: 'LOCKED', lockedByMe: true } : s,
          ),
        );
        setQuantity(nextIds.length);
        if (seat.ticketTier?.id) {
          setSelectedTierId(seat.ticketTier.id);
        }
        toast.success(`Seat ${seat.number} locked for 5 minutes`);
      }
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Seat unavailable';
      toast.error(msg);
      await fetchSeats(event.id);
    } finally {
      setBusySeatId(null);
    }
  };

  const selectedTier = event?.tickets?.find((t) => t.id === selectedTierId);
  const getEffectivePrice = (tier?: TicketTier) => {
    if (!tier) return 0;
    if (
      tier.earlyBirdPrice !== null &&
      tier.earlyBirdPrice !== undefined &&
      tier.earlyBirdUntil &&
      new Date() < new Date(tier.earlyBirdUntil)
    ) {
      return Number(tier.earlyBirdPrice);
    }
    return Number(tier.price);
  };

  const unitPrice = getEffectivePrice(selectedTier);
  const subtotal = Number((unitPrice * quantity).toFixed(2));
  const discountAmount = appliedCoupon
    ? Math.min(subtotal, appliedCoupon.discountAmount)
    : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const serviceFee =
    discountedSubtotal === 0 ? 0 : Number((subtotal * 0.05).toFixed(2));
  const taxAmount =
    discountedSubtotal === 0
      ? 0
      : Number((discountedSubtotal * 0.15).toFixed(2));
  const totalDue = Number(
    (discountedSubtotal + serviceFee + taxAmount).toFixed(2),
  );

  const handleApplyCoupon = async () => {
    if (!user) {
      toast.error('Please sign in to apply a promo code');
      router.push('/login');
      return;
    }
    if (!event || !couponInput.trim()) return;

    setValidatingCoupon(true);
    try {
      const res = await apiClient.post<{
        code: string;
        discountAmount: number;
      }>('/tickets/coupons/validate', {
        code: couponInput.trim(),
        eventId: event.id,
        subtotal,
      });
      setAppliedCoupon(res.data);
      toast.success(`Coupon ${res.data.code} applied!`);
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Invalid coupon code';
      toast.error(msg);
      setAppliedCoupon(null);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleCreateOrder = async () => {
    if (!user) {
      toast.error('Please sign in first to complete your booking');
      router.push('/login');
      return;
    }
    if (!event || !selectedTier) return;

    if (selectedSeatIds.length > 0 && selectedSeatIds.length !== quantity) {
      toast.error(
        `Please select ${quantity} seat(s) or adjust ticket quantity to match your ${selectedSeatIds.length} locked seat(s).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post<CreatedOrder>('/orders', {
        eventId: event.id,
        items: [{ tierId: selectedTier.id, quantity }],
        seatIds: selectedSeatIds.length > 0 ? selectedSeatIds : undefined,
        couponCode: appliedCoupon?.code || undefined,
      });

      const order = res.data;
      if (order.status === 'COMPLETED' || Number(order.totalAmount) === 0) {
        toast.success('Tickets confirmed!');
        router.push(`/checkout/success?orderId=${order.id}`);
        return;
      }

      setCreatedOrder(order);
      toast.success('Order reserved for 10 minutes! Select a payment method.');
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Failed to create order';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartStripe = async () => {
    if (!createdOrder) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post<{ clientSecret: string }>(
        '/payment/intent',
        { orderId: createdOrder.id },
      );
      setStripeClientSecret(res.data.clientSecret);
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not initialize Stripe payment';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartSslCommerz = async () => {
    if (!createdOrder) return;
    setSubmitting(true);
    try {
      const res = await apiClient.post<{ gatewayUrl: string }>(
        '/payment/sslcommerz/init',
        { orderId: createdOrder.id },
      );
      window.location.href = res.data.gatewayUrl;
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not initialize SSLCommerz payment';
      toast.error(msg);
      setSubmitting(false);
    }
  };

  if (loading || authLoading) {
    return (
      <div className="h-screen bg-neutral-950 flex items-center justify-center">
        <Loader2 className="animate-spin text-indigo-500" size={48} />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white flex flex-col items-center justify-center p-6">
        <p className="text-neutral-400 mb-4">Event not found.</p>
        <Link
          href="/events"
          className="bg-indigo-600 px-6 py-3 rounded-xl font-bold text-sm"
        >
          Browse Events
        </Link>
      </div>
    );
  }

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-indigo-500/30 p-6 md:p-12 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-indigo-600/10 blur-[150px] rounded-full pointer-events-none" />

      <div className="max-w-6xl mx-auto relative z-10">
        <Link
          href={`/events/${event.slug}`}
          className="text-indigo-400 hover:text-indigo-300 text-sm font-bold mb-8 inline-flex items-center gap-2 transition-all"
        >
          <ArrowRight size={16} className="rotate-180" /> Back to Event
        </Link>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <h1 className="text-4xl font-black tracking-tight">Secure Checkout</h1>
          {createdOrder && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold">
              <Clock size={14} /> Order expires in {mins}:
              {secs.toString().padStart(2, '0')}
            </div>
          )}
        </div>

        {!user && (
          <div className="mb-8 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p className="text-sm text-indigo-200">
              Sign in with your account to lock seats in real time and complete your booking.
            </p>
            <Link
              href="/login"
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold shrink-0"
            >
              Sign In to Continue
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-8">
            {/* Step 1: Ticket Selection */}
            <div className="bg-neutral-900/60 border border-white/5 rounded-[2.5rem] p-8 md:p-10 backdrop-blur-xl shadow-2xl space-y-6">
              <h2 className="text-xl font-bold text-white flex items-center gap-3">
                <div className="w-8 h-8 bg-indigo-600/20 text-indigo-400 rounded-lg flex items-center justify-center text-xs font-black">
                  01
                </div>
                Select Ticket Tier & Quantity
              </h2>

              <div className="space-y-3">
                {event.tickets.map((tier) => {
                  const remaining = Math.max(0, tier.capacity - tier.soldCount);
                  const active = tier.id === selectedTierId;
                  const price = getEffectivePrice(tier);
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      disabled={!!createdOrder || remaining === 0}
                      onClick={() => {
                        setSelectedTierId(tier.id);
                        if (selectedSeatIds.length === 0) {
                          setQuantity(tier.minPerOrder || 1);
                        }
                        setAppliedCoupon(null);
                      }}
                      className={`w-full text-left p-5 rounded-2xl border transition-all flex items-center justify-between ${
                        active
                          ? 'bg-indigo-600/15 border-indigo-500 text-white'
                          : 'bg-neutral-950/60 border-white/10 text-neutral-300 hover:border-white/25'
                      } disabled:opacity-50`}
                    >
                      <div>
                        <div className="font-bold">{tier.name}</div>
                        <div className="text-xs text-neutral-500 mt-0.5">
                          {remaining} remaining
                        </div>
                      </div>
                      <div className="text-lg font-black text-indigo-400">
                        {price === 0 ? 'FREE' : `$${price.toFixed(2)}`}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedTier && (
                <div className="flex items-center justify-between pt-4 border-t border-white/5">
                  <span className="text-sm font-bold text-neutral-300">
                    Quantity
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={
                        !!createdOrder ||
                        quantity <= (selectedTier.minPerOrder || 1)
                      }
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center disabled:opacity-40"
                    >
                      <Minus size={16} />
                    </button>
                    <span className="w-8 text-center font-black text-lg">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={
                        !!createdOrder ||
                        quantity >=
                          Math.min(
                            selectedTier.maxPerOrder || 10,
                            selectedTier.capacity - selectedTier.soldCount,
                          )
                      }
                      onClick={() => setQuantity((q) => q + 1)}
                      className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center disabled:opacity-40"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Real-Time Seat Map */}
            {seats.length > 0 && (
              <div className="bg-neutral-900/60 border border-white/5 rounded-[2.5rem] p-8 md:p-10 backdrop-blur-xl shadow-2xl space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold text-white flex items-center gap-3">
                    <div className="w-8 h-8 bg-cyan-600/20 text-cyan-400 rounded-lg flex items-center justify-center">
                      <Armchair size={16} />
                    </div>
                    Real-Time Seat Selection (5m Redis Lock)
                  </h2>
                  {selectedSeatIds.length > 0 && (
                    <span className="text-xs font-bold text-cyan-400">
                      {selectedSeatIds.length} seat(s) locked
                    </span>
                  )}
                </div>

                <SeatMap
                  seats={seats}
                  selectedSeatIds={selectedSeatIds}
                  onToggleSeat={handleToggleSeat}
                  readOnly={!!createdOrder}
                  connected={connected}
                  viewers={viewers}
                  busySeatId={busySeatId}
                />
              </div>
            )}

            {/* Step 2: Payment Gateway */}
            {createdOrder && (
              <div className="bg-neutral-900/60 border border-white/5 rounded-[2.5rem] p-8 md:p-10 backdrop-blur-xl shadow-2xl space-y-6">
                <h2 className="text-xl font-bold flex items-center gap-3 text-white">
                  <div className="w-8 h-8 bg-emerald-600/20 text-emerald-400 rounded-lg flex items-center justify-center text-xs font-black">
                    02
                  </div>
                  Complete Payment (Order #{createdOrder.id.slice(0, 8)})
                </h2>

                {stripeClientSecret && stripePromise ? (
                  <Elements
                    stripe={stripePromise}
                    options={{
                      clientSecret: stripeClientSecret,
                      appearance: { theme: 'night' },
                    }}
                  >
                    <StripeCheckoutForm
                      orderId={createdOrder.id}
                      amount={Number(createdOrder.totalAmount)}
                    />
                  </Elements>
                ) : (
                  <div className="space-y-4">
                    {!gatewayConfig.stripeEnabled &&
                      !gatewayConfig.sslcommerzEnabled && (
                        <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-5 flex gap-3 items-start text-xs text-amber-200 leading-relaxed">
                          <AlertTriangle
                            size={18}
                            className="text-amber-400 shrink-0 mt-0.5"
                          />
                          <div>
                            <p className="font-bold text-amber-300 mb-1">
                              Payment Gateway Keys Required for Live Card/MFS Charge
                            </p>
                            <p>
                              Your order and locked seats are reserved in PostgreSQL as{' '}
                              <strong>PENDING</strong>. Configure{' '}
                              <code>STRIPE_SECRET_KEY</code> /{' '}
                              <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> or{' '}
                              <code>SSLCOMMERZ_STORE_ID</code> to charge paid
                              orders, or test instant confirmation with a{' '}
                              <strong>FREE</strong> tier.
                            </p>
                          </div>
                        </div>
                      )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        disabled={
                          submitting ||
                          !gatewayConfig.stripeEnabled ||
                          !stripePromise
                        }
                        onClick={handleStartStripe}
                        className="p-5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/5 disabled:text-neutral-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                      >
                        <CreditCard size={18} /> Pay with Stripe (Card)
                      </button>

                      <button
                        type="button"
                        disabled={submitting || !gatewayConfig.sslcommerzEnabled}
                        onClick={handleStartSslCommerz}
                        className="p-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-white/5 disabled:text-neutral-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all"
                      >
                        <Globe size={18} /> Pay with SSLCommerz (BD)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Order Summary Sidebar */}
          <div className="lg:col-span-5">
            <div className="bg-neutral-900/40 border border-white/5 rounded-[2.5rem] p-8 backdrop-blur-xl sticky top-8 shadow-2xl">
              <h2 className="text-xl font-bold mb-6 text-white">Order Summary</h2>

              <div className="flex gap-5 pb-6 border-b border-white/5">
                <div className="w-20 h-20 rounded-2xl overflow-hidden flex-shrink-0 border border-white/10">
                  <img
                    src={
                      event.coverImage ||
                      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=400&q=80'
                    }
                    alt={event.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h3 className="font-bold text-white text-lg leading-tight mb-1">
                    {event.title}
                  </h3>
                  <p className="text-xs text-neutral-400">
                    {event.venueName || 'Online Event'}
                  </p>
                </div>
              </div>

              <div className="py-6 space-y-4 border-b border-white/5">
                <div className="flex justify-between items-center text-sm font-bold">
                  <span className="text-neutral-400">
                    {selectedTier?.name || 'Ticket'} x {quantity}
                  </span>
                  <span className="text-white">${subtotal.toFixed(2)}</span>
                </div>

                {selectedSeatIds.length > 0 && (
                  <div className="text-xs text-cyan-400 font-semibold">
                    Locked Seats:{' '}
                    {seats
                      .filter((s) => selectedSeatIds.includes(s.id))
                      .map((s) => s.number)
                      .join(', ')}
                  </div>
                )}

                {!createdOrder && (
                  <div className="pt-2 flex gap-2">
                    <div className="relative flex-1">
                      <Tag
                        size={14}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500"
                      />
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="Promo code (e.g. EARLY20)"
                        className="w-full bg-neutral-950 border border-white/10 rounded-xl py-2.5 pl-9 pr-3 text-sm text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={validatingCoupon || !couponInput.trim()}
                      onClick={handleApplyCoupon}
                      className="bg-white/5 hover:bg-white/10 text-white px-4 rounded-xl text-xs font-black uppercase tracking-widest border border-white/10 disabled:opacity-40"
                    >
                      {validatingCoupon ? '...' : 'Apply'}
                    </button>
                  </div>
                )}
              </div>

              <div className="py-6 space-y-3 text-sm">
                <div className="flex justify-between font-bold">
                  <span className="text-neutral-500">Subtotal</span>
                  <span className="text-white">${subtotal.toFixed(2)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between font-bold text-emerald-400">
                    <span>Discount ({appliedCoupon?.code})</span>
                    <span>-${discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold">
                  <span className="text-neutral-500">Service Fee (5%)</span>
                  <span className="text-white">${serviceFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span className="text-neutral-500">Tax (15%)</span>
                  <span className="text-white">${taxAmount.toFixed(2)}</span>
                </div>
              </div>

              <div className="pt-4 mb-8 border-t border-white/5">
                <div className="flex justify-between items-end">
                  <span className="text-lg font-bold text-neutral-300">
                    Total Due
                  </span>
                  <span className="text-4xl font-black text-indigo-400 tracking-tighter">
                    ${totalDue.toFixed(2)}
                  </span>
                </div>
              </div>

              {!createdOrder && (
                <button
                  type="button"
                  onClick={handleCreateOrder}
                  disabled={submitting || !selectedTier}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-4 rounded-2xl font-black text-base shadow-[0_0_40px_rgba(79,70,229,0.3)] flex items-center justify-center gap-3 transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="animate-spin" size={22} />
                  ) : totalDue === 0 ? (
                    <>
                      <CheckCircle2 size={20} /> Claim Free Ticket
                    </>
                  ) : (
                    <>
                      <Lock size={18} /> Proceed to Payment (${totalDue.toFixed(2)})
                    </>
                  )}
                </button>
              )}

              <div className="mt-5 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-neutral-600">
                <CheckCircle2 size={12} className="text-emerald-500" /> Redis SETNX Anti-Double-Booking Active
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen bg-neutral-950 flex items-center justify-center">
          <Loader2 className="animate-spin text-indigo-500" size={48} />
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
