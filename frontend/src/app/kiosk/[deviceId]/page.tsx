"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import QRCode from "react-qr-code";
import {
    cancelKioskOrder,
    createKioskOrder,
    getKioskOrderStatus,
    getMachineMenu,
    simulateKioskPayment,
    type KioskMenu,
    type KioskOrder,
    type KioskSlot,
} from "@/lib/kiosk-api";

type Language = "en" | "vi";

const fakePaymentsEnabled = process.env.NEXT_PUBLIC_ENABLE_FAKE_PAYMENTS === "true";

const styles = {
    page: {
        minHeight: "100vh",
        padding: "1.5rem",
        color: "#F8FAFC",
        background: "#0B0D14",
        fontFamily: "Arial, sans-serif",
    },
    panel: {
        width: "min(100%, 980px)",
        margin: "0 auto",
        padding: "1.25rem",
        background: "#121622",
        border: "1px solid rgba(255,255,255,0.12)",
        borderRadius: 16,
    },
    button: {
        padding: "0.65rem 0.9rem",
        color: "#F5E6AD",
        background: "#181D2C",
        border: "1px solid rgba(212,175,55,0.45)",
        borderRadius: 8,
        cursor: "pointer",
    },
    muted: { color: "#94A3B8" },
} satisfies Record<string, React.CSSProperties>;

function priceText(price: number, currency = "VND") {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
    }).format(price);
}

function expirySeconds(expiresAt: string | null | undefined): number {
    if (!expiresAt) return 0;
    return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
}

