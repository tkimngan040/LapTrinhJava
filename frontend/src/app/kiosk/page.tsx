"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "react-qr-code";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  HelpCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  cancelKioskOrder,
  createKioskOrder,
  getKioskMenu,
  getKioskOrderStatus,
  simulateDevPayment,
  type KioskMenuResponse,
  type KioskSlotItem,
  type OrderResponse,
} from "@/lib/kiosk-api";
import type { OrderStatus } from "@/lib/types";

const PRESET_DEVICES = ["ma-device-001", "ls-device-001", "ma-device-002"] as const;

const ACTIVE_POLL_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  "PENDING",
  "PAID",
  "DISPENSING",
]);

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.status === 401) {
      return "Authentication required for dev payment simulation. Sign in first or send a signed webhook to /api/payments/webhook.";
    }
    return err.status > 0
      ? `[${err.status} ${err.code}] ${err.message}`
      : err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error occurred.";
}

function formatPrice(amount: number | null, currency: string): string {
  if (amount === null) {
    return "—";
  }
  return new Intl.NumberFormat("vi-VN").format(amount) + " " + currency;
}

function statusBadgeClass(status: OrderStatus): string {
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

interface ProgressStep {
  key: string;
  label: string;
  reached: boolean;
  active: boolean;
  error: boolean;
}

function buildSteps(status: OrderStatus): ProgressStep[] {
  const isTerminalError =
    status === "FAILED" || status === "CANCELLED" || status === "EXPIRED";
  const isUncertain = status === "UNCERTAIN";

  return [
    {
      key: "PENDING",
      label: "Order Created",
      reached: true,
      active: status === "PENDING",
      error: status === "CANCELLED" || status === "EXPIRED",
    },
    {
      key: "PAID",
      label: "Paid",
      reached:
        status === "PAID" ||
        status === "DISPENSING" ||
        status === "DISPENSED" ||
        status === "FAILED" ||
        status === "UNCERTAIN" ||
        status === "REFUNDED",
      active: status === "PAID",
      error: false,
    },
    {
      key: "DISPENSING",
      label: "Dispensing",
      reached:
        status === "DISPENSING" ||
        status === "DISPENSED" ||
        status === "FAILED" ||
        status === "UNCERTAIN" ||
        status === "REFUNDED",
      active: status === "DISPENSING",
      error: false,
    },
    {
      key: "OUTCOME",
      label: isUncertain
        ? "Uncertain (Review)"
        : isTerminalError
          ? status
          : status === "REFUNDED"
            ? "Refunded"
            : "Dispensed",
      reached:
        status === "DISPENSED" ||
        isTerminalError ||
        isUncertain ||
        status === "REFUNDED",
      active:
        status === "DISPENSED" ||
        isTerminalError ||
        isUncertain ||
        status === "REFUNDED",
      error: isTerminalError || isUncertain,
    },
  ];
}

export default function KioskPage() {
  const [deviceInput, setDeviceInput] = useState<string>("ma-device-001");
  const [activeDeviceId, setActiveDeviceId] = useState<string>("ma-device-001");
  const [menu, setMenu] = useState<KioskMenuResponse | null>(null);
  const [loadingMenu, setLoadingMenu] = useState<boolean>(true);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [activeOrder, setActiveOrder] = useState<OrderResponse | null>(null);
  const [creatingSlotId, setCreatingSlotId] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadMenu = useCallback(
    async (deviceId: string, signal?: AbortSignal) => {
      setLoadingMenu(true);
      setMenuError(null);
      try {
        const data = await getKioskMenu(deviceId, signal);
        if (!signal?.aborted) {
          setMenu(data);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setMenu(null);
          setMenuError(formatError(err));
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingMenu(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadMenu(activeDeviceId, controller.signal);
    return () => controller.abort();
  }, [activeDeviceId, loadMenu]);

  // Poll order status while order is in PENDING / PAID / DISPENSING
  useEffect(() => {
    if (!activeOrder || !ACTIVE_POLL_STATUSES.has(activeOrder.status)) {
      return;
    }

    const controller = new AbortController();
    const intervalId = window.setInterval(async () => {
      try {
        const updated = await getKioskOrderStatus(
          activeOrder.orderId,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setActiveOrder(updated);
        }
      } catch {
        // Ignore transient poll errors; next tick will retry
      }
    }, 2000);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [activeOrder?.orderId, activeOrder?.status]);

  // 1-second countdown ticker while PENDING
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== "PENDING") {
      return;
    }
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeOrder?.orderId, activeOrder?.status]);

  const remainingSeconds = useMemo(() => {
    if (!activeOrder || activeOrder.status !== "PENDING") {
      return null;
    }
    const expiresMs = Date.parse(activeOrder.expiresAt);
    if (Number.isNaN(expiresMs)) {
      return null;
    }
    return Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
  }, [activeOrder, nowMs]);

  const handleSelectDevice = (deviceId: string) => {
    const trimmed = deviceId.trim();
    if (!trimmed) {
      return;
    }
    setDeviceInput(trimmed);
    setActiveDeviceId(trimmed);
    setActiveOrder(null);
    setActionError(null);
  };

  const handleCreateOrder = async (slot: KioskSlotItem) => {
    if (!menu) {
      return;
    }
    setCreatingSlotId(slot.slotId);
    setActionError(null);
    try {
      const created = await createKioskOrder({
        deviceId: menu.deviceId,
        slotId: slot.slotId,
      });
      setActiveOrder(created);
      setNowMs(Date.now());
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setCreatingSlotId(null);
    }
  };

  const handleSimulatePayment = async (succeed: boolean) => {
    if (!activeOrder) {
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      await simulateDevPayment(activeOrder.paymentRef, succeed);
      const updated = await getKioskOrderStatus(activeOrder.orderId);
      setActiveOrder(updated);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!activeOrder) {
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      const cancelled = await cancelKioskOrder(activeOrder.orderId);
      setActiveOrder(cancelled);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const steps = activeOrder ? buildSteps(activeOrder.status) : [];

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S15 · ScentStation Kiosk
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Perfume Sampling Kiosk
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Select a fragrance slot, scan the QR code to pay, and watch the live
            dispense status.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSelectDevice(deviceInput);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={deviceInput}
            onChange={(e) => setDeviceInput(e.target.value)}
            placeholder="Device ID (e.g. KIOSK-001)"
            aria-label="Kiosk Device ID"
            className="w-44 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loadingMenu}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loadingMenu ? "animate-spin" : ""}`}
            />
            Load Menu
          </button>
        </form>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
          Quick Devices:
        </span>
        {PRESET_DEVICES.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => handleSelectDevice(preset)}
            className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
              activeDeviceId === preset
                ? "border-amber-400 bg-amber-400/15 text-amber-300"
                : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p>{actionError}</p>
        </div>
      )}

      {activeOrder && (
        <section
          aria-label="Active Order"
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-slate-100">
                  Order #{activeOrder.orderId}
                </h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${statusBadgeClass(
                    activeOrder.status
                  )}`}
                >
                  {activeOrder.status}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-400">
                Payment Ref: {activeOrder.paymentRef} · Amount:{" "}
                {formatPrice(activeOrder.priceSnapshot, activeOrder.currency)}
              </p>
            </div>

            {!ACTIVE_POLL_STATUSES.has(activeOrder.status) && (
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                New Order
              </button>
            )}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            {steps.map((step, index) => (
              <div
                key={step.key}
                className={`rounded-xl border p-3 text-xs ${
                  step.error
                    ? "border-rose-500/40 bg-rose-950/30 text-rose-200"
                    : step.active
                      ? "border-amber-400/60 bg-amber-500/10 text-amber-200"
                      : step.reached
                        ? "border-emerald-500/40 bg-emerald-950/20 text-emerald-300"
                        : "border-slate-800 bg-slate-950/50 text-slate-500"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono">0{index + 1}</span>
                  {step.active && ACTIVE_POLL_STATUSES.has(activeOrder.status) ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : step.error ? (
                    <XCircle className="h-3.5 w-3.5" />
                  ) : step.reached ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                </div>
                <p className="mt-2 font-semibold">{step.label}</p>
              </div>
            ))}
          </div>

          {activeOrder.status === "PENDING" && (
            <div className="mt-6 grid gap-6 md:grid-cols-[220px_1fr]">
              <div className="flex flex-col items-center justify-center rounded-xl bg-white p-4">
                <QRCode value={activeOrder.qrPayload} size={176} />
              </div>

              <div className="flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-200">
                    Scan QR code to pay{" "}
                    <span className="text-amber-300">
                      {formatPrice(
                        activeOrder.priceSnapshot,
                        activeOrder.currency
                      )}
                    </span>
                  </p>
                  <p className="break-all rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-400">
                    {activeOrder.qrPayload}
                  </p>
                  {remainingSeconds !== null && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      Expires in{" "}
                      <span className="font-mono font-semibold text-slate-200">
                        {Math.floor(remainingSeconds / 60)}:
                        {String(remainingSeconds % 60).padStart(2, "0")}
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSimulatePayment(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    <CreditCard className="h-4 w-4" />
                    {actionBusy ? "Processing..." : "Simulate Payment (Dev)"}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleSimulatePayment(false)}
                    className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    Simulate Payment Failed
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleCancelOrder()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    Cancel Order
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeOrder.status === "DISPENSING" && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-4 text-sm text-indigo-200">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              <span>
                Dispense command sent to machine. Waiting for device
                confirmation...
              </span>
            </div>
          )}

          {activeOrder.status === "DISPENSED" && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-sm text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <span>Fragrance dispensed! Enjoy your scent sample.</span>
            </div>
          )}

          {activeOrder.status === "UNCERTAIN" && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-orange-500/40 bg-orange-950/30 p-4 text-sm text-orange-200">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
              <div>
                <p className="font-semibold">
                  Dispense outcome is uncertain — queued for operator review.
                </p>
                {activeOrder.failureReason && (
                  <p className="mt-1 text-xs text-orange-300/80">
                    {activeOrder.failureReason}
                  </p>
                )}
              </div>
            </div>
          )}

          {(activeOrder.status === "FAILED" ||
            activeOrder.status === "CANCELLED" ||
            activeOrder.status === "EXPIRED") && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold">
                  Order ended with status {activeOrder.status}.
                </p>
                {activeOrder.failureReason && (
                  <p className="mt-1 text-xs text-rose-300/80">
                    {activeOrder.failureReason}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {loadingMenu ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 py-16 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          Loading menu for {activeDeviceId}...
        </div>
      ) : menuError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-6 text-sm text-rose-200"
        >
          <p className="font-semibold">Could not load kiosk menu</p>
          <p className="mt-1 font-mono text-xs text-rose-300/90">{menuError}</p>
        </div>
      ) : !menu || menu.slots.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No fragrance slots are configured on machine{" "}
          <span className="font-mono text-slate-200">{activeDeviceId}</span>.
        </div>
      ) : (
        <section aria-label="Fragrance Menu" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono font-semibold text-slate-100">
                {menu.deviceId}
              </span>
              <span className="text-slate-500">SN: {menu.serialNumber}</span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono ${
                  menu.connectivityStatus === "ONLINE"
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-rose-500/15 text-rose-300"
                }`}
              >
                {menu.connectivityStatus}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono ${
                  menu.operatingStatus === "ACTIVE"
                    ? "bg-sky-500/15 text-sky-300"
                    : "bg-amber-500/15 text-amber-300"
                }`}
              >
                {menu.operatingStatus}
              </span>
            </div>
            <span className="text-slate-400">
              {menu.acceptingOrders
                ? "Accepting orders"
                : "Temporarily unavailable"}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {menu.slots.map((slot) => {
              const isCreating = creatingSlotId === slot.slotId;
              const disabled =
                !slot.available ||
                isCreating ||
                (activeOrder !== null &&
                  ACTIVE_POLL_STATUSES.has(activeOrder.status));

              return (
                <article
                  key={slot.slotId}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                        Slot #{slot.slotNumber}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                          slot.available
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-800 text-slate-500"
                        }`}
                      >
                        {slot.status}
                      </span>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                      <h3 className="text-base font-semibold text-slate-100">
                        {slot.productName ?? "Empty Slot"}
                      </h3>
                    </div>

                    {slot.fragranceNotes && (
                      <p className="mt-2 text-xs text-amber-200/80">
                        {slot.fragranceNotes}
                      </p>
                    )}

                    {slot.description && (
                      <p className="mt-2 line-clamp-3 text-xs text-slate-400">
                        {slot.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-6 space-y-3 border-t border-slate-800 pt-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-slate-500">Per spray</span>
                      <span className="font-mono text-base font-bold text-slate-50">
                        {formatPrice(slot.price, slot.currency)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void handleCreateOrder(slot)}
                      className="w-full rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {isCreating
                        ? "Creating Order..."
                        : slot.available
                          ? "Select & Pay"
                          : "Unavailable"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
