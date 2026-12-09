"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  searchAuditLogs,
  type AuditLogFilter,
  type AuditLogItem,
} from "@/lib/audit-api";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status || err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Failed to load audit logs.";
}

function severityBadge(severity: string): string {
  switch (severity.toUpperCase()) {
    case "CRITICAL":
      return "border-rose-500/40 bg-rose-500/10 text-rose-300";
    case "WARNING":
      return "border-amber-500/40 bg-amber-500/10 text-amber-300";
    default:
      return "border-sky-500/40 bg-sky-500/10 text-sky-300";
  }
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const [action, setAction] = useState<string>("");
  const [targetType, setTargetType] = useState<string>("");
  const [brandId, setBrandId] = useState<string>("");
  const [machineId, setMachineId] = useState<string>("");
  const [limit, setLimit] = useState<string>("100");

  const loadLogs = useCallback(
    async (filter: AuditLogFilter, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await searchAuditLogs(filter, signal);
        if (!signal?.aborted) {
          setLogs(data);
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
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadLogs({ limit: 100 }, controller.signal);
    return () => controller.abort();
  }, [loadLogs]);

  function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void loadLogs({
      action: action.trim() || undefined,
      targetType: targetType.trim() || undefined,
      brandId: parseOptionalNumber(brandId),
      machineId: parseOptionalNumber(machineId),
      limit: parseOptionalNumber(limit) ?? 100,
    });
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
            ScentStation · Compliance & Forensics
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Immutable Audit Logs
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Append-only ledger of sensitive platform actions. Restricted to
            Platform Super Administrators.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-300 sm:self-center">
          <Lock className="h-3.5 w-3.5" />
          Append-Only · Read-Only View
        </div>
      </header>

      {/* Filter Form */}
      <form
        onSubmit={handleSearch}
        className="grid gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            Action
          </label>
          <input
            type="text"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="e.g. REFUND_REQUESTED"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            Target Type
          </label>
          <input
            type="text"
            value={targetType}
            onChange={(e) => setTargetType(e.target.value)}
            placeholder="ORDER, REFUND..."
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            Brand ID
          </label>
          <input
            type="number"
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            placeholder="All"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            Machine ID
          </label>
          <input
            type="number"
            value={machineId}
            onChange={(e) => setMachineId(e.target.value)}
            placeholder="Any"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            Limit
          </label>
          <input
            type="number"
            min={1}
            max={500}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex items-end gap-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
          >
            {loading ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            Search
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p className="font-mono text-xs">{error}</p>
        </div>
      )}

      {/* Results Table */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-slate-100">
            Audit Entries ({logs.length})
          </h2>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-right">Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No audit log entries match the current filters.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  return (
                    <tr
                      key={entry.id}
                      className="align-top hover:bg-slate-800/30"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-400">
                        <div>{new Date(entry.occurredAt).toLocaleString()}</div>
                        <div className="text-[11px] text-slate-500">
                          #{entry.id} · {entry.source}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs text-slate-200">
                          {entry.actorIdentifier}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          brand: {entry.brandId ?? "PLATFORM"}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-amber-300">
                        {entry.action}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-300">
                        {entry.targetType}
                        {entry.targetId != null ? ` #${entry.targetId}` : ""}
                        {entry.machineId != null && (
                          <div className="text-[11px] text-slate-500">
                            machine #{entry.machineId}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${severityBadge(entry.severity)}`}
                        >
                          {entry.severity}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-xs text-slate-300">
                        {entry.reason ?? "—"}
                        {isExpanded && (
                          <div className="mt-3 space-y-2 rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-slate-300">
                            <div>
                              <span className="text-slate-500">before: </span>
                              <span className="break-all">
                                {entry.beforeValues ?? "null"}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">after: </span>
                              <span className="break-all">
                                {entry.afterValues ?? "null"}
                              </span>
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : entry.id)
                          }
                          className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-slate-100"
                        >
                          {isExpanded ? "Hide" : "Inspect"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
