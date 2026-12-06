"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  LogOut,
  RefreshCw,
  Shield,
  User as UserIcon,
  Users,
} from "lucide-react";
import { ApiClientError, getStoredToken } from "@/lib/api";
import { getMe, logout, type UserProfile } from "@/lib/auth-api";

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status} ${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Failed to load profile.";
}

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);

    if (!getStoredToken()) {
      setLoading(false);
      setError("You are not signed in. Please sign in to view your profile.");
      return;
    }

    try {
      const data = await getMe(signal);
      if (!signal?.aborted) {
        setProfile(data);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setProfile(null);
        setError(getErrorMessage(err));
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadProfile(controller.signal);
    return () => controller.abort();
  }, [loadProfile]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      router.push("/login");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            ScentStation · S04
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            My Profile
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Active session identity, tenant scope, and assigned RBAC roles.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-2">
          <Link
            href="/brands"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <Building2 className="h-3.5 w-3.5" />
            Brands
          </Link>
          <Link
            href="/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <Users className="h-3.5 w-3.5" />
            Users &amp; Roles
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut || !profile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loggingOut ? "Signing out..." : "Logout"}
          </button>
        </nav>
      </header>

      {loading ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-300">
          <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
          Loading profile from /api/auth/me...
        </div>
      ) : error ? (
        <section
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div className="space-y-3">
              <p className="font-semibold text-rose-100">{error}</p>
              <div className="flex gap-2">
                <Link
                  href="/login"
                  className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
                >
                  Go to Login
                </Link>
                <button
                  type="button"
                  onClick={() => void loadProfile()}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500"
                >
                  Retry
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : profile ? (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                <UserIcon className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-50">
                  {profile.fullName}
                </h2>
                <p className="font-mono text-xs text-slate-400">
                  {profile.email}
                </p>
              </div>
            </div>

            <dl className="mt-6 space-y-3 border-t border-slate-800 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-400">User ID</dt>
                <dd className="font-mono text-slate-100">#{profile.userId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Tenant Scope</dt>
                <dd className="font-mono text-slate-100">
                  {profile.brandId == null
                    ? "Global Platform"
                    : `Brand #${profile.brandId}`}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Status</dt>
                <dd className="inline-flex items-center gap-1.5 font-mono text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {profile.status}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Token Version</dt>
                <dd className="font-mono text-slate-100">
                  v{profile.tokenVersion}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Shield className="h-4 w-4 text-amber-400" />
              Assigned Roles
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Permissions enforced by Spring Security RBAC and tenant guards.
            </p>

            {profile.roles.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No roles assigned.</p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                {profile.roles.map((role) => (
                  <span
                    key={role}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold text-amber-300"
                  >
                    {role}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 border-t border-slate-800 pt-4 text-xs text-slate-500">
              Account created at{" "}
              <span className="font-mono text-slate-300">
                {new Date(profile.createdAt).toLocaleString()}
              </span>
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
