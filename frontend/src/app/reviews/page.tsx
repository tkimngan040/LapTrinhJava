"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  getReviewQueue,
  listRefunds,
  requestOrderRefund,
  resolveUncertainOrder,
  retryRefund,
  simulateRefundOutcome,
  type RefundItem,
  type ReviewDecision,
  type ReviewQueueItem,
} from "@/lib/reviews-api";

type QueueFilter = "ALL" | "UNCERTAIN" | "FAILED";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status || err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "An unexpected error occurred.";
}

function formatMoney(amount: number, currency: string): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ${currency}`;
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "UNCERTAIN":
      return "border-amber-500/40 bg-amber-500/10 text-amber-300";
    case "FAILED":
      return "border-rose-500/40 bg-rose-500/10 text-rose-300";
    case "DISPENSED":
    case "SUCCEEDED":
    case "REFUNDED":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-300";
    case "PENDING":
      return "border-sky-500/40 bg-sky-500/10 text-sky-300";
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

export default function ReviewsPage() {
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const [filter, setFilter] = useState<QueueFilter>("ALL");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Resolve UNCERTAIN modal state
  const [resolvingOrder, setResolvingOrder] = useState<ReviewQueueItem | null>(
    null
  );
  const [decision, setDecision] = useState<ReviewDecision>("FAILED");
  const [evidence, setEvidence] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  // Request Refund modal state
  const [refundingOrder, setRefundingOrder] = useState<ReviewQueueItem | null>(
    null
  );
  const [refundReason, setRefundReason] = useState<string>("");
  const [refundRequestKey, setRefundRequestKey] = useState<string>("");
  const [submittingRefund, setSubmittingRefund] = useState<boolean>(false);

  // Row-level busy refund id
  const [busyRefundId, setBusyRefundId] = useState<number | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [queueData, refundData] = await Promise.all([
        getReviewQueue(signal),
        listRefunds(signal),
      ]);
      if (!signal?.aborted) {
        setQueue(queueData);
        setRefunds(refundData);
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
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const filteredQueue = queue.filter((item) =>
    filter === "ALL" ? true : item.status === filter
  );

  async function handleResolveSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resolvingOrder) return;
    if (!evidence.trim() || !note.trim()) {
      setError("Both evidence and note are required to resolve an UNCERTAIN order.");
      return;
    }

    setSubmittingReview(true);
    setError(null);
    setNotice(null);
    try {
      await resolveUncertainOrder(resolvingOrder.orderId, {
        decision,
        evidence: evidence.trim(),
        note: note.trim(),
      });
      setNotice(
        `Order #${resolvingOrder.orderId} resolved as ${decision}. No new dispense command was issued.`
      );
      setResolvingOrder(null);
      setEvidence("");
      setNote("");
      await loadData();
    } catch (err: unknown) {
      setError(formatError(err));
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleRefundSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!refundingOrder) return;
    if (!refundReason.trim()) {
      setError("A refund reason is required.");
      return;
    }

    setSubmittingRefund(true);
    setError(null);
    setNotice(null);
    try {
      const created = await requestOrderRefund(refundingOrder.orderId, {
        reason: refundReason.trim(),
        requestKey: refundRequestKey.trim() || undefined,
      });
      setNotice(
        `Refund ${created.refundReference} created for Order #${refundingOrder.orderId} (${created.status}).`
      );
      setRefundingOrder(null);
      setRefundReason("");
      setRefundRequestKey("");
      await loadData();
    } catch (err: unknown) {
      setError(formatError(err));
    } finally {
      setSubmittingRefund(false);
    }
  }

  async function handleRetryRefund(refundId: number) {
    setBusyRefundId(refundId);
    setError(null);
    setNotice(null);
    try {
      const updated = await retryRefund(refundId);
      setNotice(
        `Refund ${updated.refundReference} retried (attempt #${updated.attempt}).`
      );
      await loadData();
    } catch (err: unknown) {
      setError(formatError(err));
    } finally {
      setBusyRefundId(null);
    }
  }

  async function handleSimulateRefund(
    refundId: number,
    outcome: "SUCCEEDED" | "FAILED"
  ) {
    setBusyRefundId(refundId);
    setError(null);
    setNotice(null);
    try {
      const updated = await simulateRefundOutcome(refundId, { outcome });
      setNotice(
        `Simulated ${outcome} for refund ${updated.refundReference}.`
      );
      await loadData();
    } catch (err: unknown) {
      setError(formatError(err));
    } finally {
      setBusyRefundId(null);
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
            ScentStation · S08 Manual Review & Refund
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Review Queue & Refund Workflow
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Resolve UNCERTAIN dispense results with immutable evidence and
            initiate or retry refunds for FAILED orders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 disabled:opacity-60 sm:self-center"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Loading..." : "Refresh"}
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p className="font-mono text-xs">{error}</p>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <p className="text-xs">{notice}</p>
        </div>
      )}

      {/* Review Queue Section */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-slate-100">
              Orders Requiring Attention ({filteredQueue.length})
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {(["ALL", "UNCERTAIN", "FAILED"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  filter === tab
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                    : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Machine / Slot</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Failure / Note</th>
                <th className="px-4 py-3">Refund</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading review queue...
                  </td>
                </tr>
              ) : filteredQueue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No orders currently in {filter === "ALL" ? "review queue" : filter}.
                  </td>
                </tr>
              ) : (
                filteredQueue.map((item) => (
                  <tr key={item.orderId} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-100">
                        #{item.orderId}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {item.paymentRef}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${statusBadgeClass(item.status)}`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      M#{item.machineId} · Slot #{item.slotId}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-200">
                      {formatMoney(item.priceSnapshot, item.currency)}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-400">
                      {item.failureReason || item.reviewNote || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {item.refundStatus ? (
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-xs ${statusBadgeClass(item.refundStatus)}`}
                        >
                          #{item.refundId} · {item.refundStatus}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.status === "UNCERTAIN" && (
                        <button
                          type="button"
                          onClick={() => {
                            setResolvingOrder(item);
                            setDecision("FAILED");
                            setEvidence("");
                            setNote("");
                          }}
                          className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
                        >
                          Resolve
                        </button>
                      )}
                      {item.status === "FAILED" && !item.refundId && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundingOrder(item);
                            setRefundReason(
                              item.failureReason ?? "Dispense failed after payment"
                            );
                            setRefundRequestKey(`REFUND-ORDER-${item.orderId}`);
                          }}
                          className="rounded-lg border border-sky-500/50 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
                        >
                          Request Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Refunds Section */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-sky-400" />
          <h2 className="text-lg font-semibold text-slate-100">
            Refund Ledger ({refunds.length})
          </h2>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Refund Ref</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Attempt</th>
                <th className="px-4 py-3">Reason / Result</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading refunds...
                  </td>
                </tr>
              ) : refunds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No refund requests recorded yet.
                  </td>
                </tr>
              ) : (
                refunds.map((refund) => (
                  <tr key={refund.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-slate-100">
                        {refund.refundReference}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        key: {refund.requestKey}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      #{refund.orderId}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-200">
                      {formatMoney(refund.amount, refund.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${statusBadgeClass(refund.status)}`}
                      >
                        {refund.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      #{refund.attempt}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs text-slate-400">
                      <div>{refund.reason}</div>
                      {refund.resultCode && (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          code: {refund.resultCode}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {refund.status === "FAILED" && (
                          <button
                            type="button"
                            disabled={busyRefundId === refund.id}
                            onClick={() => void handleRetryRefund(refund.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Retry
                          </button>
                        )}
                        {refund.status === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={busyRefundId === refund.id}
                              onClick={() =>
                                void handleSimulateRefund(refund.id, "SUCCEEDED")
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              Sim OK
                            </button>
                            <button
                              type="button"
                              disabled={busyRefundId === refund.id}
                              onClick={() =>
                                void handleSimulateRefund(refund.id, "FAILED")
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                            >
                              Sim Fail
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Resolve UNCERTAIN Modal */}
      {resolvingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-100">
                  Resolve UNCERTAIN Order #{resolvingOrder.orderId}
                </h3>
                <p className="text-xs text-slate-400">
                  Immutable review decision — never re-issues a dispense command.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResolvingOrder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleResolveSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Final Decision
                </label>
                <select
                  value={decision}
                  onChange={(e) =>
                    setDecision(e.target.value as ReviewDecision)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                >
                  <option value="FAILED">FAILED (Eligible for refund)</option>
                  <option value="DISPENSED">DISPENSED (Spray confirmed)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Evidence (required)
                </label>
                <textarea
                  required
                  rows={3}
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="Telemetry weight delta, CCTV check, or device log reference..."
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Review Note (required)
                </label>
                <input
                  type="text"
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Short summary recorded on order"
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setResolvingOrder(null)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  {submittingReview ? "Saving..." : "Submit Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Refund Modal */}
      {refundingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-100">
                  Request Refund for Order #{refundingOrder.orderId}
                </h3>
                <p className="text-xs text-slate-400">
                  Amount:{" "}
                  {formatMoney(
                    refundingOrder.priceSnapshot,
                    refundingOrder.currency
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundingOrder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRefundSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Idempotency Request Key
                </label>
                <input
                  type="text"
                  value={refundRequestKey}
                  onChange={(e) => setRefundRequestKey(e.target.value)}
                  placeholder={`REFUND-ORDER-${refundingOrder.orderId}`}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
                  Reason (required)
                </label>
                <textarea
                  required
                  rows={3}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Reason for refunding customer..."
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRefundingOrder(null)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund}
                  className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
                >
                  {submittingRefund ? "Submitting..." : "Create Refund"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
