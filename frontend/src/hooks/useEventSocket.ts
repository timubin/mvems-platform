"use client";

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

function getSocketBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    return window.location.origin;
  }
  return 'http://localhost:3001';
}

export interface SeatStatusEvent {
  eventId: string;
  seatId: string;
  status: 'AVAILABLE' | 'LOCKED' | 'BOOKED';
  lockedByUserId?: string;
}

export interface TicketCountEvent {
  eventId: string;
  tierId: string;
  remaining: number;
}

export interface CheckInFeedEvent {
  eventId: string;
  ticketId: string;
  ticketCode: string;
  attendeeName: string;
  tierName: string;
  checkedInAt: string;
  checkedInCount: number;
  totalIssued: number;
}

interface UseEventSocketOptions {
  eventId?: string;
  onSeatChange?: (evt: SeatStatusEvent) => void;
  onTicketCountUpdate?: (evt: TicketCountEvent) => void;
  onCheckInUpdate?: (evt: CheckInFeedEvent) => void;
  onDashboardUpdate?: () => void;
  onOrderStatus?: (evt: { orderId: string; status: string }) => void;
  onFallbackPoll?: () => void;
}

export function useEventSocket({
  eventId,
  onSeatChange,
  onTicketCountUpdate,
  onCheckInUpdate,
  onDashboardUpdate,
  onOrderStatus,
  onFallbackPoll,
}: UseEventSocketOptions) {
  const [connected, setConnected] = useState(false);
  const [viewers, setViewers] = useState(0);
  const socketRef = useRef<Socket | null>(null);

  const callbacksRef = useRef({
    onSeatChange,
    onTicketCountUpdate,
    onCheckInUpdate,
    onDashboardUpdate,
    onOrderStatus,
    onFallbackPoll,
  });

  useEffect(() => {
    callbacksRef.current = {
      onSeatChange,
      onTicketCountUpdate,
      onCheckInUpdate,
      onDashboardUpdate,
      onOrderStatus,
      onFallbackPoll,
    };
  }, [
    onSeatChange,
    onTicketCountUpdate,
    onCheckInUpdate,
    onDashboardUpdate,
    onOrderStatus,
    onFallbackPoll,
  ]);

  useEffect(() => {
    if (!eventId) return;

    const token =
      typeof window !== 'undefined' ? localStorage.getItem('token') : null;

    const socket = io(getSocketBaseUrl(), {
      transports: ['websocket', 'polling'],
      auth: token ? { token } : undefined,
      withCredentials: true,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join:event_room', { eventId });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('presence:update', (data: { eventId: string; viewers: number }) => {
      if (data.eventId === eventId) {
        setViewers(data.viewers);
      }
    });

    const handleSeat = (data: SeatStatusEvent) => {
      if (data.eventId === eventId) {
        callbacksRef.current.onSeatChange?.(data);
      }
    };

    socket.on('seat:locked', handleSeat);
    socket.on('seat:released', handleSeat);
    socket.on('seat:booked', handleSeat);

    socket.on('ticket:count_update', (data: TicketCountEvent) => {
      if (data.eventId === eventId) {
        callbacksRef.current.onTicketCountUpdate?.(data);
      }
    });

    socket.on('checkin:update', (data: CheckInFeedEvent) => {
      if (data.eventId === eventId) {
        callbacksRef.current.onCheckInUpdate?.(data);
      }
    });

    socket.on('dashboard:update', (data: { eventId: string }) => {
      if (data.eventId === eventId) {
        callbacksRef.current.onDashboardUpdate?.();
      }
    });

    socket.on('order:status', (data: { orderId: string; status: string }) => {
      callbacksRef.current.onOrderStatus?.(data);
    });

    // RT-07: Graceful polling fallback (5s) if WebSocket is disconnected
    const pollInterval = setInterval(() => {
      if (!socket.connected) {
        callbacksRef.current.onFallbackPoll?.();
      }
    }, 5000);

    return () => {
      clearInterval(pollInterval);
      if (socket.connected) {
        socket.emit('leave:event_room', { eventId });
      }
      socket.disconnect();
      socketRef.current = null;
    };
  }, [eventId]);

  return { connected, viewers };
}
