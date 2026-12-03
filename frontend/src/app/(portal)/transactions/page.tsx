"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Eye, RefreshCw, RotateCcw, Search, X } from "lucide-react";
import styles from "./transactions.module.css";
import { normalizeRole } from "@/lib/rbac";
import {
    getRefund,
    getRefunds,
    getReviewQueue,
    RefundRecord,
    requestFailedOrderRefund,
    retryRefund,
    ReviewQueueItem,
    reviewUncertainOrder,
} from "@/lib/transactions-api";

type View = "review" | "refunds";

interface SessionUser {
    roleCode?: string;
    role?: string;
    roles?: string[];
}

function sessionRole() {
    try {
        const raw =
            sessionStorage.getItem("scentstation-user") ||
            localStorage.getItem("scentstation-user");
        const user = raw ? (JSON.parse(raw) as SessionUser) : null;
        return normalizeRole(user?.roleCode || user?.role || user?.roles?.[0] || "");
    } catch {
        return "";
    }
}

function requestKey(orderId: number, reason: string) {
    let hash = 2166136261;
    for (let index = 0; index < reason.length; index += 1) {
        hash ^= reason.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return `order-${orderId}-${(hash >>> 0).toString(16)}`;
}

function dateLabel(value: string) {
    return new Date(value).toLocaleString();
}

function money(amount: number, currency: string) {
    return `${amount.toLocaleString()} ${currency}`;
}

export default function TransactionsPage() {
    const [role, setRole] = useState("");
    const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
    const [refunds, setRefunds] = useState<RefundRecord[]>([]);
    const [selectedOrder, setSelectedOrder] = useState<ReviewQueueItem | null>(null);
    const [selectedRefund, setSelectedRefund] = useState<RefundRecord | null>(null);
    const [view, setView] = useState<View>("review");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [refundReason, setRefundReason] = useState("");
    const [reviewNote, setReviewNote] = useState("");
    const [reviewEvidence, setReviewEvidence] = useState("");

    const canManage = ["PSA", "BA", "OM"].includes(role);

    const loadData = useCallback(async (activeRole: string) => {
        setLoading(true);
        setError("");
        const tasks: [
            Promise<ReviewQueueItem[]>,
            Promise<RefundRecord[]> | null,
        ] = [
            getReviewQueue(),
            ["PSA", "BA", "OM"].includes(activeRole) ? getRefunds() : null,
        ];
        try {
            const [nextQueue, nextRefunds] = await Promise.all([
                tasks[0],
                tasks[1] ?? Promise.resolve([]),
            ]);
            setQueue(nextQueue);
            setRefunds(nextRefunds);
        } catch (loadError) {
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Unable to load order review/refund data.",
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const activeRole = sessionRole();
        setRole(activeRole);
        void loadData(activeRole);
    }, [loadData]);

    const filteredQueue = useMemo(() => {
        const query = search.trim().toLowerCase();
        return queue.filter((item) =>
            !query ||
            String(item.orderId).includes(query) ||
            item.deviceId.toLowerCase().includes(query) ||
            item.productName.toLowerCase().includes(query) ||
            item.status.toLowerCase().includes(query),
        );
    }, [queue, search]);

    const filteredRefunds = useMemo(() => {
        const query = search.trim().toLowerCase();
        return refunds.filter((item) =>
            !query ||
            String(item.orderId).includes(query) ||
            String(item.id).includes(query) ||
            item.refundReference.toLowerCase().includes(query) ||
            item.status.toLowerCase().includes(query),
        );
    }, [refunds, search]);

    const runAction = async (
        action: () => Promise<unknown>,
        message: string,
    ): Promise<boolean> => {
        setSaving(true);
        setError("");
        setNotice("");
        try {
            await action();
            setNotice(message);
            await loadData(role);
            return true;
        } catch (actionError) {
            setError(
                actionError instanceof Error ? actionError.message : "The order operation failed.",
            );
            return false;
        } finally {
            setSaving(false);
        }
    };

    const submitReview = async (decision: "DISPENSED" | "FAILED") => {
        if (!selectedOrder) return;
        if (!reviewNote.trim() || !reviewEvidence.trim()) {
            setError("Enter both a review note and supporting evidence.");
            return;
        }
        const succeeded = await runAction(
            () =>
                reviewUncertainOrder(selectedOrder.orderId, {
                    decision,
                    note: reviewNote.trim(),
                    evidence: reviewEvidence.trim(),
                }),
            `Order #${selectedOrder.orderId} reviewed as ${decision}.`,
        );
        if (succeeded) {
            setSelectedOrder(null);
            setReviewNote("");
            setReviewEvidence("");
        }
    };

    const submitFailedRefund = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selectedOrder || selectedOrder.status !== "FAILED" || !refundReason.trim()) return;
        const orderId = selectedOrder.orderId;
        const reason = refundReason.trim();
        const succeeded = await runAction(
            () =>
                requestFailedOrderRefund(orderId, {
                    requestKey: requestKey(orderId, reason),
                    reason,
                }),
            `Refund request submitted for order #${orderId}; provider processing is asynchronous.`,
        );
        if (succeeded) {
            setSelectedOrder(null);
            setRefundReason("");
        }
    };

    const refreshRefund = async (refund: RefundRecord) => {
        setSaving(true);
        setError("");
        try {
            const updated = await getRefund(refund.id);
            setSelectedRefund(updated);
            await loadData(role);
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Unable to refresh refund details.");
        } finally {
            setSaving(false);
        }
    };

    const openOrder = (item: ReviewQueueItem) => {
        setSelectedOrder(item);
        setReviewNote("");
        setReviewEvidence("");
        setRefundReason(item.failureReason || "");
        setError("");
    };

    return (
        <main className={styles.container}>
            <section className={styles.heroBannerCard}>
                <header className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Order review & refunds</h1>
                        <p className={styles.scopeBadge}>
                            Signed-in role: {role || "Unknown"} · data from order review/refund APIs
                        </p>
                    </div>
                    <div className={styles.headerActions}>
                        <button
                            type="button"
                            className={styles.secondaryGoldBtn}
                            onClick={() => void loadData(role)}
                            disabled={loading || saving}
                        >
                            <RefreshCw size={14} /> Refresh
                        </button>
                    </div>
                </header>
                {error && <p role="alert">{error}</p>}
                {notice && <p role="status">{notice}</p>}
                <p>
                    The backend does not expose a general order-history endpoint. This page shows only
                    orders requiring review and refund records; it does not display all transactions or
                    calculate full sales/revenue totals.
                </p>
                <div className={styles.kpiGrid4}>
                    <button
                        type="button"
                        className={styles.kpiCard}
                        onClick={() => setView("review")}
                    >
                        <span>Review queue</span>
                        <strong>{queue.length}</strong>
                    </button>
                    <button
                        type="button"
                        className={styles.kpiCard}
                        onClick={() => setView("refunds")}
                        disabled={!canManage}
                    >
                        <span>Refund records</span>
                        <strong>{canManage ? refunds.length : "—"}</strong>
                    </button>
                </div>
            </section>

            <nav className={styles.viewTabsBar} aria-label="Order operations">
                <button
                    type="button"
                    className={`${styles.viewTabBtn} ${view === "review" ? styles.viewTabBtnActive : ""}`}
                    onClick={() => setView("review")}
                >
                    Review queue
                </button>
                {canManage && (
                    <button
                        type="button"
                        className={`${styles.viewTabBtn} ${view === "refunds" ? styles.viewTabBtnActive : ""}`}
                        onClick={() => setView("refunds")}
                    >
                        Refunds
                    </button>
                )}
            </nav>

            <section className={styles.filterBar}>
                <div className={styles.searchWrapper}>
                    <Search className={styles.searchIcon} />
                    <input
                        className={styles.searchInput}
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search order, device, product, or status"
                    />
                </div>
            </section>

            <section className={styles.tableCard}>
                <div className={styles.tableScrollContainer}>
                    <table className={styles.table}>
                        <thead className={styles.tableHead}>
                            {view === "review" ? (
                                <tr>
                                    <th>Order</th><th>Status</th><th>Device / slot</th>
                                    <th>Product</th><th>Amount</th><th>Created</th><th>Review note</th><th>Action</th>
                                </tr>
                            ) : (
                                <tr>
                                    <th>Refund</th><th>Order</th><th>Status</th>
                                    <th>Amount</th><th>Provider</th><th>Attempt</th><th>Created</th><th>Action</th>
                                </tr>
                            )}
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td className={styles.tableCell} colSpan={8}>Loading API data…</td></tr>
                            ) : view === "review" ? (
                                filteredQueue.map((item) => (
                                    <tr key={item.orderId} className={styles.tableRow}>
                                        <td className={styles.tableCell}>#{item.orderId}</td>
                                        <td className={styles.tableCell}>{item.status}</td>
                                        <td className={styles.tableCell}>{item.deviceId} · slot {item.slotNumber}</td>
                                        <td className={styles.tableCell}>{item.productName}</td>
                                        <td className={styles.tableCell}>{money(item.amount, item.currency)}</td>
                                        <td className={styles.tableCell}>{dateLabel(item.createdAt)}</td>
                                        <td className={styles.tableCell}>{item.reviewNote || item.failureReason || "—"}</td>
                                        <td className={styles.tableCell}>
                                            <button className={styles.secondaryGoldBtn} onClick={() => openOrder(item)}>
                                                Review
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                filteredRefunds.map((refund) => (
                                    <tr key={refund.id} className={styles.tableRow}>
                                        <td className={styles.tableCell}>{refund.refundReference} (#{refund.id})</td>
                                        <td className={styles.tableCell}>#{refund.orderId}</td>
                                        <td className={styles.tableCell}>{refund.status}</td>
                                        <td className={styles.tableCell}>{money(refund.amount, refund.currency)}</td>
                                        <td className={styles.tableCell}>{refund.provider}</td>
                                        <td className={styles.tableCell}>{refund.attempt}</td>
                                        <td className={styles.tableCell}>{dateLabel(refund.createdAt)}</td>
                                        <td className={styles.tableCell}>
                                            <button
                                                className={styles.secondaryGoldBtn}
                                                onClick={() => void refreshRefund(refund)}
                                                disabled={saving}
                                                aria-label={`View refund ${refund.id}`}
                                            >
                                                <Eye size={14} />
                                            </button>{" "}
                                            {refund.status === "FAILED" && (
                                                <button
                                                    className={styles.secondaryGoldBtn}
                                                    onClick={() => void runAction(
                                                        () => retryRefund(refund.id),
                                                        `Retry queued for refund ${refund.refundReference}.`,
                                                    )}
                                                    disabled={saving}
                                                >
                                                    <RotateCcw size={14} /> Retry
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                            {!loading &&
                                (view === "review" ? filteredQueue.length === 0 : filteredRefunds.length === 0) && (
                                    <tr>
                                        <td className={styles.tableCell} colSpan={8}>
                                            {view === "review"
                                                ? "No orders currently require review."
                                                : "No refund records returned by the API."}
                                        </td>
                                    </tr>
                                )}
                        </tbody>
                    </table>
                </div>
            </section>

            {selectedOrder && (
                <div className={styles.modalOverlay} onClick={() => setSelectedOrder(null)}>
                    <section className={styles.modalContent} onClick={(event) => event.stopPropagation()}>
                        <header className={styles.header}>
                            <div>
                                <h2>Order #{selectedOrder.orderId} · {selectedOrder.status}</h2>
                                <p>
                                    {selectedOrder.deviceId} · slot {selectedOrder.slotNumber} · {selectedOrder.productName}
                                </p>
                                <p>{money(selectedOrder.amount, selectedOrder.currency)}</p>
                            </div>
                            <button className={styles.secondaryGoldBtn} onClick={() => setSelectedOrder(null)} aria-label="Close">
                                <X size={15} />
                            </button>
                        </header>
                        {selectedOrder.failureReason && <p>{selectedOrder.failureReason}</p>}

                        {selectedOrder.status === "UNCERTAIN" && canManage && (
                            <div>
                                <p>
                                    Verify the completed device command and available evidence. These choices
                                    record the outcome; they do not send another dispense command.
                                </p>
                                <label>
                                    Review note
                                    <textarea
                                        value={reviewNote}
                                        onChange={(event) => setReviewNote(event.target.value)}
                                        maxLength={400}
                                        required
                                        rows={2}
                                        className={styles.searchInput}
                                    />
                                </label>
                                <label>
                                    Evidence
                                    <textarea
                                        value={reviewEvidence}
                                        onChange={(event) => setReviewEvidence(event.target.value)}
                                        maxLength={1000}
                                        required
                                        rows={3}
                                        className={styles.searchInput}
                                    />
                                </label>
                                <div className={styles.headerActions}>
                                    <button
                                        className={styles.primaryGoldBtn}
                                        disabled={saving || !reviewNote.trim() || !reviewEvidence.trim()}
                                        onClick={() => void submitReview("DISPENSED")}
                                    >
                                        <CheckCircle2 size={14} /> Confirm dispensed
                                    </button>
                                    <button
                                        className={styles.secondaryGoldBtn}
                                        disabled={saving || !reviewNote.trim() || !reviewEvidence.trim()}
                                        onClick={() => void submitReview("FAILED")}
                                    >
                                        Confirm failed
                                    </button>
                                </div>
                            </div>
                        )}

                        {selectedOrder.status === "FAILED" && canManage && (
                            <form onSubmit={submitFailedRefund}>
                                <p>
                                    Submit a full refund request. Provider processing is asynchronous; the
                                    order is not marked refunded until the backend receives a successful result.
                                </p>
                                <label>
                                    Refund reason
                                    <textarea
                                        value={refundReason}
                                        onChange={(event) => setRefundReason(event.target.value)}
                                        maxLength={1000}
                                        required
                                        rows={3}
                                        className={styles.searchInput}
                                    />
                                </label>
                                <button className={styles.primaryGoldBtn} disabled={saving || !refundReason.trim()}>
                                    <RotateCcw size={14} /> Request refund
                                </button>
                            </form>
                        )}
                        {!canManage && (
                            <p role="note">This role can read the review queue but cannot decide or refund orders.</p>
                        )}
                    </section>
                </div>
            )}

            {selectedRefund && (
                <div className={styles.modalOverlay} onClick={() => setSelectedRefund(null)}>
                    <section className={styles.modalContent} onClick={(event) => event.stopPropagation()}>
                        <header className={styles.header}>
                            <h2>Refund {selectedRefund.refundReference}</h2>
                            <button className={styles.secondaryGoldBtn} onClick={() => setSelectedRefund(null)} aria-label="Close">
                                <X size={15} />
                            </button>
                        </header>
                        <p>Order: #{selectedRefund.orderId} · Payment: #{selectedRefund.paymentId}</p>
                        <p>Status: {selectedRefund.status} · Amount: {money(selectedRefund.amount, selectedRefund.currency)}</p>
                        <p>Provider: {selectedRefund.provider} · Attempt: {selectedRefund.attempt}</p>
                        <p>Reason: {selectedRefund.reason}</p>
                        <p>Provider reference: {selectedRefund.providerReference || "—"}</p>
                        <p>Result: {selectedRefund.resultCode || "—"}</p>
                        <p>Requested: {dateLabel(selectedRefund.createdAt)}</p>
                        <p>Completed: {selectedRefund.completedAt ? dateLabel(selectedRefund.completedAt) : "Pending"}</p>
                    </section>
                </div>
            )}
        </main>
    );
}
