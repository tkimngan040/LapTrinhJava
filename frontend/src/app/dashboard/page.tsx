"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  DollarSign,
  FileSearch,
  RefreshCw,
  ShieldCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { getDashboardSummary, type DashboardSummary } from "@/lib/reports-api";

interface ModuleLink {
  href: string;
  title: string;
  description: string;
  tag: string;
}

const MODULE_LINKS: readonly ModuleLink[] = [
  {
    href: "/reviews",
    title: "Manual Review & Refunds",
    description:
      "Resolve UNCERTAIN dispense outcomes and manage refund lifecycles.",
    tag: "S08 · Group 5",
  },
  {
    href: "/reports",
    title: "Revenue & Utilization Reports",
    description:
      "Daily revenue breakdown, top fragrances, machine utilization, and CSV export.",
    tag: "S13 · Group 5",
  },
  {
    href: "/audit-logs",
    title: "Immutable Audit Logs",
    description:
      "Platform-wide append-only security and compliance trail (PSA only).",
    tag: "Audit · Group 5",
  },
  {
    href: "/machines",
    title: "Machines & Slots",
    description: "Inspect dispenser connectivity, operating state, and slot pricing.",
    tag: "Fleet · Group 2",
  },
  {
    href: "/products",
    title: "Fragrance Catalogue",
    description: "Manage active fragrances, spray pricing, and scent notes.",
    tag: "Catalogue · Group 2",
  },
  {
    href: "/alerts",
    title: "Operational Alerts",
    description: "Monitor offline devices, low stock warnings, and leak incidents.",
    tag: "Ops · Group 4",
  },
  {
    href: "/maintenance",
    title: "Maintenance Tickets",
    description: "Track technician dispatch, repairs, and diagnostic verification.",
    tag: "Ops · Group 4",
  },
  {
    href: "/inventory",
    title: "Inventory & Bottles",
    description: "Track batches, installed bottles, and spray consumption ledger.",
    tag: "Inventory · Group 4",
  },
];

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status || err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Failed to load dashboard summary.";
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} VND`;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const loadSummary = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getDashboardSummary(undefined, signal);
      if (!signal?.aborted) {
        setSummary(data);
        setUpdatedAt(new Date().toLocaleTimeString());
      }
    } catch (err: unknown) {
      if (!signal?.aborted) {
        setError(formatError(err));
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadSummary(controller.signal);
    return () => controller.abort();
  }, [loadSummary]);

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            ScentStation · S02 Operations Dashboard
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Live Platform Overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time revenue, dispense health, fleet connectivity, and open
            operational queues.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {updatedAt && (
            <span className="text-xs text-slate-500">Updated {updatedAt}</span>
          )}
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      {error && (
        <section
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold text-rose-100">
                Could not load dashboard metrics
              </p>
              <p className="mt-1 font-mono text-xs text-rose-200/90">{error}</p>
            </div>
          </div>
        </section>
      )}

      <section aria-label="Key Performance Indicators" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Total Revenue
            </span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-50">
            {loading ? "—" : summary ? formatVnd(summary.totalRevenue) : "0 VND"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Confirmed DISPENSED orders
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Dispensed Orders
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-400">
            {loading ? "—" : summary ? summary.dispensedOrders : 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Refunded: {summary?.refundedOrders ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Review Queue
            </span>
            <ClipboardCheck className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-amber-300">
            {loading
              ? "—"
              : summary
                ? summary.uncertainOrders + summary.failedOrders
                : 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary?.uncertainOrders ?? 0} uncertain · {summary?.failedOrders ?? 0} failed
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Machines Online
            </span>
            <Cpu className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-sky-300">
            {loading
              ? "—"
              : summary
                ? `${summary.onlineMachines} / ${summary.totalMachines}`
                : "0 / 0"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Connected fleet devices
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Uncertain Orders
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-100">
            {loading ? "—" : summary ? summary.uncertainOrders : 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Awaiting manual operator resolution
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Failed Orders
            </span>
            <XCircle className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-rose-300">
            {loading ? "—" : summary ? summary.failedOrders : 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Eligible for refund workflow
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Open Alerts
            </span>
            <ShieldCheck className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-100">
            {loading ? "—" : summary ? summary.openAlerts : 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">Unresolved device incidents</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Maintenance Tickets
            </span>
            <Wrench className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-100">
            {loading ? "—" : summary ? summary.openMaintenanceTickets : 0}
          </p>
          <p className="mt-1 text-xs text-slate-400">Active repair work orders</p>
        </div>
      </section>

      <section aria-label="Modules" className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Platform Modules
            </h2>
          </div>
          <Link
            href="/audit-logs"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300"
          >
            <FileSearch className="h-3.5 w-3.5" />
            Audit Ledger
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {MODULE_LINKS.map((mod) => (
            <Link
              key={mod.href}
              href={mod.href}
              className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition hover:border-amber-400/50 hover:bg-slate-900"
            >
              <div>
                <span className="inline-block rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-300">
                  {mod.tag}
                </span>
                <h3 className="mt-3 text-base font-semibold text-slate-100 group-hover:text-amber-300">
                  {mod.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {mod.description}
                </p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-amber-300">
                Open module
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
