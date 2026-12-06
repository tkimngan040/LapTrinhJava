"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Cpu,
  Download,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  downloadRevenueCsv,
  getMachineUtilization,
  getRevenueReport,
  getTopProducts,
  type MachineUtilization,
  type ReportFilter,
  type RevenueReport,
  type TopProduct,
} from "@/lib/reports-api";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status || err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Failed to load reports.";
}

function formatMoney(amount: number, currency = "VND"): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ${currency}`;
}

export default function ReportsPage() {
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [machines, setMachines] = useState<MachineUtilization[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(
    async (filter: ReportFilter, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [revData, prodData, machData] = await Promise.all([
          getRevenueReport(filter, signal),
          getTopProducts({ ...filter, limit: 10 }, signal),
          getMachineUtilization(filter, signal),
        ]);
        if (!signal?.aborted) {
          setRevenue(revData);
          setTopProducts(prodData);
          setMachines(machData);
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
    void loadReports({}, controller.signal);
    return () => controller.abort();
  }, [loadReports]);

  function handleApplyFilter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void loadReports({
      from: from || undefined,
      to: to || undefined,
    });
  }

  async function handleExportCsv() {
    setExporting(true);
    setError(null);
    try {
      const csvText = await downloadRevenueCsv({
        from: from || undefined,
        to: to || undefined,
      });
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "revenue-report.csv";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(formatError(err));
    } finally {
      setExporting(false);
    }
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
            ScentStation · S13 Business Reports
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Revenue, Top Products & Machine Utilization
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tenant-scoped analytics computed from confirmed DISPENSED orders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportCsv()}
          disabled={exporting || loading}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60 sm:self-center"
        >
          <Download className="h-4 w-4" />
          {exporting ? "Exporting..." : "Download CSV"}
        </button>
      </header>

      {/* Filter Bar */}
      <form
        onSubmit={handleApplyFilter}
        className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
      >
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            From Date
          </label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
            To Date
          </label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Apply Filter
        </button>

        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom("");
              setTo("");
              void loadReports({});
            }}
            className="rounded-lg px-3 py-2 text-xs text-slate-400 hover:text-slate-200"
          >
            Reset
          </button>
        )}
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

      {/* Summary Strip */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Total Revenue
          </span>
          <p className="mt-2 text-2xl font-bold text-emerald-400">
            {loading
              ? "—"
              : revenue
                ? formatMoney(revenue.totalRevenue, revenue.currency)
                : "0 VND"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Dispensed Orders
          </span>
          <p className="mt-2 text-2xl font-bold text-slate-100">
            {loading ? "—" : revenue?.totalOrders ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Reporting Days
          </span>
          <p className="mt-2 text-2xl font-bold text-amber-300">
            {loading ? "—" : revenue?.daily.length ?? 0}
          </p>
        </div>
      </section>

      {/* Revenue by Day */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-slate-100">
            Revenue by Day
          </h2>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Dispensed Orders</th>
                <th className="px-4 py-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                    Loading daily revenue...
                  </td>
                </tr>
              ) : !revenue || revenue.daily.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                    No dispensed revenue records for the selected range.
                  </td>
                </tr>
              ) : (
                revenue.daily.map((row) => (
                  <tr key={row.day} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-xs text-slate-200">
                      {row.day}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                      {row.orderCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-300">
                      {formatMoney(row.revenue, row.currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top Products & Machine Utilization */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Top Products
            </h2>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {loading ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                      Loading top products...
                    </td>
                  </tr>
                ) : topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-slate-400">
                      No product sales found.
                    </td>
                  </tr>
                ) : (
                  topProducts.map((prod) => (
                    <tr key={prod.productId} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">
                          {prod.productName}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          ID #{prod.productId}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                        {prod.orderCount}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-300">
                        {formatMoney(prod.revenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-sky-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Machine Utilization
            </h2>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Machine</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Dispensed / Total</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      Loading machine utilization...
                    </td>
                  </tr>
                ) : machines.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No machines found for this tenant scope.
                    </td>
                  </tr>
                ) : (
                  machines.map((m) => (
                    <tr key={m.machineId} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-100">
                          {m.serialNumber}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {m.deviceId}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                            m.connectivityStatus === "ONLINE"
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                              : "border-slate-700 bg-slate-800 text-slate-400"
                          }`}
                        >
                          {m.connectivityStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                        {m.dispensedOrders} / {m.totalOrders}
                        {(m.failedOrders > 0 || m.uncertainOrders > 0) && (
                          <span className="ml-1.5 text-rose-400">
                            ({m.failedOrders}F/{m.uncertainOrders}U)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-300">
                        {formatMoney(m.revenue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