function formatTime(seconds: number) {
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function isTerminal(status: string) {
    return ["DISPENSED", "FAILED", "UNCERTAIN", "CANCELLED", "EXPIRED"].includes(status);
}

export default function KioskPage() {
    const params = useParams<{ deviceId: string }>();
    const router = useRouter();
    const deviceId = decodeURIComponent(params.deviceId || "");
    const [language, setLanguage] = useState<Language>("vi");
    const [menu, setMenu] = useState<KioskMenu | null>(null);
    const [order, setOrder] = useState<KioskOrder | null>(null);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [secondsRemaining, setSecondsRemaining] = useState(0);
    const [error, setError] = useState("");
    const activeOrderId = order?.orderId;
    const activeOrderStatus = order?.status;
    const activeOrderExpiresAt = order?.expiresAt;

    const text = useMemo(() => language === "vi" ? {
        home: "Trang chủ",
        loading: "Đang tải menu trạm…",
        retry: "Tải lại",
        search: "Tìm nước hoa",
        unavailable: "Không khả dụng",
        select: "Chọn và tạo đơn",
        order: "Đơn hàng",
        pending: "Chờ thanh toán",
        paid: "Đã nhận thanh toán — đang chờ trạm xử lý",
        dispensing: "Đang phun",
        dispensed: "Hoàn tất",
        failed: "Giao dịch thất bại",
        uncertain: "Chưa xác nhận kết quả",
        cancelled: "Đã hủy",
        expired: "Đơn đã hết hạn",
        cancel: "Hủy đơn",
        cancelling: "Đang hủy…",
        remaining: "Thời gian thanh toán còn lại",
        back: "Quay lại menu",
        simulate: "Mô phỏng thanh toán (chỉ phát triển)",
        noProducts: "Không có sản phẩm phù hợp trong menu trạm.",
        noMenu: "Không thể tải menu từ trạm.",
        loadingOrder: "Đang tạo đơn…",
        payRef: "Nội dung QR do máy chủ cung cấp. Trạng thái thanh toán được xác nhận bởi máy chủ.",
        machineStatus: "Trạng thái trạm",
        available: "Sẵn sàng",
        unavailableMachine: "Trạm chưa sẵn sàng nhận đơn",
    } : {
        home: "Home",
        loading: "Loading station menu…",
        retry: "Reload",
        search: "Search fragrances",
        unavailable: "Unavailable",
        select: "Select and create order",
        order: "Order",
        pending: "Awaiting payment",
        paid: "Payment received — waiting for the station",
        dispensing: "Dispensing",
        dispensed: "Complete",
        failed: "Transaction failed",
        uncertain: "Result not confirmed",
        cancelled: "Cancelled",
        expired: "Order expired",
        cancel: "Cancel order",
        cancelling: "Cancelling…",
        remaining: "Payment time remaining",
        back: "Back to menu",
        simulate: "Simulate payment (development only)",
        noProducts: "No matching products are available in this station menu.",
        noMenu: "Unable to load this station's menu.",
        loadingOrder: "Creating order…",
        payRef: "The QR content comes from the server. Payment is confirmed by the server.",
        machineStatus: "Station status",
        available: "Ready",
        unavailableMachine: "This station is not ready to accept orders",
    }, [language]);

    const loadMenu = useCallback(async () => {
        if (!deviceId) return;
        setLoading(true);
        setError("");
        try {
            setMenu(await getMachineMenu(deviceId));
        } catch (cause) {
            setMenu(null);
            setError(cause instanceof Error ? cause.message : "Unable to load station menu.");
        } finally {
            setLoading(false);
        }
    }, [deviceId]);

    useEffect(() => {
        setOrder(null);
        setError("");
        void loadMenu();
    }, [loadMenu]);

    useEffect(() => {
        try {
            const saved = localStorage.getItem("scentstation_preferred_lang_v1");
            if (saved === "en" || saved === "vi") setLanguage(saved);
        } catch {
            // Language preference is optional.
        }
    }, []);

    useEffect(() => {
        if (!activeOrderId || !activeOrderStatus || isTerminal(activeOrderStatus)) return;
        let active = true;
        let timer: number | undefined;
        const poll = async () => {
            try {
                const latest = await getKioskOrderStatus(activeOrderId);
                if (!active) return;
                setOrder((current) => current?.orderId === latest.orderId ? { ...current, ...latest } : current);
                if (latest.failureReason) setError(latest.failureReason);
            } catch (cause) {
                if (active) setError(cause instanceof Error ? cause.message : "Unable to refresh order status.");
            } finally {
                if (active) timer = window.setTimeout(() => void poll(), 2000);
            }
        };
        void poll();
        return () => {
            active = false;
            if (timer !== undefined) window.clearTimeout(timer);
        };
    }, [activeOrderId, activeOrderStatus]);

    useEffect(() => {
        if (!activeOrderId || !activeOrderExpiresAt || !activeOrderStatus || isTerminal(activeOrderStatus)) return;
        const timer = window.setInterval(() => setSecondsRemaining(expirySeconds(activeOrderExpiresAt)), 1000);
        setSecondsRemaining(expirySeconds(activeOrderExpiresAt));
        return () => window.clearInterval(timer);
    }, [activeOrderId, activeOrderExpiresAt, activeOrderStatus]);

    const createOrder = async (slot: KioskSlot) => {
        if (!menu || !slot.available || busy || order && !isTerminal(order.status)) return;
        setBusy(true);
        setError("");
        try {
            const created = await createKioskOrder(menu.deviceId, slot.slotNumber);
            setOrder({ ...created, failureReason: null });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to create order.");
        } finally {
            setBusy(false);
        }
    };

    const cancelOrder = async () => {
        if (!order || order.status !== "PENDING" || busy) return;
        setBusy(true);
        setError("");
        try {
            await cancelKioskOrder(order.orderId);
            setOrder((current) => current?.orderId === order.orderId ? { ...current, status: "CANCELLED" } : current);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to cancel order.");
        } finally {
            setBusy(false);
        }
    };

    const simulatePayment = async () => {
        if (!order || order.status !== "PENDING" || busy) return;
        const paymentRef = order.qrContent.match(/^scentstation:\/\/pay\/(.+)$/)?.[1];
        if (!paymentRef) {
            setError("The server returned an unsupported QR content format for development payment simulation.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            await simulateKioskPayment(paymentRef);
            const latest = await getKioskOrderStatus(order.orderId);
            setOrder((current) => current?.orderId === latest.orderId ? { ...current, ...latest } : current);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Development payment simulation failed.");
        } finally {
            setBusy(false);
        }
    };

    const switchLanguage = () => {
        const next = language === "vi" ? "en" : "vi";
        setLanguage(next);
        try {
            localStorage.setItem("scentstation_preferred_lang_v1", next);
            window.dispatchEvent(new Event("scentstation-sync"));
        } catch {
            // Language preference is optional.
        }
    };

    const filteredSlots = useMemo(() => {
        const query = search.trim().toLowerCase();
        return (menu?.slots ?? []).filter((slot) =>
            !query ||
            slot.productName.toLowerCase().includes(query) ||
            (slot.notes ?? "").toLowerCase().includes(query),
        );
    }, [menu, search]);

    const orderStatusLabel = (status: string) => {
        const labels: Record<string, string> = {
            PENDING: text.pending,
            PAID: text.paid,
            DISPENSING: text.dispensing,
            DISPENSED: text.dispensed,
            FAILED: text.failed,
            UNCERTAIN: text.uncertain,
            CANCELLED: text.cancelled,
            EXPIRED: text.expired,
        };
        return labels[status] ?? status;
    };

    const statusColor = order?.status === "DISPENSED" ? "#34D399"
        : ["FAILED", "UNCERTAIN", "EXPIRED"].includes(order?.status ?? "") ? "#F87171"
            : order?.status === "CANCELLED" ? "#94A3B8" : "#F5E6AD";

    return (
        <main style={styles.page}>
            <header style={{ width: "min(100%, 980px)", margin: "0 auto 1rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                <div>
                    <h1 style={{ margin: 0 }}>ScentStation</h1>
                    <p style={{ ...styles.muted, margin: "0.35rem 0 0" }}>{menu?.deviceId ?? deviceId}</p>
                </div>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button type="button" style={styles.button} onClick={switchLanguage}>{language.toUpperCase()}</button>
                    <button type="button" style={styles.button} onClick={() => router.push("/")}>{text.home}</button>
                </div>
            </header>

            <section style={styles.panel}>
                {loading ? <p>{text.loading}</p> : error && !menu ? <div role="alert">
                    <p style={{ color: "#F87171" }}>{error || text.noMenu}</p>
                    <button type="button" style={styles.button} onClick={() => void loadMenu()}>{text.retry}</button>
                </div> : menu ? <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                        <div>
                            <h2 style={{ margin: 0 }}>{menu.deviceId}</h2>
                            <p style={{ ...styles.muted, margin: "0.35rem 0 0" }}>
                                {text.machineStatus}: {menu.status} · {menu.status === "ONLINE" ? text.available : text.unavailableMachine}
                            </p>
                        </div>
                        <input aria-label={text.search} placeholder={text.search} value={search} onChange={(event) => setSearch(event.target.value)} style={{ minWidth: 240, padding: "0.65rem", color: "#F8FAFC", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 8 }} />
                    </div>

                    {error && <p role="alert" style={{ color: "#F87171" }}>{error}</p>}

                    {order && !isTerminal(order.status) ? (
                        <section aria-live="polite" style={{ maxWidth: 560, margin: "1.5rem auto 0", padding: "1rem", textAlign: "center", background: "#0B0D14", border: "1px solid rgba(212,175,55,0.35)", borderRadius: 12 }}>
                            <h2 style={{ marginTop: 0 }}>{text.order} #{order.orderId}</h2>
                            <p style={{ color: statusColor, fontWeight: 700 }}>{orderStatusLabel(order.status)}</p>
                            <p style={{ fontSize: "1.25rem", fontWeight: 700 }}>{priceText(order.price, order.currency)}</p>
                            {order.status === "PENDING" && <>
                                <div style={{ display: "inline-block", padding: "0.75rem", background: "#FFF", borderRadius: 8 }}>
                                    <QRCode value={order.qrContent} size={190} bgColor="#FFFFFF" fgColor="#090A0F" level="M" />
                                </div>
                                <p style={styles.muted}>{text.payRef}</p>
                                <p>{text.remaining}: <strong>{formatTime(secondsRemaining)}</strong></p>
                                <div style={{ display: "flex", justifyContent: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                                    {fakePaymentsEnabled && <button type="button" disabled={busy} style={styles.button} onClick={() => void simulatePayment()}>{text.simulate}</button>}
                                    <button type="button" disabled={busy} style={styles.button} onClick={() => void cancelOrder()}>{busy ? text.cancelling : text.cancel}</button>
                                </div>
                            </>}
                        </section>
                    ) : order && isTerminal(order.status) ? (
                        <section aria-live="polite" style={{ maxWidth: 560, margin: "1.5rem auto 0", padding: "1rem", textAlign: "center", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12 }}>
                            <h2 style={{ marginTop: 0 }}>{text.order} #{order.orderId}</h2>
                            <p style={{ color: statusColor, fontWeight: 700 }}>{orderStatusLabel(order.status)}</p>
                            {order.failureReason && <p role="alert" style={{ color: "#F87171" }}>{order.failureReason}</p>}
                            <button type="button" style={styles.button} onClick={() => { setOrder(null); setError(""); void loadMenu(); }}>{text.back}</button>
                        </section>
                    ) : (
                        <>
                            {menu.status !== "ONLINE" && <p role="status" style={{ color: "#FBBF24" }}>{text.unavailableMachine}</p>}
                            {filteredSlots.length === 0 ? <p style={styles.muted}>{text.noProducts}</p> : (
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "0.8rem", marginTop: "1.25rem" }}>
                                    {filteredSlots.map((slot) => (
                                        <article key={slot.slotNumber} style={{ padding: "1rem", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12 }}>
                                            <p style={{ ...styles.muted, margin: "0 0 0.35rem" }}>#{slot.slotNumber}</p>
                                            <h3 style={{ margin: "0 0 0.5rem" }}>{slot.productName}</h3>
                                            {slot.notes && <p style={{ ...styles.muted, minHeight: "2.5rem" }}>{slot.notes}</p>}
                                            <p style={{ fontWeight: 700 }}>{priceText(slot.price)}</p>
                                            <button type="button" disabled={!slot.available || menu.status !== "ONLINE" || busy} style={{ ...styles.button, opacity: !slot.available || menu.status !== "ONLINE" ? 0.5 : 1 }} onClick={() => void createOrder(slot)}>
                                                {busy ? text.loadingOrder : slot.available ? text.select : text.unavailable}
                                            </button>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </> : <p>{text.noMenu}</p>}
            </section>
        </main>
    );
}
