"use client";

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Ticket,
  Users,
  Store,
  Settings,
  LogOut,
  Calendar,
  User as UserIcon,
  Menu,
  X,
  CalendarDays,
  ShieldCheck,
  CheckSquare,
  UserCheck,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuth, UserRole } from '@/context/AuthContext';

interface NavItem {
  name: string;
  icon: React.ComponentType<{ size?: number }>;
  path: string;
  roles: UserRole[];
}

const ALL_NAV_ITEMS: NavItem[] = [
  {
    name: 'Overview',
    icon: LayoutDashboard,
    path: '/dashboard',
    roles: ['SUPER_ADMIN', 'ORGANIZER', 'VENDOR', 'STAFF', 'ATTENDEE'],
  },
  {
    name: 'Users & Roles',
    icon: ShieldCheck,
    path: '/dashboard/users',
    roles: ['SUPER_ADMIN'],
  },
  {
    name: 'Event Approvals',
    icon: CheckSquare,
    path: '/dashboard/approvals',
    roles: ['SUPER_ADMIN'],
  },
  {
    name: 'My Events',
    icon: Calendar,
    path: '/dashboard/my-events',
    roles: ['ORGANIZER', 'SUPER_ADMIN'],
  },
  {
    name: 'Tickets & Coupons',
    icon: Ticket,
    path: '/dashboard/tickets',
    roles: ['ORGANIZER', 'SUPER_ADMIN'],
  },
  {
    name: 'Staff Team',
    icon: UserCheck,
    path: '/dashboard/staff',
    roles: ['ORGANIZER', 'SUPER_ADMIN'],
  },
  {
    name: 'Assigned Events',
    icon: QrCode,
    path: '/dashboard/staff-events',
    roles: ['STAFF', 'SUPER_ADMIN'],
  },
  {
    name: 'Live Check-In',
    icon: CheckSquare,
    path: '/dashboard/checkin',
    roles: ['STAFF', 'ORGANIZER', 'SUPER_ADMIN'],
  },
  {
    name: 'My E-Tickets',
    icon: QrCode,
    path: '/dashboard/my-tickets',
    roles: ['ATTENDEE', 'SUPER_ADMIN'],
  },
  {
    name: 'Schedule',
    icon: CalendarDays,
    path: '/dashboard/schedule',
    roles: ['ATTENDEE', 'STAFF', 'SUPER_ADMIN'],
  },
  {
    name: 'Orders',
    icon: Ticket,
    path: '/dashboard/orders',
    roles: ['ATTENDEE', 'ORGANIZER', 'SUPER_ADMIN'],
  },
  {
    name: 'Attendees',
    icon: Users,
    path: '/dashboard/attendees',
    roles: ['ORGANIZER', 'STAFF', 'SUPER_ADMIN'],
  },
  {
    name: 'Booths',
    icon: Store,
    path: '/dashboard/booths',
    roles: ['ORGANIZER', 'SUPER_ADMIN'],
  },
  {
    name: 'Vendor Hub',
    icon: Store,
    path: '/dashboard/vendor',
    roles: ['VENDOR', 'SUPER_ADMIN'],
  },
  {
    name: 'Profile',
    icon: UserIcon,
    path: '/dashboard/profile',
    roles: ['SUPER_ADMIN', 'ORGANIZER', 'VENDOR', 'STAFF', 'ATTENDEE'],
  },
];

