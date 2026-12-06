"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Boxes,
  Droplets,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  adjustBottle,
  createBatch,
  createBottle,
  listBatches,
  listBottles,
  listMovements,
  type BatchResponse,
  type BottleResponse,
  type MovementResponse,
} from "@/lib/inventory-api";

type TabKey = "bottles" | "batches" | "movements";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error occurred.";
}

function bottleStatusColor(status: string): string {
  switch (status.toUpperCase()) {
    case "INSTALLED":
      return "border-emerald-500/40 bg-emerald-950/50 text-emerald-300";
    case "AVAILABLE":
      return "border-sky-500/40 bg-sky-950/50 text-sky-300";
    case "NEARLY_EMPTY":
      return "border-amber-500/40 bg-amber-950/50 text-amber-300";
    case "EMPTY":
    case "DAMAGED":
    case "EXPIRED":
      return "border-rose-500/40 bg-rose-950/50 text-rose-300";
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

export default function InventoryPage() {
  const [tab, setTab] = useState<TabKey>("bottles");
  const [batches, setBatches] = useState<BatchResponse[]>([]);
  const [bottles, setBottles] = useState<BottleResponse[]>([]);
  const [movements, setMovements] = useState<MovementResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [adjustTarget, setAdjustTarget] = useState<BottleResponse | null>(null);
  const [deltaMl, setDeltaMl] = useState<string>("");
  const [adjustReason, setAdjustReason] = useState<string>("");

  const [showBatchModal, setShowBatchModal] = useState<boolean>(false);
  const [batchProductId, setBatchProductId] = useState<string>("");
  const [batchNumber, setBatchNumber] = useState<string>("");
  const [batchQuantity, setBatchQuantity] = useState<string>("10");
  const [batchExpiry, setBatchExpiry] = useState<string>("");

  const [showBottleModal, setShowBottleModal] = useState<boolean>(false);
  const [bottleCode, setBottleCode] = useState<string>("");
  const [bottleInitialMl, setBottleInitialMl] = useState<string>("100");
  const [bottleBatchId, setBottleBatchId] = useState<string>("");
  const [bottleProductId, setBottleProductId] = useState<string>("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [batchList, bottleList, movementList] = await Promise.all([
        listBatches(),
        listBottles(),
        listMovements(),
      ]);
      setBatches(batchList);
      setBottles(bottleList);
      setMovements(movementList);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAdjustSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!adjustTarget) return;
    const parsedDelta = Number.parseInt(deltaMl, 10);
    if (Number.isNaN(parsedDelta) || parsedDelta === 0) {
      setError("Delta (ml) must be a non-zero integer.");
      return;
    }
    if (!adjustReason.trim()) {
      setError("Reason is required for manual inventory adjustment.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await adjustBottle(adjustTarget.bottleId, {
        deltaMl: parsedDelta,
        reason: adjustReason.trim(),
      });
      setAdjustTarget(null);
      setDeltaMl("");
      setAdjustReason("");
      await loadData();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateBatch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createBatch({
        productId: Number.parseInt(batchProductId, 10),
        batchNumber: batchNumber.trim(),
        quantity: Number.parseInt(batchQuantity, 10),
        expiryDate: batchExpiry || undefined,
      });
      setShowBatchModal(false);
      setBatchProductId("");
      setBatchNumber("");
      setBatchQuantity("10");
      setBatchExpiry("");
      await loadData();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateBottle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createBottle({
        bottleCode: bottleCode.trim(),
        initialQuantityMl: Number.parseInt(bottleInitialMl, 10),
        batchId: bottleBatchId ? Number.parseInt(bottleBatchId, 10) : undefined,
        productId: bottleProductId ? Number.parseInt(bottleProductId, 10) : undefined,
      });
      setShowBottleModal(false);
      setBottleCode("");
      setBottleInitialMl("100");
      setBottleBatchId("");
      setBottleProductId("");
      await loadData();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S09 · Inventory Ledger
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Fragrance Batches, Bottles &amp; Movements
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track remaining millilitres per bottle, register batches, and audit all stock movements.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowBatchModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5 text-amber-400" />
            New Batch
          </button>
          <button
            type="button"
            onClick={() => setShowBottleModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Bottle
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

      <div className="inline-flex self-start rounded-lg border border-slate-800 bg-slate-900/80 p-1">
        {(
          [
            { key: "bottles", label: `Bottles (${bottles.length})`, icon: Droplets },
            { key: "batches", label: `Batches (${batches.length})`, icon: Boxes },
            { key: "movements", label: `Movements (${movements.length})`, icon: ArrowLeftRight },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.key
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Loading inventory data...
        </div>
      ) : tab === "bottles" ? (
        bottles.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
            No bottles registered yet.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bottles.map((bottle) => {
              const pct =
                bottle.initialQuantityMl > 0
                  ? Math.min(
                      100,
                      Math.max(0, Math.round((bottle.remainingQuantityMl / bottle.initialQuantityMl) * 100))
                    )
                  : 0;
              const barColor =
                pct <= 10 ? "bg-rose-500" : pct <= 25 ? "bg-amber-400" : "bg-emerald-400";
              return (
                <div
                  key={bottle.bottleId}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-100">
                        {bottle.bottleCode}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Bottle #{bottle.bottleId}
                        {bottle.productId ? ` · Product #${bottle.productId}` : ""}
                        {bottle.slotId ? ` · Slot #${bottle.slotId}` : " · In Storage"}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${bottleStatusColor(
                        bottle.status
                      )}`}
                    >
                      {bottle.status}
                    </span>
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>Remaining Volume</span>
                      <span className="font-mono">
                        {bottle.remainingQuantityMl} / {bottle.initialQuantityMl} ml ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustTarget(bottle);
                        setDeltaMl("");
                        setAdjustReason("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
                      Manual Adjust
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : tab === "batches" ? (
        batches.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
            No batches recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-4 py-3">Batch #</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Received</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {batches.map((b) => (
                  <tr key={b.batchId}>
                    <td className="px-4 py-3 font-mono font-semibold">{b.batchNumber}</td>
                    <td className="px-4 py-3">Product #{b.productId}</td>
                    <td className="px-4 py-3 font-mono">{b.quantity}</td>
                    <td className="px-4 py-3">{b.receivedDate}</td>
                    <td className="px-4 py-3">{b.expiryDate ?? "—"}</td>
                    <td className="px-4 py-3">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : movements.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No inventory movements recorded.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Bottle</th>
                <th className="px-4 py-3">Delta (ml)</th>
                <th className="px-4 py-3">Before → After</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-200">
              {movements.map((m) => (
                <tr key={m.movementId}>
                  <td className="px-4 py-3 text-slate-400">
                    {new Date(m.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold">{m.movementType}</td>
                  <td className="px-4 py-3 font-mono">#{m.bottleId}</td>
                  <td
                    className={`px-4 py-3 font-mono font-semibold ${
                      m.quantityMl < 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {m.quantityMl > 0 ? `+${m.quantityMl}` : m.quantityMl}
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {m.quantityBeforeMl ?? "—"} → {m.quantityAfterMl ?? "—"} ml
                  </td>
                  <td className="px-4 py-3 text-slate-300">{m.reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleAdjustSubmit(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">
              Adjust Bottle {adjustTarget.bottleCode}
            </h2>
            <p className="text-xs text-slate-400">
              Current remaining volume: {adjustTarget.remainingQuantityMl} ml. Stock cannot drop
              below 0 ml.
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Volume Change (delta ml, e.g. -5 or +10)
              </label>
              <input
                type="number"
                required
                value={deltaMl}
                onChange={(e) => setDeltaMl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Reason (required)
              </label>
              <textarea
                required
                rows={3}
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                placeholder="Explain physical count difference or spillage..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Save Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {showBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleCreateBatch(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">Create Inventory Batch</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300">Product ID</label>
              <input
                type="number"
                required
                min={1}
                value={batchProductId}
                onChange={(e) => setBatchProductId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Batch Number</label>
              <input
                type="text"
                required
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                placeholder="BATCH-2026-001"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">Quantity</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={batchQuantity}
                  onChange={(e) => setBatchQuantity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Expiry Date</label>
                <input
                  type="date"
                  value={batchExpiry}
                  onChange={(e) => setBatchExpiry(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Create Batch
              </button>
            </div>
          </form>
        </div>
      )}

      {showBottleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleCreateBottle(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">Register Bottle</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300">Bottle Code</label>
              <input
                type="text"
                required
                value={bottleCode}
                onChange={(e) => setBottleCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                placeholder="BTL-2026-001"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Initial Volume (ml)
              </label>
              <input
                type="number"
                required
                min={1}
                value={bottleInitialMl}
                onChange={(e) => setBottleInitialMl(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Batch ID (optional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={bottleBatchId}
                  onChange={(e) => setBottleBatchId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Product ID (optional)
                </label>
                <input
                  type="number"
                  min={1}
                  value={bottleProductId}
                  onChange={(e) => setBottleProductId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBottleModal(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Register Bottle
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
