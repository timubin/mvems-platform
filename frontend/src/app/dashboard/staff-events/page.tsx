"use client";

import React, { useEffect, useState } from 'react';
import { Calendar, MapPin, QrCode, Loader2 } from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';

interface StaffAssignedEvent {
  assignmentId: string;
  assignedAt: string;
  event: {
    id: string;
    title: string;
    slug: string;
    status: string;
    venueName?: string;
    startDatetime: string;
    organizer?: {
      fullName: string;
      businessName?: string | null;
    };
  };
}

export default function StaffAssignedEventsPage() {
  const [assignments, setAssignments] = useState<StaffAssignedEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiClient.get<StaffAssignedEvent[]>(
          '/users/staff/my-events',
        );
        setAssignments(res.data);
      } catch {
        toast.error('Failed to load assigned events');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">
          <QrCode size={14} /> Staff Operations
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white">
          My Assigned Events
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Events you are authorized to moderate and manage check-ins for.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="animate-spin text-indigo-500" size={44} />
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-16 text-center text-neutral-400">
          You have not been assigned to any events yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {assignments.map((item) => (
            <div
              key={item.assignmentId}
              className="bg-neutral-900/60 border border-white/5 rounded-3xl p-7 space-y-4"
            >
              <div className="flex justify-between items-start">
                <h3 className="text-xl font-bold text-white">{item.event.title}</h3>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  {item.event.status}
                </span>
              </div>
              <div className="space-y-2 text-xs text-neutral-400">
                <div className="flex items-center gap-2">
                  <Calendar size={14} className="text-indigo-400" />
                  {new Date(item.event.startDatetime).toLocaleString()}
                </div>
                <div className="flex items-center gap-2">
                  <MapPin size={14} className="text-cyan-400" />
                  {item.event.venueName || 'Online'}
                </div>
              </div>
              <div className="pt-3 border-t border-white/5 text-xs text-neutral-500">
                Organizer:{' '}
                <span className="text-neutral-300 font-semibold">
                  {item.event.organizer?.businessName ||
                    item.event.organizer?.fullName ||
                    'MVEMS Organizer'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
