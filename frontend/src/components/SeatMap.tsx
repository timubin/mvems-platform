"use client";

import React from 'react';
import { Accessibility, Users, Wifi, WifiOff } from 'lucide-react';

export interface VenueSeat {
  id: string;
  eventId: string;
  tierId?: string | null;
  section?: string | null;
  row?: string | null;
  number: string;
  status: 'AVAILABLE' | 'LOCKED' | 'RESERVED' | 'BOOKED';
  isAccessible: boolean;
  lockedByMe?: boolean;
  ticketTier?: {
    id: string;
    name: string;
    price: number;
  } | null;
}

interface SeatMapProps {
  seats: VenueSeat[];
  selectedSeatIds: string[];
  onToggleSeat?: (seat: VenueSeat) => void;
  readOnly?: boolean;
  connected?: boolean;
  viewers?: number;
  busySeatId?: string | null;
}

export function SeatMap({
  seats,
  selectedSeatIds,
  onToggleSeat,
  readOnly = false,
  connected = false,
  viewers = 0,
  busySeatId = null,
}: SeatMapProps) {
  const rowsMap = seats.reduce<Record<string, VenueSeat[]>>((acc, seat) => {
    const rowKey = `${seat.section || 'Main'} - Row ${seat.row || '1'}`;
    if (!acc[rowKey]) acc[rowKey] = [];
    acc[rowKey].push(seat);
    return acc;
  }, {});

  const seatStyle = (seat: VenueSeat, isSelectedByMe: boolean) => {
    if (seat.status === 'BOOKED') {
      return 'bg-neutral-800/80 border-neutral-700 text-neutral-600 cursor-not-allowed';
    }
    if (seat.status === 'RESERVED') {
      return 'bg-purple-500/20 border-purple-500/40 text-purple-300 cursor-not-allowed';
    }
    if (isSelectedByMe || seat.lockedByMe) {
      return 'bg-cyan-500 border-cyan-300 text-black font-black shadow-[0_0_15px_rgba(6,182,212,0.45)]';
    }
    if (seat.status === 'LOCKED') {
      return 'bg-amber-500/20 border-amber-500/50 text-amber-300 cursor-not-allowed animate-pulse';
    }
    return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 hover:border-emerald-400';
  };

  return (
    <div className="bg-neutral-950/70 border border-white/10 rounded-3xl p-6 space-y-6">
      {/* Live Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/5">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
              connected
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
            }`}
          >
            {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
            {connected ? 'Live Sync Active' : 'Polling Fallback'}
          </span>
          {viewers > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs text-neutral-400">
              <Users size={13} className="text-indigo-400" /> {viewers} viewing
            </span>
          )}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-3 text-[11px] text-neutral-400">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-500/30 border border-emerald-400 inline-block" />
            Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-cyan-500 inline-block" />
            Your Lock
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-amber-500/30 border border-amber-400 inline-block" />
            Locked (5m)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-neutral-800 border border-neutral-700 inline-block" />
            Booked
          </span>
        </div>
      </div>

      {/* Stage Banner */}
      <div className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500/20 via-cyan-500/20 to-indigo-500/20 border border-white/10 text-center text-[11px] font-black uppercase tracking-[0.35em] text-indigo-300">
        MAIN STAGE
      </div>

      {/* Seat Rows */}
      <div className="space-y-4 overflow-x-auto pb-2">
        {Object.entries(rowsMap).map(([rowLabel, rowSeats]) => (
          <div key={rowLabel} className="flex items-center gap-4 min-w-max">
            <div className="w-28 text-xs font-bold text-neutral-400 shrink-0">
              {rowLabel}
            </div>
            <div className="flex gap-2">
              {rowSeats.map((seat) => {
                const isSelectedByMe =
                  selectedSeatIds.includes(seat.id) || !!seat.lockedByMe;
                const isBusy = busySeatId === seat.id;
                const disabled =
                  readOnly ||
                  isBusy ||
                  seat.status === 'BOOKED' ||
                  seat.status === 'RESERVED' ||
                  (seat.status === 'LOCKED' && !isSelectedByMe);

                return (
                  <button
                    key={seat.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleSeat?.(seat)}
                    title={`${seat.number} (${seat.ticketTier?.name || 'General'} - $${seat.ticketTier?.price ?? 0}) [${seat.status}]`}
                    className={`w-11 h-11 rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-all ${seatStyle(
                      seat,
                      isSelectedByMe,
                    )} ${!disabled ? 'cursor-pointer hover:scale-105' : ''}`}
                  >
                    <span>{seat.number}</span>
                    {seat.isAccessible && (
                      <Accessibility size={10} className="opacity-80" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