const ROUTE_ROLE_RULES: { prefix: string; roles: UserRole[] }[] = [
  { prefix: '/dashboard/users', roles: ['SUPER_ADMIN'] },
  { prefix: '/dashboard/approvals', roles: ['SUPER_ADMIN'] },
  { prefix: '/dashboard/create-event', roles: ['ORGANIZER', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/my-events', roles: ['ORGANIZER', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/tickets', roles: ['ORGANIZER', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/my-tickets', roles: ['ATTENDEE', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/checkin', roles: ['STAFF', 'ORGANIZER', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/staff-events', roles: ['STAFF', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/staff', roles: ['ORGANIZER', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/booths', roles: ['ORGANIZER', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/vendor', roles: ['VENDOR', 'SUPER_ADMIN'] },
  { prefix: '/dashboard/attendees', roles: ['ORGANIZER', 'STAFF', 'SUPER_ADMIN'] },
];

const ROLE_BADGE_COLORS: Record<UserRole, string> = {
  SUPER_ADMIN: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  ORGANIZER: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  VENDOR: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  STAFF: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  ATTENDEE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { user, loading, logout } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="h-screen bg-neutral-950 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const navItems = ALL_NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const matchedRule = ROUTE_ROLE_RULES.find((r) => pathname.startsWith(r.prefix));
  const isRouteAllowed = !matchedRule || matchedRule.roles.includes(user.role);

  const Sidebar = () => (
    <div className="flex flex-col h-full bg-neutral-900 border-r border-white/5">
      <div className="p-6 flex items-center justify-between border-b border-white/5">
        <Link
          href="/"
          className="text-2xl font-black tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400"
        >
          MVEMS
        </Link>
        <button
          onClick={() => setIsMobileMenuOpen(false)}
          className="lg:hidden text-neutral-400"
        >
          <X size={24} />
        </button>
      </div>

      {/* Authenticated User + Role Pill */}
      <div className="px-5 py-4 border-b border-white/5">
        <div className="text-sm font-bold text-white truncate">{user.fullName}</div>
        <div className="text-xs text-neutral-500 truncate mb-2">{user.email}</div>
        <span
          className={cn(
            'inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border',
            ROLE_BADGE_COLORS[user.role],
          )}
        >
          {user.role.replace('_', ' ')}
        </span>
      </div>

      <nav className="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.path;
          return (
            <Link
              key={item.name}
              href={item.path}
              onClick={() => setIsMobileMenuOpen(false)}
              className={cn(
                'flex items-center gap-3.5 px-4 py-3 rounded-2xl transition-all duration-200 font-bold text-sm',
                isActive
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'text-neutral-400 hover:text-white hover:bg-white/5',
              )}
            >
              <item.icon size={18} />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/5 space-y-1.5">
        <Link
          href="/dashboard/settings"
          onClick={() => setIsMobileMenuOpen(false)}
          className="flex items-center gap-3.5 px-4 py-3 rounded-2xl text-neutral-400 hover:text-white hover:bg-white/5 transition-all font-bold text-sm"
        >
          <Settings size={18} />
          Settings
        </Link>
        <button
          onClick={() => logout()}
          className="w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all font-bold text-sm"
        >
          <LogOut size={18} />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-neutral-950 text-white overflow-hidden">
      <aside className="hidden lg:flex w-72 flex-col shrink-0">
        <Sidebar />
      </aside>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div className="relative w-72 h-full shadow-2xl">
            <Sidebar />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="lg:hidden h-16 border-b border-white/5 bg-neutral-900/50 backdrop-blur-xl flex items-center justify-between px-6 shrink-0">
          <Link
            href="/"
            className="text-xl font-black tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-cyan-400"
          >
            MVEMS
          </Link>
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="text-neutral-400"
          >
            <Menu size={24} />
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-10 relative">
          <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-indigo-600/5 blur-[120px] rounded-full pointer-events-none" />
          <div className="max-w-6xl mx-auto relative z-10">
            {isRouteAllowed ? (
              children
            ) : (
              <div className="bg-red-500/10 border border-red-500/20 rounded-3xl p-12 text-center space-y-4">
                <ShieldAlert size={48} className="mx-auto text-red-400" />
                <h2 className="text-2xl font-bold text-white">Access Restricted</h2>
                <p className="text-neutral-400 max-w-md mx-auto">
                  Your current role ({user.role}) does not have permission to view this section.
                </p>
                <Link
                  href="/dashboard"
                  className="inline-block mt-2 bg-white text-black px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-neutral-200 transition-colors"
                >
                  Back to Overview
                </Link>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
