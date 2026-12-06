"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Droplet,
  RefreshCw,
  Repeat,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  installBottle,
  listBottles,
  listStockLevels,
  refillSlot,
  removeBottle,
  replaceBottle,
  type BottleResponse,
  type StockLevelResponse,
} from "@/lib/inventory-api";

type SlotActionMode = "install" | "refill" | "replace" | "remove";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error occurred.";
}

export default function RefillPage() {
  const [levels, setLevels] = useState<StockLevelResponse[]>([]);
  const [availableBottles, setAvailableBottles] = useState<BottleResponse[]>([]);
  const [lowStockOnly, setLowStockOnly] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [modal, setModal] = useState<{
    slot: StockLevelResponse;
    mode: SlotActionMode;
  } | null>(null);
  const [selectedBottleId, setSelectedBottleId] = useState<string>("");
  const [addedMl, setAddedMl] = useState<string>("50");
  const [reason, setReason] = useState<string>("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stockList, bottleList] = await Promise.all([
        listStockLevels({ lowStockOnly }),
        listBottles({ status: "AVAILABLE" }),
      ]);
      setLevels(stockList);
      setAvailableBottles(bottleList.filter((b) => b.slotId === null));
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [lowStockOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleActionSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modal) return;
    setSubmitting(true);
    setError(null);
    try {
      const slotId = modal.slot.slotId;
      const cleanReason = reason.trim() || undefined;
      if (modal.mode === "install") {
        await installBottle(slotId, {
          bottleId: Number.parseInt(selectedBottleId, 10),
          reason: cleanReason,
        });
      } else if (modal.mode === "replace") {
        await replaceBottle(slotId, {
          bottleId: Number.parseInt(selectedBottleId, 10),
          reason: cleanReason,
        });
      } else if (modal.mode === "refill") {
        await refillSlot(slotId, {
          addedMl: Number.parseInt(addedMl, 10),
          reason: cleanReason,
        });
      } else {
        await removeBottle(slotId, { reason: cleanReason });
      }
      setModal(null);
      setSelectedBottleId("");
      setAddedMl("50");
      setReason("");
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
            S10 · Field Operations
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Slot Refill &amp; Bottle Servicing
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Install, refill, replace, or remove fragrance bottles across machine slots.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-amber-500"
            />
            Low-stock slots only
          </label>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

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
          Loading slot stock levels...
        </div>
      ) : levels.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          {lowStockOnly ? "All slots are above their low-stock thresholds." : "No machine slots found."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {levels.map((slot) => {
            const pct = Math.min(100, Math.max(0, Math.round(slot.fillPercentage)));
            const barColor = slot.lowStock
              ? slot.remainingQuantityMl <= 0
                ? "bg-rose-500"
                : "bg-amber-400"
              : "bg-emerald-400";
            return (
              <div
                key={slot.slotId}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-100">
                        {slot.machineSerial} · Slot #{slot.slotNumber}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {slot.productName ?? "Unassigned Product"} · Device {slot.deviceId}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                        slot.lowStock
                          ? "border-amber-500/40 bg-amber-950/50 text-amber-300"
                          : "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                      }`}
                    >
                      {slot.slotStatus}
                    </span>
                  </div>

                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>
                        {slot.bottleCode ? `Bottle ${slot.bottleCode}` : "No bottle installed"}
                      </span>
                      <span className="font-mono">
                        {slot.remainingQuantityMl} / {slot.initialQuantityMl} ml (min{" "}
                        {slot.lowStockThresholdMl} ml)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {slot.bottleId === null ? (
                    <button
                      type="button"
                      onClick={() => {
                        setModal({ slot, mode: "install" });
                        setSelectedBottleId(
                          availableBottles[0] ? String(availableBottles[0].bottleId) : ""
                        );
                        setReason("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      Install Bottle
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setModal({ slot, mode: "refill" });
                          setAddedMl("50");
                          setReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Droplet className="h-3.5 w-3.5" />
                        Refill
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModal({ slot, mode: "replace" });
                          setSelectedBottleId(
                            availableBottles[0] ? String(availableBottles[0].bottleId) : ""
                          );
                          setReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
                      >
                        <Repeat className="h-3.5 w-3.5" />
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModal({ slot, mode: "remove" });
                          setReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                      >
                        <ArrowUpFromLine className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleActionSubmit(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">
              {modal.mode === "install"
                ? `Install Bottle on Slot #${modal.slot.slotNumber}`
                : modal.mode === "refill"
                  ? `Refill Slot #${modal.slot.slotNumber}`
                  : modal.mode === "replace"
                    ? `Replace Bottle on Slot #${modal.slot.slotNumber}`
                    : `Remove Bottle from Slot #${modal.slot.slotNumber}`}
            </h2>

            {(modal.mode === "install" || modal.mode === "replace") && (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Select Available Bottle
                </label>
                {availableBottles.length > 0 ? (
                  <select
                    required
                    value={selectedBottleId}
                    onChange={(e) => setSelectedBottleId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="">-- Choose a bottle --</option>
                    {availableBottles.map((b) => (
                      <option key={b.bottleId} value={b.bottleId}>
                        {b.bottleCode} ({b.remainingQuantityMl} ml)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    required
                    min={1}
                    value={selectedBottleId}
                    onChange={(e) => setSelectedBottleId(e.target.value)}
                    placeholder="Enter Bottle ID"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                )}
              </div>
            )}

            {modal.mode === "refill" && (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Volume Added (ml)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={addedMl}
                  onChange={(e) => setAddedMl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Service Note (optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Scheduled refill / bottle swap"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
