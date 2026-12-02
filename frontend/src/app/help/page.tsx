"use client";

import React, { useState } from 'react';
import { Search, HelpCircle, Activity, FileText, ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function HelpPage() {
  const [query, setQuery] = useState('');

  const faqs = [
    {
      q: 'How do I create my first event?',
      a: 'Register or sign in as an Organizer, go to your Dashboard, click "Create Event", fill in the details, then submit for Super Admin approval.',
    },
    {
      q: 'What payment methods are supported?',
      a: 'We support Stripe (card payments), SSLCommerz, and instant $0 free pass registration with real-time seat locking.',
    },
    {
      q: 'Can I manage multiple vendors and booths?',
      a: 'Yes! Organizers can create booths under Dashboard -> Booths, and Vendors can apply via the public Vendor Hub.',
    },
    {
      q: 'How does Staff QR Check-In work?',
      a: 'Organizers assign Staff users to specific events. Assigned Staff scan attendee QR e-tickets in real time from Dashboard -> Live Check-In.',
    },
  ];

  const filteredFaqs = faqs.filter(
    (f) =>
      !query.trim() ||
      f.q.toLowerCase().includes(query.toLowerCase()) ||
      f.a.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="min-h-screen bg-neutral-950 text-white selection:bg-indigo-500/30">
      <div className="pt-20 pb-32 px-6 text-center bg-gradient-to-b from-indigo-600/10 to-transparent border-b border-white/5">
        <Link href="/" className="inline-flex items-center gap-2 text-indigo-400 mb-12 font-bold text-sm hover:-translate-x-1 transition-transform">
          <ArrowLeft size={16} /> Home
        </Link>
        <h1 className="text-5xl md:text-6xl font-black tracking-tight mb-8">How can we help?</h1>
        <div className="max-w-2xl mx-auto relative">
          <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help topics, payments, QR check-in, vendors..."
            className="w-full bg-neutral-900 border border-white/10 rounded-[2rem] py-5 pl-14 pr-6 text-white text-lg focus:outline-none focus:border-indigo-500 transition-all shadow-2xl"
          />
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-6 py-24">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-32">
          <Link href="/docs" className="p-10 rounded-[2.5rem] bg-neutral-900/50 border border-white/5 hover:border-white/15 transition-all group block">
            <div className="p-4 bg-indigo-600/10 text-indigo-400 w-fit rounded-2xl mb-8 group-hover:bg-indigo-600 group-hover:text-white transition-all">
              <FileText size={28} />
            </div>
            <h3 className="text-2xl font-bold mb-4">Platform Guides</h3>
            <p className="text-neutral-500 mb-8 font-medium">Documentation for organizers, vendors, staff, and attendees.</p>
            <span className="text-indigo-400 font-bold inline-flex items-center gap-2 group-hover:gap-3 transition-all">Browse Docs <ArrowRight size={18} /></span>
          </Link>

          <a href="#faq" className="p-10 rounded-[2.5rem] bg-neutral-900/50 border border-white/5 hover:border-white/15 transition-all group block">
            <div className="p-4 bg-emerald-600/10 text-emerald-400 w-fit rounded-2xl mb-8 group-hover:bg-emerald-600 group-hover:text-white transition-all">
              <HelpCircle size={28} />
            </div>
            <h3 className="text-2xl font-bold mb-4">FAQ</h3>
            <p className="text-neutral-500 mb-8 font-medium">Quick answers to the most commonly asked questions.</p>
            <span className="text-emerald-400 font-bold inline-flex items-center gap-2 group-hover:gap-3 transition-all">Jump to FAQ <ArrowRight size={18} /></span>
          </a>

          <Link href="/status" className="p-10 rounded-[2.5rem] bg-neutral-900/50 border border-white/5 hover:border-white/15 transition-all group block">
            <div className="p-4 bg-purple-600/10 text-purple-400 w-fit rounded-2xl mb-8 group-hover:bg-purple-600 group-hover:text-white transition-all">
              <Activity size={28} />
            </div>
            <h3 className="text-2xl font-bold mb-4">System Status</h3>
            <p className="text-neutral-500 mb-8 font-medium">Check live API, PostgreSQL database, and Redis connectivity.</p>
            <span className="text-purple-400 font-bold inline-flex items-center gap-2 group-hover:gap-3 transition-all">View Status <ArrowRight size={18} /></span>
          </Link>
        </div>

        <div id="faq" className="max-w-3xl mx-auto space-y-8">
          <h2 className="text-3xl font-bold text-center mb-16">Frequently Asked Questions</h2>
          {filteredFaqs.length > 0 ? (
            filteredFaqs.map((faq) => (
              <div key={faq.q} className="p-8 rounded-3xl bg-neutral-900/30 border border-white/5 hover:bg-neutral-900/50 transition-all">
                <h4 className="text-lg font-bold mb-4 text-white">{faq.q}</h4>
                <p className="text-neutral-500 leading-relaxed font-medium">{faq.a}</p>
              </div>
            ))
          ) : (
            <p className="text-center text-neutral-500">No help articles matched &ldquo;{query}&rdquo;.</p>
          )}
        </div>
      </main>

      <footer className="py-20 text-center border-t border-white/5 mt-20">
        <p className="text-neutral-600 font-medium">© 2026 MVEMS Platform Support Center</p>
      </footer>
    </div>
  );
}
