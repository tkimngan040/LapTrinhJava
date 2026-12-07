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
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { useI18n, type Language } from "@/lib/i18n";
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

const DEFAULT_DEVICE_ID = "ma-device-001";

const ACTIVE_POLL_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  "PENDING",
  "PAID",
  "DISPENSING",
]);

const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  "DISPENSED",
  "UNCERTAIN",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
  "REFUNDED",
]);

const UNSUCCESSFUL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  "UNCERTAIN",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
  "REFUNDED",
]);

function formatError(err: unknown, lang: Language): string {
  if (err instanceof ApiClientError) {
    return lang === "vi"
      ? err.status >= 500
        ? "Hệ thống đang gặp sự cố. Vui lòng thử lại sau."
        : "Không thể hoàn tất yêu cầu. Vui lòng thử lại hoặc nhờ nhân viên hỗ trợ."
      : err.status >= 500
        ? "The service is temporarily unavailable. Please try again."
        : "We couldn't complete your request. Please try again or ask a staff member for help.";
  }
  return lang === "vi"
    ? "Đã có lỗi xảy ra. Vui lòng thử lại."
    : "Something went wrong. Please try again.";
}

function formatPrice(
  amount: number | null,
  currency: string,
  lang: Language
): string {
  if (amount === null) {
    return "—";
  }
  return new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US").format(amount) + " " + currency;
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

function buildSteps(status: OrderStatus, lang: Language): ProgressStep[] {
  const isTerminalError =
    status === "FAILED" || status === "CANCELLED" || status === "EXPIRED";
  const isUncertain = status === "UNCERTAIN";
  const isVietnamese = lang === "vi";

  return [
    {
      key: "PENDING",
      label: isVietnamese ? "Tạo đơn" : "Order created",
      reached: true,
      active: status === "PENDING",
      error: status === "CANCELLED" || status === "EXPIRED",
    },
    {
      key: "PAID",
      label: isVietnamese ? "Thanh toán" : "Payment",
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
      label: isVietnamese ? "Chuẩn bị" : "Preparing sample",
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
        ? isVietnamese ? "Cần hỗ trợ" : "Staff assistance"
        : isTerminalError
          ? isVietnamese ? "Chưa hoàn tất" : "Not completed"
          : status === "REFUNDED"
            ? isVietnamese ? "Đã hoàn tiền" : "Refunded"
            : isVietnamese ? "Hoàn tất" : "Complete",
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
  const { lang, setLang, t } = useI18n();
  const [activeDeviceId, setActiveDeviceId] =
    useState<string>(DEFAULT_DEVICE_ID);
  const [menu, setMenu] = useState<KioskMenuResponse | null>(null);
  const [loadingMenu, setLoadingMenu] = useState<boolean>(true);
  const [menuError, setMenuError] = useState<unknown>(null);

  const [activeOrder, setActiveOrder] = useState<OrderResponse | null>(null);
  const [creatingSlotId, setCreatingSlotId] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const activeOrderId = activeOrder?.orderId;
  const activeOrderStatus = activeOrder?.status;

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
          setMenuError(err);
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
    const configuredDeviceId = new URLSearchParams(window.location.search)
      .get("deviceId")
      ?.trim();
    if (configuredDeviceId) {
      setActiveDeviceId(configuredDeviceId);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadMenu(activeDeviceId, controller.signal);
    return () => controller.abort();
  }, [activeDeviceId, loadMenu]);

  // Poll order status while order is in PENDING / PAID / DISPENSING
  useEffect(() => {
    if (
      activeOrderId === undefined ||
      !activeOrderStatus ||
      !ACTIVE_POLL_STATUSES.has(activeOrderStatus)
    ) {
      return;
    }

    const controller = new AbortController();
    const intervalId = window.setInterval(async () => {
      try {
        const updated = await getKioskOrderStatus(
          activeOrderId,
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
  }, [activeOrderId, activeOrderStatus]);

  // 1-second countdown ticker while PENDING
  useEffect(() => {
    if (activeOrderStatus !== "PENDING") {
      return;
    }
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeOrderId, activeOrderStatus]);

  useEffect(() => {
    if (
      activeOrderId === undefined ||
      !activeOrderStatus ||
      !TERMINAL_ORDER_STATUSES.has(activeOrderStatus)
    ) {
      return;
    }

    const timeout = window.setTimeout(() => setActiveOrder(null), 10_000);
    return () => window.clearTimeout(timeout);
  }, [activeOrderId, activeOrderStatus]);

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
      setActionError(err);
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
      setActionError(err);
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
      setActionError(err);
    } finally {
      setActionBusy(false);
    }
  };

  const steps = activeOrder ? buildSteps(activeOrder.status, lang) : [];
  const showUnsuccessfulOrderPopup =
    activeOrder !== null &&
    UNSUCCESSFUL_ORDER_STATUSES.has(activeOrder.status);
  const visibleSlots = menu?.slots.filter((slot) => slot.productName) ?? [];

  return (
    <main data-no-i18n className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-5 py-8 sm:px-8 sm:py-10">
      <header className="flex flex-col gap-2 border-b border-slate-800 pb-6">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
            ScentStation
          </p>
          <div
            className="inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-900 p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label={t("Chọn ngôn ngữ", "Choose language")}
          >
            <button
              type="button"
              onClick={() => setLang("vi")}
              aria-pressed={lang === "vi"}
              className={`rounded-md px-2 py-1 transition-colors ${
                lang === "vi"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={`rounded-md px-2 py-1 transition-colors ${
                lang === "en"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              EN
            </button>
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
            {t("Khám phá mùi hương", "Discover your fragrance")}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {t(
              "Chọn mùi hương bạn yêu thích và trải nghiệm ngay tại đây.",
              "Choose your favorite fragrance and enjoy a sample."
            )}
          </p>
        </div>
      </header>

      {actionError !== null && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p>{formatError(actionError, lang)}</p>
        </div>
      )}

      {showUnsuccessfulOrderPopup && activeOrder && (
        <div
          className="pointer-events-none fixed right-4 top-4 z-50 w-[calc(100vw-2rem)] max-w-md"
          role="alert"
          aria-labelledby="kiosk-order-result-title"
          aria-describedby="kiosk-order-result-message"
          aria-atomic="true"
        >
          <section className="pointer-events-auto relative rounded-2xl border border-rose-500/40 bg-slate-900 p-3 pr-10 text-rose-100 shadow-2xl shadow-black/50">
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              aria-label={t("Đóng thông báo", "Close notification")}
              className="absolute right-2 top-2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <h2
                  id="kiosk-order-result-title"
                  className="text-base font-semibold leading-5 text-rose-100"
                >
                  {activeOrder.status === "UNCERTAIN"
                    ? t("Cần nhân viên hỗ trợ", "Staff assistance needed")
                    : activeOrder.status === "REFUNDED"
                      ? t("Đã hoàn tiền", "Payment refunded")
                      : t("Đơn hàng chưa hoàn tất", "Order not completed")}
                </h2>
                <p
                  id="kiosk-order-result-message"
                  className="mt-1 text-xs leading-4 text-slate-300"
                >
                  {activeOrder.status === "UNCERTAIN"
                    ? t(
                        "Chưa thể xác nhận kết quả lấy mẫu. Vui lòng nhờ nhân viên hỗ trợ.",
                        "We couldn't confirm the sample result. Please ask a staff member for help."
                      )
                    : activeOrder.status === "REFUNDED"
                      ? t(
                          "Khoản thanh toán đã được hoàn lại. Vui lòng nhờ nhân viên hỗ trợ nếu bạn cần thêm thông tin.",
                          "Your payment has been refunded. Please ask a staff member if you need more information."
                        )
                      : t(
                          "Giao dịch không thành công. Vui lòng thử lại hoặc nhờ nhân viên hỗ trợ.",
                          "The transaction wasn't completed. Please try again or ask a staff member for help."
                        )}
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeOrder && !showUnsuccessfulOrderPopup && (
        <section
          aria-label={t("Đơn hàng hiện tại", "Current order")}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-slate-100">
                  {t("Trạng thái đơn hàng", "Order status")}
                </h2>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${statusBadgeClass(
                    activeOrder.status
                  )}`}
                >
                  {activeOrder.status === "PENDING"
                    ? t("Chờ thanh toán", "Awaiting payment")
                    : activeOrder.status === "PAID"
                      ? t("Đã thanh toán", "Paid")
                      : activeOrder.status === "DISPENSING"
                        ? t("Đang chuẩn bị", "Preparing")
                        : activeOrder.status === "DISPENSED"
                          ? t("Hoàn tất", "Complete")
                          : activeOrder.status === "UNCERTAIN"
                            ? t("Cần hỗ trợ", "Staff assistance")
                            : activeOrder.status === "REFUNDED"
                              ? t("Đã hoàn tiền", "Refunded")
                              : t("Đơn hàng đã kết thúc", "Order ended")}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {t("Tổng thanh toán: ", "Total: ")}
                {formatPrice(activeOrder.priceSnapshot, activeOrder.currency, lang)}
              </p>
            </div>

            {!ACTIVE_POLL_STATUSES.has(activeOrder.status) && (
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
              >
                {t("Chọn mùi hương khác", "Choose another fragrance")}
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
                    {t("Quét mã QR để thanh toán ", "Scan the QR code to pay ")}
                    <span className="text-amber-300">
                      {formatPrice(
                        activeOrder.priceSnapshot,
                        activeOrder.currency,
                        lang
                      )}
                    </span>
                  </p>
                  {remainingSeconds !== null && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-amber-400" />
                      {t("Mã thanh toán hết hạn sau ", "Payment expires in ")}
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
                    {actionBusy
                      ? t("Đang xử lý...", "Processing...")
                      : t("Thanh toán demo", "Demo payment")}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleCancelOrder()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    {t("Hủy đơn", "Cancel order")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeOrder.status === "DISPENSING" && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-4 text-sm text-indigo-200">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              <span>
                {t(
                  "Đang chuẩn bị mẫu thử. Vui lòng chờ trong giây lát...",
                  "Your sample is being prepared. Please wait..."
                )}
              </span>
            </div>
          )}

          {activeOrder.status === "DISPENSED" && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-sm text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <span>
                {t(
                  "Mẫu thử đã sẵn sàng. Chúc bạn có trải nghiệm thú vị!",
                  "Your sample is ready. Enjoy your fragrance!"
                )}
              </span>
            </div>
          )}

          {activeOrder.status === "UNCERTAIN" && (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-orange-500/40 bg-orange-950/30 p-4 text-sm text-orange-200">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
              <div>
                <p className="font-semibold">
                  {t(
                    "Chưa thể xác nhận kết quả. Vui lòng nhờ nhân viên hỗ trợ.",
                    "We couldn't confirm the result. Please ask a staff member for help."
                  )}
                </p>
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
                  {t(
                    "Đơn hàng chưa hoàn tất. Bạn có thể thử lại hoặc nhờ nhân viên hỗ trợ.",
                    "Your order wasn't completed. Please try again or ask a staff member for help."
                  )}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {activeOrder && ACTIVE_POLL_STATUSES.has(activeOrder.status) ? null : loadingMenu ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 py-16 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          {t("Đang tải danh sách mùi hương...", "Loading fragrances...")}
        </div>
      ) : menuError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-6 text-sm text-rose-200"
        >
          <p className="font-semibold">
            {t("Chưa thể tải danh sách mùi hương", "Couldn't load fragrances")}
          </p>
          <p className="mt-1">{formatError(menuError, lang)}</p>
        </div>
      ) : !menu || visibleSlots.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          {t(
            "Hiện chưa có mùi hương khả dụng. Vui lòng quay lại sau hoặc nhờ nhân viên hỗ trợ.",
            "No fragrances are available right now. Please come back later or ask a staff member for help."
          )}
        </div>
      ) : (
        <section
          aria-label={t("Danh sách mùi hương", "Fragrance menu")}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleSlots.map((slot) => {
              const isCreating = creatingSlotId === slot.slotId;
              const disabled =
                !menu.acceptingOrders ||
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
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
                        {t("Mẫu thử", "Sample")}
                      </span>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
                      <h3 className="text-base font-semibold text-slate-100">
                        {slot.productName}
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
                      <span className="text-xs text-slate-500">
                        {t("Giá mỗi lần xịt", "Price per spray")}
                      </span>
                      <span className="font-mono text-base font-bold text-slate-50">
                        {formatPrice(slot.price, slot.currency, lang)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void handleCreateOrder(slot)}
                      className="w-full rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {isCreating
                        ? t("Đang tạo đơn...", "Creating order...")
                        : !menu.acceptingOrders
                          ? t("Tạm thời chưa phục vụ", "Temporarily unavailable")
                          : slot.available
                            ? t("Chọn mùi hương", "Choose fragrance")
                            : t("Tạm hết", "Out of stock")}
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
