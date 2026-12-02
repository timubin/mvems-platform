"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Trash2, Loader2, Users } from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';

interface MyEventOption {
  id: string;
  title: string;
  status: string;
}

interface StaffAssignment {
  id: string;
  assignedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
}

export default function StaffManagementPage() {
  const [events, setEvents] = useState<MyEventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [staffList, setStaffList] = useState<StaffAssignment[]>([]);
  const [email, setEmail] = useState('');
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    const loadEvents = async () => {
      try {
        const res = await apiClient.get<MyEventOption[]>('/events/my');
        setEvents(res.data);
        if (res.data.length > 0) {
          setSelectedEventId(res.data[0].id);
        }
      } catch {
        toast.error('Failed to load your events');
      } finally {
        setLoadingEvents(false);
      }
    };
    loadEvents();
  }, []);

  const loadStaff = useCallback(async () => {
    if (!selectedEventId) return;
    setLoadingStaff(true);
    try {
      const res = await apiClient.get<StaffAssignment[]>(
        `/users/staff/event/${selectedEventId}`,
      );
      setStaffList(res.data);
    } catch {
      toast.error('Failed to load event staff');
    } finally {
      setLoadingStaff(false);
    }
  }, [selectedEventId]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !email.trim()) return;

    setAssigning(true);
    try {
      await apiClient.post('/users/staff/assign', {
        eventId: selectedEventId,
        email: email.trim(),
      });
      toast.success('Staff member assigned to event');
      setEmail('');
      await loadStaff();
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Failed to assign staff';
      toast.error(message);
    } finally {
      setAssigning(false);
    }
  };

  const handleRemove = async (userId: string) => {
    try {
      await apiClient.delete(`/users/staff/${selectedEventId}/${userId}`);
      setStaffList((prev) => prev.filter((s) => s.user.id !== userId));
      toast.success('Staff removed');
    } catch {
      toast.error('Failed to remove staff');
    }
  };

  if (loadingEvents) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="animate-spin text-indigo-500" size={44} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-4xl font-black tracking-tight text-white">
          Event Staff Team
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Assign registered users as Staff/Moderators for check-in operations on your events.
        </p>
      </header>

      {events.length === 0 ? (
        <div className="bg-neutral-900/50 border border-white/5 rounded-3xl p-12 text-center text-neutral-400">
          Create an event first before assigning staff members.
        </div>
      ) : (
        <>
          <div className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                  Select Event
                </label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-white font-semibold"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.status})
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleAssign} className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                  Assign Staff by User Email
                </label>
                <div className="flex gap-3">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@mvems.com"
                    className="flex-1 bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-white text-sm"
                  />
                  <button
                    type="submit"
                    disabled={assigning}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-3 rounded-xl font-bold text-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {assigning ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : (
                      <UserPlus size={16} />
                    )}
                    Assign
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="bg-neutral-900/60 border border-white/5 rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex items-center gap-2 font-bold text-white">
              <Users size={18} className="text-indigo-400" /> Assigned Staff ({staffList.length})
            </div>

            {loadingStaff ? (
              <div className="flex justify-center py-12">
                <Loader2 className="animate-spin text-indigo-500" size={32} />
              </div>
            ) : staffList.length === 0 ? (
              <div className="p-10 text-center text-neutral-500 text-sm">
                No staff assigned to this event yet.
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {staffList.map((item) => (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-white">{item.user.fullName}</div>
                      <div className="text-xs text-neutral-400">
                        {item.user.email} • {item.user.role}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemove(item.user.id)}
                      className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
