"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Clock,
  CreditCard,
  Loader2,
  Receipt,
  RefreshCw,
  Send,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import type { OrderResponse } from "@/lib/kiosk-api";
import {
  getOrderDetail,
  listOrders,
  type OrderDetailResponse,
} from "@/lib/orders-api";
import type { OrderStatus } from "@/lib/types";

const STATUS_FILTERS: readonly (OrderStatus | "ALL")[] = [
  "ALL",
  "PENDING",
  "PAID",
  "DISPENSING",
  "DISPENSED",
  "FAILED",
  "UNCERTAIN",
  "CANCELLED",
  "EXPIRED",
  "REFUNDED",
];

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.status === 401) {
      return "Please sign in to view tenant transactions.";
    }
    return err.status > 0
      ? `[${err.status} ${err.code}] ${err.message}`
      : err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error loading transactions.";
}

function formatPrice(amount: number, currency: string): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + " " + currency;
}

function formatTime(iso: string | null): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

function statusPillClass(status: OrderStatus): string {
  switch (status) {
    case "PENDING":
      return "border-amber-500/40 bg-amber-500/10 text-amber-300";
    case "PAID":
      return "border-sky-500/40 bg-sky-500/10 text-sky-300";
    case "DISPENSING":
      return "border-indigo-500/40 bg-indigo-500/10 text-indigo-300";
    case "DISPENSED":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
    case "UNCERTAIN":
      return "border-orange-500/40 bg-orange-500/10 text-orange-300";
    case "FAILED":
    case "EXPIRED":
    case "CANCELLED":
      return "border-rose-500/40 bg-rose-500/10 text-rose-300";
    case "REFUNDED":
      return "border-purple-500/40 bg-purple-500/10 text-purple-300";
  }
}

export default function TransactionsPage() {
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadOrdersList = useCallback(
    async (filter: OrderStatus | "ALL", signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await listOrders(filter, signal);
        if (!signal?.aborted) {
          setOrders(data);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setOrders([]);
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
    void loadOrdersList(statusFilter, controller.signal);
    return () => controller.abort();
  }, [statusFilter, loadOrdersList]);

  useEffect(() => {
    if (selectedOrderId === null) {
      setDetail(null);
      setDetailError(null);
      return;
    }

    const controller = new AbortController();
    const fetchDetail = async () => {
      setLoadingDetail(true);
      setDetailError(null);
      try {
        const data = await getOrderDetail(selectedOrderId, controller.signal);
        if (!controller.signal.aborted) {
          setDetail(data);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setDetail(null);
          setDetailError(formatError(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      }
    };

    void fetchDetail();
    return () => controller.abort();
  }, [selectedOrderId]);

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S08 · Order &amp; Payment Ledger
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Transactions
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect tenant orders, payment callbacks, dispense commands, and the
            immutable status event timeline.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadOrdersList(statusFilter)}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 disabled:opacity-50 sm:self-center"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </header>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Order Status Filter">
        {STATUS_FILTERS.map((status) => (
          <button
            key={status}
            type="button"
            role="tab"
            aria-selected={statusFilter === status}
            onClick={() => setStatusFilter(status)}
            className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition ${
              statusFilter === status
                ? "border-amber-400 bg-amber-400/15 text-amber-300"
                : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p>{error}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <section
          aria-label="Orders Table"
          className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60"
        >
          {loading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
              Loading transactions...
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-sm text-slate-400">
              <Receipt className="h-8 w-8 text-slate-600" />
              <p>No orders found for status {statusFilter}.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Payment Ref</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {orders.map((order) => {
                    const selected = selectedOrderId === order.orderId;
                    return (
                      <tr
                        key={order.orderId}
                        onClick={() => setSelectedOrderId(order.orderId)}
                        className={`cursor-pointer transition ${
                          selected
                            ? "bg-amber-500/10"
                            : "hover:bg-slate-800/50"
                        }`}
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                          #{order.orderId}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-300">
                          {order.paymentRef}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${statusPillClass(
                              order.status
                            )}`}
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-100">
                          {formatPrice(order.priceSnapshot, order.currency)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {formatTime(order.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside
          aria-label="Order Details"
          className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
        >
          {selectedOrderId === null ? (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
              <Clock className="h-7 w-7 text-slate-700" />
              <p>Select an order to inspect payments, commands, and timeline.</p>
            </div>
          ) : loadingDetail ? (
            <div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
              Loading order #{selectedOrderId}...
            </div>
          ) : detailError ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
              {detailError}
            </div>
          ) : detail ? (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-mono text-lg font-bold text-slate-50">
                    Order #{detail.order.orderId}
                  </h2>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${statusPillClass(
                      detail.order.status
                    )}`}
                  >
                    {detail.order.status}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500">Payment Ref</dt>
                    <dd className="font-mono text-slate-200">
                      {detail.order.paymentRef}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Price Snapshot</dt>
                    <dd className="font-mono text-slate-200">
                      {formatPrice(
                        detail.order.priceSnapshot,
                        detail.order.currency
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Machine / Slot</dt>
                    <dd className="font-mono text-slate-200">
                      M#{detail.order.machineId} / S#{detail.order.slotId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Product ID</dt>
                    <dd className="font-mono text-slate-200">
                      #{detail.order.productId}
                    </dd>
                  </div>
                </dl>
                {detail.order.failureReason && (
                  <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                    Failure: {detail.order.failureReason}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <CreditCard className="h-3.5 w-3.5 text-amber-400" />
                  Payments ({detail.payments.length})
                </h3>
                {detail.payments.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No payment records yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {detail.payments.map((payment) => (
                      <li
                        key={payment.paymentId}
                        className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-slate-200">
                            {payment.providerReference}
                          </span>
                          <span className="font-mono font-semibold text-emerald-300">
                            {payment.status}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-400">
                          {payment.paymentMethod} ·{" "}
                          {formatPrice(payment.amount, payment.currency)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Send className="h-3.5 w-3.5 text-amber-400" />
                  Dispense Commands ({detail.commands.length})
                </h3>
                {detail.commands.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No dispense commands issued.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {detail.commands.map((cmd) => (
                      <li
                        key={cmd.commandId}
                        className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-slate-200">
                            {cmd.commandReference}
                          </span>
                          <span className="font-mono font-semibold text-sky-300">
                            {cmd.status}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-400">
                          {cmd.doseMl} ml · {cmd.sprayDurationMs} ms · Stock
                          deducted: {cmd.inventoryApplied ? "Yes" : "No"}
                        </p>
                        {cmd.failureReason && (
                          <p className="mt-1 text-rose-300">
                            {cmd.failureReason}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  Status Timeline ({detail.events.length})
                </h3>
                {detail.events.length === 0 ? (
                  <p className="text-xs text-slate-500">No events recorded.</p>
                ) : (
                  <ol className="space-y-2 border-l border-slate-800 pl-3">
                    {detail.events.map((event) => (
                      <li key={event.id} className="relative text-xs">
                        <span className="absolute -left-[17px] top-1.5 h-2 w-2 rounded-full bg-amber-400" />
                        <p className="font-mono font-semibold text-slate-200">
                          {event.previousStatus
                            ? `${event.previousStatus} → ${event.status}`
                            : event.status}
                        </p>
                        <p className="text-slate-500">
                          {formatTime(event.occurredAt)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
