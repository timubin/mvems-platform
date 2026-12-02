"use client";

import React, { useState } from 'react';
import {
  Calendar,
  MapPin,
  Image as ImageIcon,
  Save,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import apiClient from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';

export default function CreateEventPage() {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    venueName: '',
    startDatetime: '',
    endDatetime: '',
    category: 'Technology',
    format: 'PHYSICAL',
    capacity: 100,
    coverImage: '',
    slug: '',
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const submitEvent = async (submitForReview: boolean) => {
    setLoading(true);
    try {
      const generatedSlug = (
        formData.slug ||
        `${formData.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`
      ).trim();

      const payload = {
        title: formData.title,
        slug: generatedSlug,
        description: formData.description,
        venueName: formData.venueName,
        category: formData.category,
        format: formData.format,
        capacity: Number(formData.capacity) || 0,
        coverImage: formData.coverImage.trim() || undefined,
        startDatetime: new Date(formData.startDatetime).toISOString(),
        endDatetime: new Date(formData.endDatetime).toISOString(),
      };

      const res = await apiClient.post<{ id: string }>('/events', payload);

      if (submitForReview && res.data?.id) {
        await apiClient.post(`/events/${res.data.id}/submit`);
      }

      setSuccess(true);
      toast.success(
        submitForReview
          ? 'Event created and submitted for review!'
          : 'Event saved as draft!',
      );
      setTimeout(() => router.push('/dashboard/my-events'), 1200);
    } catch (error) {
      const axiosError = error as AxiosError<{ message: string | string[] }>;
      const msg = axiosError.response?.data?.message;
      toast.error(
        Array.isArray(msg) ? msg.join(', ') : msg || 'Failed to create event',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitEvent(true);
  };

  return (
    <div className="space-y-10 pb-20">
      <Link
        href="/dashboard/my-events"
        className="flex items-center gap-2 text-neutral-500 hover:text-indigo-400 transition-colors font-bold text-sm"
      >
        <ArrowLeft size={16} /> Back to Events
      </Link>

      <header>
        <h1 className="text-4xl font-black tracking-tight text-white">
          Create New Event
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Fill in the details to store your event in PostgreSQL.
        </p>
      </header>

      {success ? (
        <div className="text-center py-32 bg-neutral-900/40 border border-emerald-500/20 rounded-[3rem] space-y-4">
          <div className="w-20 h-20 bg-emerald-500/10 text-emerald-500 rounded-full flex items-center justify-center mx-auto border border-emerald-500/20">
            <CheckCircle2 size={40} />
          </div>
          <h2 className="text-3xl font-bold text-white">
            Event Created Successfully!
          </h2>
          <p className="text-neutral-400">Redirecting to your event list...</p>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10"
        >
          <div className="lg:col-span-8 space-y-8">
            <div className="bg-neutral-900/60 backdrop-blur-sm border border-white/5 rounded-[2.5rem] p-10 space-y-6 shadow-2xl">
              <div className="space-y-2">
                <label className="text-sm font-bold text-neutral-400 ml-1">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  placeholder="e.g. Global Tech Summit 2026"
                  className="w-full bg-neutral-950 border border-white/10 rounded-2xl px-6 py-4 text-white focus:outline-none focus:border-indigo-500 transition-all text-lg font-medium"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-neutral-400 ml-1">
                  Description
                </label>
                <textarea
                  rows={5}
                  required
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Tell your attendees what this event is about..."
                  className="w-full bg-neutral-950 border border-white/10 rounded-2xl px-6 py-4 text-white focus:outline-none focus:border-indigo-500 transition-all resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-400 ml-1">
                    Venue / Location
                  </label>
                  <div className="relative">
                    <MapPin
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500"
                      size={18}
                    />
                    <input
                      type="text"
                      required
                      value={formData.venueName}
                      onChange={(e) =>
                        setFormData({ ...formData, venueName: e.target.value })
                      }
                      placeholder="Convention Center or Online"
                      className="w-full bg-neutral-950 border border-white/10 rounded-xl py-3.5 pl-12 pr-4 text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-400 ml-1">
                    Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({ ...formData, category: e.target.value })
                    }
                    className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:border-indigo-500 font-bold"
                  >
                    <option value="Technology">Technology</option>
                    <option value="AI">AI</option>
                    <option value="Business">Business</option>
                    <option value="Design">Design</option>
                    <option value="Music">Music</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-400 ml-1">
                    Event Format
                  </label>
                  <select
                    value={formData.format}
                    onChange={(e) =>
                      setFormData({ ...formData, format: e.target.value })
                    }
                    className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:border-indigo-500 font-bold"
                  >
                    <option value="PHYSICAL">Physical</option>
                    <option value="ONLINE">Online</option>
                    <option value="HYBRID">Hybrid</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-400 ml-1">
                    Capacity (0 = unlimited)
                  </label>
                  <div className="relative">
                    <Users
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500"
                      size={18}
                    />
                    <input
                      type="number"
                      min={0}
                      value={formData.capacity}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          capacity: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-full bg-neutral-950 border border-white/10 rounded-xl py-3.5 pl-12 pr-4 text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-neutral-900/60 backdrop-blur-sm border border-white/5 rounded-[2.5rem] p-10 space-y-6 shadow-2xl">
              <h3 className="text-xl font-bold flex items-center gap-2">
                <Calendar size={20} className="text-indigo-400" /> Date & Time
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-400 ml-1">
                    Start Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.startDatetime}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        startDatetime: e.target.value,
                      })
                    }
                    className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-400 ml-1">
                    End Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.endDatetime}
                    onChange={(e) =>
                      setFormData({ ...formData, endDatetime: e.target.value })
                    }
                    className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-8">
            <div className="bg-neutral-900/60 backdrop-blur-sm border border-white/5 rounded-[2.5rem] p-8 shadow-2xl space-y-4">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <ImageIcon size={18} className="text-indigo-400" /> Cover Image URL
              </h3>
              <input
                type="url"
                value={formData.coverImage}
                onChange={(e) =>
                  setFormData({ ...formData, coverImage: e.target.value })
                }
                placeholder="https://images.unsplash.com/..."
                className="w-full bg-neutral-950 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[11px] text-neutral-500">
                Optional image URL for event banner.
              </p>
            </div>

            <div className="space-y-4">
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-5 rounded-[2rem] font-black text-lg shadow-[0_0_30px_rgba(79,70,229,0.3)] flex items-center justify-center gap-2 transition-all hover:-translate-y-1"
              >
                {loading ? (
                  <Loader2 className="animate-spin" size={24} />
                ) : (
                  <>
                    <Save size={20} /> Submit for Approval
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => submitEvent(false)}
                className="w-full bg-neutral-900 border border-white/10 text-white py-4 rounded-[2rem] font-bold text-sm hover:bg-neutral-800 transition-all disabled:opacity-50"
              >
                Save as Draft
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
