"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  Ban,
  UserCheck,
} from 'lucide-react';
import apiClient from '@/lib/api-client';
import toast from 'react-hot-toast';
import { UserRole, useAuth } from '@/context/AuthContext';

interface ManagedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isVerified: boolean;
  isActive: boolean;
  businessName?: string | null;
  createdAt: string;
}

const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'ORGANIZER',
  'VENDOR',
  'STAFF',
  'ATTENDEE',
];

export default function UsersManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (roleFilter) params.set('role', roleFilter);

      const res = await apiClient.get<{ data: ManagedUser[] }>(
        `/users/admin/all?${params.toString()}`,
      );
      setUsers(res.data.data);
    } catch {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleRoleChange = async (userId: string, role: UserRole) => {
    setUpdatingId(userId);
    try {
      const res = await apiClient.patch<ManagedUser>(
        `/users/admin/${userId}/role`,
        { role },
      );
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
      toast.success(`Role updated to ${role}`);
    } catch {
      toast.error('Could not update role');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleStatus = async (target: ManagedUser) => {
    setUpdatingId(target.id);
    try {
      const res = await apiClient.patch<ManagedUser>(
        `/users/admin/${target.id}/status`,
        { isActive: !target.isActive },
      );
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.data : u)));
      toast.success(
        res.data.isActive ? 'Account activated' : 'Account suspended',
      );
    } catch {
      toast.error('Could not update account status');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleVerify = async (target: ManagedUser) => {
    setUpdatingId(target.id);
    try {
      const res = await apiClient.patch<ManagedUser>(
        `/users/admin/${target.id}/verify`,
        { isVerified: !target.isVerified },
      );
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.data : u)));
      toast.success(
        res.data.isVerified ? 'Business verified' : 'Verification removed',
      );
    } catch {
      toast.error('Could not update verification status');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-400 mb-2">
          <ShieldCheck size={14} /> Super Admin Control
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white">
          Users & Role Management
        </h1>
        <p className="text-neutral-400 mt-2 font-medium">
          Assign roles, verify organizers/vendors, and manage account access.
        </p>
      </header>

      <div className="bg-neutral-900/60 border border-white/5 rounded-3xl overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-white/5 flex flex-col sm:flex-row gap-4 justify-between bg-white/[0.02]">
          <div className="relative flex-1 max-w-md">
            <Search
              size={18}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, or business..."
              className="w-full bg-neutral-950 border border-white/10 rounded-xl py-2.5 pl-11 pr-4 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="bg-neutral-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white font-semibold focus:outline-none focus:border-indigo-500"
          >
            <option value="">All Roles</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-500" size={40} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-neutral-500 text-[11px] font-black uppercase tracking-widest bg-white/[0.02]">
                  <th className="px-6 py-4">User</th>
                  <th className="px-6 py-4">Role</th>
                  <th className="px-6 py-4">Verification</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const busy = updatingId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.02]">
                      <td className="px-6 py-4">
                        <div className="font-bold text-white">{u.fullName}</div>
                        <div className="text-xs text-neutral-400">{u.email}</div>
                        {u.businessName && (
                          <div className="text-[11px] text-indigo-400 mt-0.5">
                            {u.businessName}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <select
                          disabled={busy || isSelf}
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(u.id, e.target.value as UserRole)
                          }
                          className="bg-neutral-950 border border-white/10 rounded-lg px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-6 py-4">
                        <button
                          disabled={busy}
                          onClick={() => handleToggleVerify(u)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                            u.isVerified
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : 'bg-neutral-800 text-neutral-400 border-white/10'
                          }`}
                        >
                          <CheckCircle2 size={12} />
                          {u.isVerified ? 'Verified' : 'Unverified'}
                        </button>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                            u.isActive
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-red-500/10 text-red-400'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          disabled={busy || isSelf}
                          onClick={() => handleToggleStatus(u)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors disabled:opacity-40 ${
                            u.isActive
                              ? 'bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20'
                              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                          }`}
                        >
                          {u.isActive ? (
                            <>
                              <Ban size={13} /> Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck size={13} /> Activate
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
