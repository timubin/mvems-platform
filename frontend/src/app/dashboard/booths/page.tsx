"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Store,
  Plus,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';

interface EventOption {
  id: string;
  title: string;
}

interface BoothRecord {
  id: string;
  eventId: string;
  name: string;
  description?: string | null;
  rentalFee: number;
  isAssigned: boolean;
  event: { id: string; title: string };
  vendor?: { fullName: string; businessName?: string | null; email: string } | null;
}

interface VendorApplicationRecord {
  id: string;
  eventId: string;
  businessName: string;
  category: string;
  boothRequirements?: string | null;
  status: string;
  event: { id: string; title: string };
  vendor: { id: string; fullName: string; email: string };
}

export default function BoothsPage() {
  const [events, setEvents] = useState<EventOption[]>([]);
  const [booths, setBooths] = useState<BoothRecord[]>([]);
  const [applications, setApplications] = useState<VendorApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [newBooth, setNewBooth] = useState({
    eventId: '',
    name: '',
    description: '',
    rentalFee: 1000,
  });
  const [assignBoothMap, setAssignBoothMap] = useState<Record<string, string>>(
    {},
  );

  const loadAll = useCallback(async () => {
    try {
      const [evRes, boothRes, appRes] = await Promise.all([
        apiClient.get<EventOption[]>('/events/my'),
        apiClient.get<BoothRecord[]>('/vendor/booths/manage'),
        apiClient.get<VendorApplicationRecord[]>('/vendor/applications'),
      ]);
      setEvents(evRes.data);
      setBooths(boothRes.data);
      setApplications(appRes.data);
      if (evRes.data.length > 0 && !newBooth.eventId) {
        setNewBooth((prev) => ({ ...prev, eventId: evRes.data[0].id }));
      }
    } catch {
      toast.error('Failed to load booths and vendor applications');
    } finally {
      setLoading(false);
    }
  }, [newBooth.eventId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateBooth = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiClient.post('/vendor/booths', {
        eventId: newBooth.eventId,
        name: newBooth.name,
        description: newBooth.description || undefined,
        rentalFee: Number(newBooth.rentalFee) || 0,
      });
      toast.success('Booth created');
      setNewBooth((prev) => ({ ...prev, name: '', description: '' }));
      await loadAll();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not create booth';
      toast.error(msg);
    }
  };

  const handleProcessApp = async (
    appId: string,
    action: 'APPROVED' | 'REJECTED',
  ) => {
    try {
      await apiClient.patch(`/vendor/application/${appId}`, {
        action,
        boothId: action === 'APPROVED' ? assignBoothMap[appId] || undefined : undefined,
      });
      toast.success(`Application ${action.toLowerCase()}`);
      await loadAll();
    } catch (err) {
      const msg =
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
        'Could not process application';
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
    <div className="space-y-10 pb-20">
      <header>
        <h1 className="text-4xl font-black tracking-tight text-white">
          Vendor Booths & Applications
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Create exhibition spaces and review vendor applications for your events.
        </p>
      </header>

      {/* Create Booth Form */}
      {events.length > 0 && (
        <form
          onSubmit={handleCreateBooth}
          className="bg-neutral-900/60 border border-white/5 rounded-3xl p-8 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase text-neutral-500">
              Event
            </label>
            <select
              value={newBooth.eventId}
              onChange={(e) =>
                setNewBooth({ ...newBooth, eventId: e.target.value })
              }
              className="w-full bg-neutral-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase text-neutral-500">
              Booth Name
            </label>
            <input
              type="text"
              required
              placeholder="Corner Booth C1"
              value={newBooth.name}
              onChange={(e) => setNewBooth({ ...newBooth, name: e.target.value })}
              className="w-full bg-neutral-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase text-neutral-500">
              Rental Fee ($)
            </label>
            <input
              type="number"
              min={0}
              value={newBooth.rentalFee}
              onChange={(e) =>
                setNewBooth({
                  ...newBooth,
                  rentalFee: parseFloat(e.target.value) || 0,
                })
              }
              className="w-full bg-neutral-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="bg-white hover:bg-neutral-200 text-black py-2.5 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
          >
            <Plus size={16} /> Add Booth
          </button>
        </form>
      )}

      {/* Vendor Applications Queue */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white">
          Vendor Applications ({applications.length})
        </h2>
        {applications.length === 0 ? (
          <div className="p-8 rounded-3xl bg-neutral-900/40 border border-white/5 text-neutral-500 text-sm">
            No vendor applications received yet.
          </div>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => {
              const availableBoothsForEvent = booths.filter(
                (b) => b.eventId === app.eventId && !b.isAssigned,
              );
              const isPending =
                app.status === 'SUBMITTED' || app.status === 'UNDER_REVIEW';
              return (
                <div
                  key={app.id}
                  className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-3">
                      <h4 className="font-bold text-white text-lg">
                        {app.businessName}
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-400">
                        {app.status}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-1">
                      {app.event.title} • {app.category} • {app.vendor.email}
                    </p>
                    {app.boothRequirements && (
                      <p className="text-xs text-neutral-500 mt-1">
                        Notes: {app.boothRequirements}
                      </p>
                    )}
                  </div>

                  {isPending && (
                    <div className="flex flex-wrap items-center gap-2">
                      {availableBoothsForEvent.length > 0 && (
                        <select
                          value={assignBoothMap[app.id] || ''}
                          onChange={(e) =>
                            setAssignBoothMap({
                              ...assignBoothMap,
                              [app.id]: e.target.value,
                            })
                          }
                          className="bg-neutral-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                        >
                          <option value="">Approve without booth</option>
                          {availableBoothsForEvent.map((b) => (
                            <option key={b.id} value={b.id}>
                              Assign {b.name} (${b.rentalFee})
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        onClick={() => handleProcessApp(app.id, 'APPROVED')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <CheckCircle2 size={14} /> Approve
                      </button>
                      <button
                        onClick={() => handleProcessApp(app.id, 'REJECTED')}
                        className="px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-bold flex items-center gap-1.5"
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Booths Grid */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white">
          Exhibition Booths ({booths.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {booths.map((booth) => (
            <div
              key={booth.id}
              className="bg-neutral-900/60 border border-white/5 rounded-3xl p-6 space-y-4"
            >
              <div className="flex justify-between items-start">
                <div className="p-3 bg-white/5 rounded-2xl text-indigo-400">
                  <Store size={20} />
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                    booth.isAssigned
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                  }`}
                >
                  {booth.isAssigned ? 'Assigned' : 'Available'}
                </span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">{booth.name}</h3>
                <p className="text-xs text-neutral-400 mt-1">
                  {booth.event.title} • ${booth.rentalFee.toLocaleString()}
                </p>
              </div>
              {booth.vendor && (
                <div className="pt-3 border-t border-white/5 text-xs text-neutral-300">
                  Vendor:{' '}
                  <strong>
                    {booth.vendor.businessName || booth.vendor.fullName}
                  </strong>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
