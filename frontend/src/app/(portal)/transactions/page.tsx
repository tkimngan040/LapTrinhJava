// noinspection SpellCheckingInspection
"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Search,
    Download,
    RefreshCw,
    CheckCircle2,
    AlertOctagon,
    Clock,
    Eye,
    RotateCcw,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Calendar,
    Check,
    Globe,
    X,
    Sparkles,
    HelpCircle,
    AlertTriangle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import styles from "./transactions.module.css";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import {
    OrderReviewDecision,
    RefundRecord,
    ReviewQueueItem,
    getRefund,
    getRefunds,
    getReviewQueue,
    requestFailedOrderRefund,
    resolveUncertainOrder,
    retryRefund,
    reviewUncertainOrder,
} from "@/lib/transactions-api";

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

type ViewTab = "REVIEW_QUEUE" | "REFUNDS";
type QuickDatePreset = "ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "LAST_30_DAYS" | "CUSTOM";

function toLocalYmd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDaysToYmd(ymd: string, deltaDays: number): string {
    const [y, m, d] = ymd.split("-").map(Number);
    return toLocalYmd(new Date(y, (m || 1) - 1, (d || 1) + deltaDays));
}

function formatFullDisplayDate(ymd: string): string {
    const p = ymd.split("-");
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : ymd;
}

function toYmdFromIso(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return toLocalYmd(d);
}

function formatDateTime(value: string | null, lang: "en" | "vi"): string {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString(lang === "en" ? "en-US" : "vi-VN");
}

function formatMoney(amount: number, currency: string): string {
    return `${Number(amount || 0).toLocaleString("vi-VN")} ${currency || "VND"}`;
}

function buildRequestKey(orderId: number, reason: string): string {
    let hash = 2166136261;
    for (let i = 0; i < reason.length; i += 1) {
        hash ^= reason.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return `order-${orderId}-${(hash >>> 0).toString(16)}`;
}

export default function TransactionsPage() {
    const router = useRouter();
    const filterBarRef = useRef<HTMLDivElement | null>(null);
    const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
    const defaultStart30d = useMemo(() => addDaysToYmd(todayYmd, -29), [todayYmd]);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
    const [refunds, setRefunds] = useState<RefundRecord[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [apiError, setApiError] = useState<string | null>(null);

    const [startDate, setStartDate] = useState<string>(defaultStart30d);
    const [endDate, setEndDate] = useState<string>(todayYmd);
    const [datePreset, setDatePreset] = useState<QuickDatePreset>("ALL");
    const [calendarViewYear, setCalendarViewYear] = useState<number>(() => new Date().getFullYear());
    const [calendarViewMonth, setCalendarViewMonth] = useState<number>(() => new Date().getMonth());
    const [selectingEdge, setSelectingEdge] = useState<"START" | "END">("START");

    const [searchQuery, setSearchQuery] = useState<string>("");
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [viewTab, setViewTab] = useState<ViewTab>("REVIEW_QUEUE");

    const [openDropdown, setOpenDropdown] = useState<"CALENDAR" | "STATUS" | null>(null);
    const [selectedOrder, setSelectedOrder] = useState<ReviewQueueItem | null>(null);
    const [selectedRefund, setSelectedRefund] = useState<RefundRecord | null>(null);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Review / Refund form state
    const [reviewNote, setReviewNote] = useState<string>("");
    const [reviewEvidence, setReviewEvidence] = useState<string>("");
    const [refundReason, setRefundReason] = useState<string>("");
    const [modalError, setModalError] = useState<string>("");

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canManage = currentRole === "PSA" || currentRole === "BA" || currentRole === "OM";
    const canExport = roleConfig.canExportReport;

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
                setOpenDropdown(null);
            }
        };
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, []);

    const showToast = useCallback((msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 4000);
    }, []);

    const handleToggleLanguage = useCallback(() => {
        const nextLang = lang === "en" ? "vi" : "en";
        setLang(nextLang);
        try {
            localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
            window.dispatchEvent(new Event("scentstation-sync"));
        } catch {
            // Safe fallback
        }
    }, [lang]);

    const formatStatusLabel = (st: string) => {
        const upper = st.toUpperCase();
        const map: Record<string, { en: string; vi: string }> = {
            DISPENSED: { en: "Dispensed", vi: "Đã phun" },
            SUCCEEDED: { en: "Succeeded", vi: "Thành công" },
            COMPLETED: { en: "Completed", vi: "Hoàn tất" },
            PENDING: { en: "Pending", vi: "Đang xử lý" },
            PROCESSING: { en: "Processing", vi: "Đang hoàn tiền" },
            FAILED: { en: "Failed", vi: "Thất bại" },
            UNCERTAIN: { en: "Uncertain", vi: "Chờ đối soát" },
            REFUND_PENDING: { en: "Refund Pending", vi: "Chờ duyệt hoàn tiền" },
            REFUNDED: { en: "Refunded", vi: "Đã hoàn tiền" },
        };
        return map[upper]?.[lang] || upper;
    };

    const loadSessionContext = useCallback((): InternalRole => {
        try {
            const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (savedLang && (savedLang.toLowerCase() === "vi" || savedLang.toLowerCase() === "en")) {
                setLang(savedLang.toLowerCase() as "en" | "vi");
            }
            const rawUser = sessionStorage.getItem("scentstation-user") || localStorage.getItem("scentstation-user");
            if (rawUser) {
                const parsedUser = JSON.parse(rawUser) as {
                    roleCode?: string;
                    role?: string;
                    roles?: string[];
                    brandScope?: string;
                    brand?: string;
                };
                const resolvedRole = normalizeRole(parsedUser.roleCode || parsedUser.role || parsedUser.roles?.[0]);
                setCurrentRole(resolvedRole);
                const scope = parsedUser.brandScope || parsedUser.brand || null;
                setLockedBrandScope(resolvedRole === "BA" && scope ? scope : null);
                return resolvedRole;
            }
        } catch {
            // Safe fallback
        }
        return "PSA";
    }, []);

    const fetchTransactionsData = useCallback(async (activeRole: InternalRole, silent = false) => {
        if (!silent) setLoading(true);
        setApiError(null);
        const allowRefunds = activeRole === "PSA" || activeRole === "BA" || activeRole === "OM";

        const [queueRes, refundsRes] = await Promise.allSettled([
            getReviewQueue(),
            allowRefunds ? getRefunds() : Promise.resolve<RefundRecord[]>([]),
        ]);

        const errors: string[] = [];
        if (queueRes.status === "fulfilled") {
            setQueue(queueRes.value);
        } else {
            errors.push(queueRes.reason instanceof Error ? queueRes.reason.message : "Unable to load review queue.");
        }
        if (refundsRes.status === "fulfilled") {
            setRefunds(refundsRes.value);
        } else if (allowRefunds) {
            errors.push(refundsRes.reason instanceof Error ? refundsRes.reason.message : "Unable to load refunds.");
        }

        if (errors.length > 0) {
            setApiError(errors[0]);
        }
        if (!silent) setLoading(false);
    }, []);

    useEffect(() => {
        const activeRole = loadSessionContext();
        void fetchTransactionsData(activeRole, false);
    }, [loadSessionContext, fetchTransactionsData]);

    const handleApplyDatePreset = useCallback((preset: QuickDatePreset) => {
        const now = new Date();
        const todayStr = toLocalYmd(now);
        setDatePreset(preset);
        if (preset === "TODAY") {
            setStartDate(todayStr);
            setEndDate(todayStr);
        } else if (preset === "THIS_WEEK") {
            const dow = now.getDay();
            const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (dow === 0 ? -6 : 1 - dow));
            const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
            setStartDate(toLocalYmd(mon));
            setEndDate(toLocalYmd(sun));
        } else if (preset === "THIS_MONTH") {
            setStartDate(toLocalYmd(new Date(now.getFullYear(), now.getMonth(), 1)));
            setEndDate(toLocalYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
        } else if (preset === "LAST_30_DAYS") {
            setStartDate(addDaysToYmd(todayStr, -29));
            setEndDate(todayStr);
        }
    }, []);

    const calendarGridCells = useMemo(() => {
        const firstDay = new Date(calendarViewYear, calendarViewMonth, 1);
        const startWeekday = (firstDay.getDay() + 6) % 7;
        const daysInMonth = new Date(calendarViewYear, calendarViewMonth + 1, 0).getDate();
        const prevMonthDays = new Date(calendarViewYear, calendarViewMonth, 0).getDate();
        const cells: { ymd: string; dayNum: number; isCurrentMonth: boolean }[] = [];
        for (let i = startWeekday - 1; i >= 0; i--) {
            cells.push({
                ymd: toLocalYmd(new Date(calendarViewYear, calendarViewMonth - 1, prevMonthDays - i)),
                dayNum: prevMonthDays - i,
                isCurrentMonth: false,
            });
        }
        for (let d = 1; d <= daysInMonth; d++) {
            cells.push({
                ymd: toLocalYmd(new Date(calendarViewYear, calendarViewMonth, d)),
                dayNum: d,
                isCurrentMonth: true,
            });
        }
        while (cells.length < 42) {
            const nextD = cells.length - (startWeekday + daysInMonth) + 1;
            cells.push({
                ymd: toLocalYmd(new Date(calendarViewYear, calendarViewMonth + 1, nextD)),
                dayNum: nextD,
                isCurrentMonth: false,
            });
        }
        return cells;
    }, [calendarViewYear, calendarViewMonth]);

    const handleSelectCalendarDay = (pickedYmd: string) => {
        setDatePreset("CUSTOM");
        if (selectingEdge === "START") {
            setStartDate(pickedYmd);
            if (pickedYmd > endDate) setEndDate(pickedYmd);
            setSelectingEdge("END");
        } else {
            if (pickedYmd < startDate) {
                setStartDate(pickedYmd);
                setEndDate(startDate);
            } else {
                setEndDate(pickedYmd);
            }
            setSelectingEdge("START");
            setOpenDropdown(null);
        }
    };

    const monthTitleText = useMemo(
        () =>
            new Date(calendarViewYear, calendarViewMonth, 1).toLocaleDateString(
                lang === "en" ? "en-US" : "vi-VN",
                { month: "long", year: "numeric" }
            ),
        [calendarViewYear, calendarViewMonth, lang]
    );

    const filteredQueue = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return queue.filter((item) => {
            const dStr = toYmdFromIso(item.createdAt);
            const matchDate = datePreset === "ALL" || (dStr >= startDate && dStr <= endDate);
            const matchStatus = statusFilter === "ALL" || item.status === statusFilter;
            const matchSearch =
                !q ||
                String(item.orderId).includes(q) ||
                item.deviceId.toLowerCase().includes(q) ||
                item.productName.toLowerCase().includes(q) ||
                item.status.toLowerCase().includes(q) ||
                (item.failureReason || "").toLowerCase().includes(q) ||
                (item.reviewNote || "").toLowerCase().includes(q);
            return matchDate && matchStatus && matchSearch;
        });
    }, [queue, datePreset, startDate, endDate, statusFilter, searchQuery]);

    const filteredRefunds = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return refunds.filter((item) => {
            const dStr = toYmdFromIso(item.createdAt);
            const matchDate = datePreset === "ALL" || (dStr >= startDate && dStr <= endDate);
            const matchStatus = statusFilter === "ALL" || item.status.toUpperCase() === statusFilter;
            const matchSearch =
                !q ||
                String(item.orderId).includes(q) ||
                String(item.id).includes(q) ||
                item.refundReference.toLowerCase().includes(q) ||
                item.provider.toLowerCase().includes(q) ||
                item.status.toLowerCase().includes(q) ||
                (item.reason || "").toLowerCase().includes(q);
            return matchDate && matchStatus && matchSearch;
        });
    }, [refunds, datePreset, startDate, endDate, statusFilter, searchQuery]);

    const summaryMetrics = useMemo(() => {
        const uncertainCount = queue.filter((q) => q.status === "UNCERTAIN").length;
        const failedCount = queue.filter((q) => q.status === "FAILED").length;
        const refundTotalAmount = refunds.reduce((s, r) => s + Number(r.amount || 0), 0);
        return {
            queueCount: queue.length,
            uncertainCount,
            failedCount,
            refundCount: refunds.length,
            refundTotalAmount,
        };
    }, [queue, refunds]);

    const openOrderModal = (item: ReviewQueueItem) => {
        setSelectedOrder(item);
        setReviewNote(item.reviewNote || "");
        setReviewEvidence("");
        setRefundReason(item.failureReason || "");
        setModalError("");
    };

    const handleSubmitReview = async (decision: OrderReviewDecision) => {
        if (!selectedOrder || !canManage) return;
        if (!reviewNote.trim()) {
            setModalError(
                lang === "en" ? "Please enter a review note." : "Vui lòng nhập ghi chú đối soát."
            );
            return;
        }
        setSaving(true);
        setModalError("");
        try {
            if (reviewEvidence.trim()) {
                await reviewUncertainOrder(selectedOrder.orderId, {
                    decision,
                    note: reviewNote.trim(),
                    evidence: reviewEvidence.trim(),
                });
            } else {
                await resolveUncertainOrder(selectedOrder.orderId, {
                    outcome: decision,
                    note: reviewNote.trim(),
                });
            }
            setSelectedOrder(null);
            setReviewNote("");
            setReviewEvidence("");
            showToast(
                lang === "en"
                    ? `Order #${selectedOrder.orderId} resolved as ${decision}.`
                    : `Đã đối soát đơn #${selectedOrder.orderId} thành ${formatStatusLabel(decision)}.`
            );
            await fetchTransactionsData(currentRole, true);
        } catch (err) {
            setModalError(err instanceof Error ? err.message : lang === "en" ? "Review failed." : "Đối soát thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleSubmitFailedRefund = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!selectedOrder || !canManage || selectedOrder.status !== "FAILED") return;
        const reason = refundReason.trim();
        if (!reason) {
            setModalError(lang === "en" ? "Please provide a refund reason." : "Vui lòng nhập lý do hoàn tiền.");
            return;
        }
        setSaving(true);
        setModalError("");
        try {
            await requestFailedOrderRefund(selectedOrder.orderId, {
                requestKey: buildRequestKey(selectedOrder.orderId, reason),
                reason,
            });
            setSelectedOrder(null);
            setRefundReason("");
            showToast(
                lang === "en"
                    ? `Refund requested for order #${selectedOrder.orderId}.`
                    : `Đã gửi yêu cầu hoàn tiền cho đơn #${selectedOrder.orderId}.`
            );
            await fetchTransactionsData(currentRole, true);
        } catch (err) {
            setModalError(err instanceof Error ? err.message : lang === "en" ? "Refund request failed." : "Gửi hoàn tiền thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleViewRefundDetail = async (refund: RefundRecord) => {
        setSelectedRefund(refund);
        setSaving(true);
        try {
            const fresh = await getRefund(refund.id);
            setSelectedRefund(fresh);
            await fetchTransactionsData(currentRole, true);
        } catch (err) {
            showToast(err instanceof Error ? err.message : lang === "en" ? "Unable to refresh refund." : "Không thể tải chi tiết hoàn tiền.");
        } finally {
            setSaving(false);
        }
    };

    const handleRetryRefund = async (refund: RefundRecord) => {
        if (!canManage) return;
        setSaving(true);
        try {
            const updated = await retryRefund(refund.id);
            if (selectedRefund?.id === refund.id) {
                setSelectedRefund(updated);
            }
            showToast(
                lang === "en"
                    ? `Retry queued for refund ${refund.refundReference}.`
                    : `Đã gửi thử lại hoàn tiền ${refund.refundReference}.`
            );
            await fetchTransactionsData(currentRole, true);
        } catch (err) {
            showToast(err instanceof Error ? err.message : lang === "en" ? "Retry failed." : "Thử lại hoàn tiền thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleExportCSV = () => {
        if (!canExport) return;
        let csvContent = "";
        let filename = "ScentStation_Transactions.csv";
        if (viewTab === "REVIEW_QUEUE") {
            const header = "OrderId;CreatedAt;DeviceId;Slot;Product;Amount;Currency;Status;Note\n";
            const rows = filteredQueue
                .map(
                    (i) =>
                        `"${i.orderId}";"${i.createdAt}";"${i.deviceId}";"${i.slotNumber}";"${i.productName}";"${i.amount}";"${i.currency}";"${i.status}";"${(i.reviewNote || i.failureReason || "").replace(/"/g, "'")}"`
                )
                .join("\n");
            csvContent = header + rows;
            filename = "ScentStation_ReviewQueue.csv";
        } else {
            const header = "RefundId;Reference;OrderId;CreatedAt;Provider;Amount;Currency;Attempt;Status;Reason\n";
            const rows = filteredRefunds
                .map(
                    (r) =>
                        `"${r.id}";"${r.refundReference}";"${r.orderId}";"${r.createdAt}";"${r.provider}";"${r.amount}";"${r.currency}";"${r.attempt}";"${r.status}";"${(r.reason || "").replace(/"/g, "'")}"`
                )
                .join("\n");
            csvContent = header + rows;
            filename = "ScentStation_Refunds.csv";
        }
        const blob = new Blob(["\ufeff" + csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        showToast(lang === "en" ? "Exported CSV." : "Đã xuất file CSV.");
    };

    const renderStatusBadge = (st: string) => {
        const up = st.toUpperCase();
        if (up === "DISPENSED" || up === "SUCCEEDED" || up === "COMPLETED" || up === "REFUNDED") {
            return (
                <span className={styles.badgeSuccess}>
                    <CheckCircle2 size={12} /> {formatStatusLabel(up)}
                </span>
            );
        }
        if (up === "PENDING" || up === "PROCESSING" || up === "UNCERTAIN" || up === "REFUND_PENDING") {
            return (
                <span className={styles.badgeWarning}>
                    <Clock size={12} /> {formatStatusLabel(up)}
                </span>
            );
        }
        return (
            <span className={styles.badgeFailed}>
                <AlertOctagon size={12} /> {formatStatusLabel(up)}
            </span>
        );
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no" onClick={() => setOpenDropdown(null)}>
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>
                            {lang === "en" ? "Transactions & Refunds" : "Giao dịch, Đối soát & Hoàn tiền"}
                        </h1>
                        <div className={styles.scopeBadge}>
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                        </div>
                    </div>

                    <div className={styles.headerActions} onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => void fetchTransactionsData(currentRole, false)}
                            disabled={loading || saving}
                            className={styles.secondaryGoldBtn}
                        >
                            <RefreshCw size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "Refresh" : "Làm mới"}</span>
                        </button>

                        <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>

                        {canExport && (
                            <button type="button" onClick={handleExportCSV} className={styles.primaryGoldBtn}>
                                <Download size={14} />
                                <span>{lang === "en" ? "Export CSV" : "Xuất CSV"}</span>
                            </button>
                        )}
                    </div>
                </div>

                {apiError && (
                    <div
                        style={{
                            marginBottom: "0.9rem",
                            padding: "0.7rem 0.9rem",
                            borderRadius: "10px",
                            background: "rgba(248,113,113,0.12)",
                            border: "1px solid rgba(248,113,113,0.35)",
                            color: "#FCA5A5",
                            fontSize: "0.82rem",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                        }}
                    >
                        <AlertTriangle size={15} />
                        <span>{apiError}</span>
                    </div>
                )}

                {/* 4 KPI */}
                <div className={styles.kpiGrid4}>
                    <div
                        className={`${styles.kpiCard} ${viewTab === "REVIEW_QUEUE" && statusFilter === "ALL" ? styles.kpiCardActive : ""}`}
                        onClick={() => {
                            setViewTab("REVIEW_QUEUE");
                            setStatusFilter("ALL");
                        }}
                    >
                        <div style={{ fontSize: "0.76rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Review Queue" : "Hàng đợi đối soát"}
                        </div>
                        <div style={{ fontSize: "1.45rem", fontWeight: 800, margin: "0.25rem 0" }}>
                            {summaryMetrics.queueCount}
                        </div>
                    </div>

                    <div
                        className={`${styles.kpiCard} ${viewTab === "REVIEW_QUEUE" && statusFilter === "UNCERTAIN" ? styles.kpiCardActive : ""}`}
                        onClick={() => {
                            setViewTab("REVIEW_QUEUE");
                            setStatusFilter(statusFilter === "UNCERTAIN" ? "ALL" : "UNCERTAIN");
                        }}
                    >
                        <div style={{ fontSize: "0.76rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Uncertain Orders" : "Chờ xác minh (UNCERTAIN)"}
                        </div>
                        <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#FBBF24", margin: "0.25rem 0" }}>
                            {summaryMetrics.uncertainCount}
                        </div>
                    </div>

                    <div
                        className={`${styles.kpiCard} ${viewTab === "REVIEW_QUEUE" && statusFilter === "FAILED" ? styles.kpiCardActive : ""}`}
                        onClick={() => {
                            setViewTab("REVIEW_QUEUE");
                            setStatusFilter(statusFilter === "FAILED" ? "ALL" : "FAILED");
                        }}
                    >
                        <div style={{ fontSize: "0.76rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Failed (Refund Eligible)" : "Thất bại (Chờ hoàn tiền)"}
                        </div>
                        <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#F87171", margin: "0.25rem 0" }}>
                            {summaryMetrics.failedCount}
                        </div>
                    </div>

                    <div
                        className={`${styles.kpiCard} ${viewTab === "REFUNDS" ? styles.kpiCardActive : ""}`}
                        onClick={() => {
                            if (canManage) {
                                setViewTab("REFUNDS");
                                setStatusFilter("ALL");
                            }
                        }}
                    >
                        <div style={{ fontSize: "0.76rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Refund Records" : "Phiếu hoàn tiền"}
                        </div>
                        <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#F5E6AD", margin: "0.25rem 0" }}>
                            {canManage ? `${summaryMetrics.refundCount} (${summaryMetrics.refundTotalAmount.toLocaleString("vi-VN")} VND)` : "—"}
                        </div>
                    </div>
                </div>
            </div>

            {/* BỘ LỌC */}
            <div className={styles.filterBar} ref={filterBarRef} onClick={(e) => e.stopPropagation()}>
                <div className={styles.filterRowTop}>
                    <div className={styles.searchWrapper}>
                        <Search className={styles.searchIcon} />
                        <input
                            type="text"
                            placeholder={
                                lang === "en"
                                    ? "Search order ID, device, product, refund ref..."
                                    : "Tìm mã đơn, trạm máy, sản phẩm, mã hoàn tiền..."
                            }
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className={styles.searchInput}
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery("")}
                                style={{
                                    position: "absolute",
                                    right: "0.6rem",
                                    background: "none",
                                    border: "none",
                                    color: "#94A3B8",
                                    cursor: "pointer",
                                }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* LỊCH */}
                    <div className={styles.customDropdownWrap}>
                        <button
                            type="button"
                            onClick={() => setOpenDropdown(openDropdown === "CALENDAR" ? null : "CALENDAR")}
                            className={styles.customDropdownTrigger}
                        >
                            <Calendar size={14} color="#D4AF37" />
                            <span>
                                {datePreset === "ALL"
                                    ? lang === "en"
                                        ? "All Dates"
                                        : "Mọi thời gian"
                                    : `${formatFullDisplayDate(startDate)} — ${formatFullDisplayDate(endDate)}`}
                            </span>
                            <ChevronDown size={13} color="#D4AF37" />
                        </button>
                        {openDropdown === "CALENDAR" && (
                            <div className={styles.calendarPopover}>
                                <div className={styles.calendarHeader}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (calendarViewMonth === 0) {
                                                setCalendarViewMonth(11);
                                                setCalendarViewYear((y) => y - 1);
                                            } else {
                                                setCalendarViewMonth((m) => m - 1);
                                            }
                                        }}
                                        className={styles.calendarNavBtn}
                                    >
                                        <ChevronLeft size={14} />
                                    </button>
                                    <span className={styles.calendarMonthTitle}>{monthTitleText}</span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (calendarViewMonth === 11) {
                                                setCalendarViewMonth(0);
                                                setCalendarViewYear((y) => y + 1);
                                            } else {
                                                setCalendarViewMonth((m) => m + 1);
                                            }
                                        }}
                                        className={styles.calendarNavBtn}
                                    >
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                                <div className={styles.calendarWeekdaysGrid}>
                                    {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((wd) => (
                                        <span key={wd}>{wd}</span>
                                    ))}
                                </div>
                                <div className={styles.calendarDaysGrid}>
                                    {calendarGridCells.map((cell) => (
                                        <button
                                            key={cell.ymd}
                                            type="button"
                                            onClick={() => handleSelectCalendarDay(cell.ymd)}
                                            className={`${styles.calendarDayBtn} ${!cell.isCurrentMonth ? styles.calendarDayMuted : ""} ${datePreset !== "ALL" && cell.ymd > startDate && cell.ymd < endDate ? styles.calendarDayInRange : ""} ${datePreset !== "ALL" && (cell.ymd === startDate || cell.ymd === endDate) ? styles.calendarDaySelected : ""}`}
                                        >
                                            {cell.dayNum}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* TRẠNG THÁI */}
                    <div className={styles.customDropdownWrap}>
                        <button
                            type="button"
                            onClick={() => setOpenDropdown(openDropdown === "STATUS" ? null : "STATUS")}
                            className={styles.customDropdownTrigger}
                        >
                            <span>
                                {statusFilter === "ALL"
                                    ? lang === "en"
                                        ? "All Status"
                                        : "Mọi trạng thái"
                                    : formatStatusLabel(statusFilter)}
                            </span>
                            <ChevronDown size={13} color="#D4AF37" />
                        </button>
                        {openDropdown === "STATUS" && (
                            <div className={styles.customDropdownMenu} style={{ right: 0, left: "auto" }}>
                                {(viewTab === "REVIEW_QUEUE"
                                    ? (["ALL", "UNCERTAIN", "FAILED"] as const)
                                    : (["ALL", "PENDING", "PROCESSING", "SUCCEEDED", "FAILED"] as const)
                                ).map((st) => (
                                    <button
                                        key={st}
                                        type="button"
                                        onClick={() => {
                                            setStatusFilter(st);
                                            setOpenDropdown(null);
                                        }}
                                        className={`${styles.customDropdownItem} ${statusFilter === st ? styles.customDropdownItemActive : ""}`}
                                    >
                                        <span>
                                            {st === "ALL"
                                                ? lang === "en"
                                                    ? "All Status"
                                                    : "Mọi trạng thái"
                                                : formatStatusLabel(st)}
                                        </span>
                                        {statusFilter === st && <Check size={13} color="#D4AF37" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className={styles.filterRowBottom}>
                    <div className={styles.quickRangePillsGroup}>
                        {(
                            [
                                { id: "ALL", label: lang === "en" ? "All Time" : "Tất cả" },
                                { id: "TODAY", label: lang === "en" ? "Today" : "Hôm nay" },
                                { id: "THIS_WEEK", label: lang === "en" ? "This Week" : "Tuần này" },
                                { id: "THIS_MONTH", label: lang === "en" ? "This Month" : "Tháng này" },
                                { id: "LAST_30_DAYS", label: lang === "en" ? "30 Days" : "30 ngày" },
                            ] as const
                        ).map((preset) => (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleApplyDatePreset(preset.id)}
                                className={`${styles.quickRangePill} ${datePreset === preset.id ? styles.quickRangePillActive : ""}`}
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery("");
                            setStatusFilter("ALL");
                            setDatePreset("ALL");
                        }}
                        className={styles.secondaryGoldBtn}
                    >
                        <RefreshCw size={13} />
                        <span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                    </button>
                </div>
            </div>

            {/* TABS */}
            <div className={styles.viewTabsBar}>
                <button
                    type="button"
                    onClick={() => {
                        setViewTab("REVIEW_QUEUE");
                        setStatusFilter("ALL");
                    }}
                    className={`${styles.viewTabBtn} ${viewTab === "REVIEW_QUEUE" ? styles.viewTabBtnActive : ""}`}
                >
                    <HelpCircle size={14} />
                    <span>
                        {lang === "en"
                            ? `Review Queue (${filteredQueue.length})`
                            : `Hàng đợi đối soát (${filteredQueue.length})`}
                    </span>
                </button>
                {canManage && (
                    <button
                        type="button"
                        onClick={() => {
                            setViewTab("REFUNDS");
                            setStatusFilter("ALL");
                        }}
                        className={`${styles.viewTabBtn} ${viewTab === "REFUNDS" ? styles.viewTabBtnActive : ""}`}
                    >
                        <Sparkles size={14} />
                        <span>
                            {lang === "en"
                                ? `Refunds (${filteredRefunds.length})`
                                : `Phiếu hoàn tiền (${filteredRefunds.length})`}
                        </span>
                    </button>
                )}
            </div>

            {/* BẢNG DỮ LIỆU */}
            <div className={styles.tableCard}>
                <div className={styles.tableScrollContainer}>
                    {viewTab === "REVIEW_QUEUE" ? (
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr>
                                    <th>{lang === "en" ? "Order ID" : "Mã đơn"}</th>
                                    <th>{lang === "en" ? "Time" : "Thời điểm"}</th>
                                    <th>{lang === "en" ? "Product" : "Sản phẩm"}</th>
                                    <th>{lang === "en" ? "Station" : "Trạm & Khoang"}</th>
                                    <th style={{ textAlign: "right" }}>{lang === "en" ? "Amount" : "Số tiền"}</th>
                                    <th style={{ textAlign: "center" }}>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                    <th>{lang === "en" ? "Review / Failure Note" : "Ghi chú / Nguyên nhân"}</th>
                                    <th style={{ textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={8} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en" ? "Loading review queue..." : "Đang tải hàng đợi đối soát..."}
                                        </td>
                                    </tr>
                                ) : filteredQueue.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en"
                                                ? "No orders currently require review."
                                                : "Hiện không có đơn hàng nào cần đối soát."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredQueue.map((item) => (
                                        <tr
                                            key={item.orderId}
                                            className={styles.tableRow}
                                            onClick={() => openOrderModal(item)}
                                        >
                                            <td className={styles.tableCell} style={{ color: "#F5E6AD", fontWeight: 700 }}>
                                                ORD-#{item.orderId}
                                            </td>
                                            <td className={styles.tableCell} style={{ color: "#94A3B8", fontSize: "0.78rem" }}>
                                                {formatDateTime(item.createdAt, lang)}
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>{item.productName}</strong>
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>{item.deviceId}</strong>
                                                <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                    Slot 0{item.slotNumber}
                                                </div>
                                            </td>
                                            <td className={styles.tableCell} style={{ textAlign: "right", fontWeight: 700, color: "#F5E6AD" }}>
                                                {formatMoney(item.amount, item.currency)}
                                            </td>
                                            <td className={styles.tableCell} style={{ textAlign: "center" }}>
                                                {renderStatusBadge(item.status)}
                                            </td>
                                            <td className={styles.tableCell} style={{ maxWidth: "240px", fontSize: "0.8rem", color: "#CBD5E1" }}>
                                                {item.reviewNote || item.failureReason || "—"}
                                            </td>
                                            <td
                                                className={styles.tableCell}
                                                style={{ textAlign: "right" }}
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => openOrderModal(item)}
                                                    className={styles.secondaryGoldBtn}
                                                    style={{ padding: "0.35rem 0.65rem" }}
                                                >
                                                    <Eye size={13} color="#D4AF37" />
                                                    <span>{lang === "en" ? "Review" : "Đối soát"}</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    ) : (
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr>
                                    <th>{lang === "en" ? "Refund Ref" : "Mã hoàn tiền"}</th>
                                    <th>{lang === "en" ? "Order" : "Mã đơn"}</th>
                                    <th>{lang === "en" ? "Created" : "Thời điểm tạo"}</th>
                                    <th>{lang === "en" ? "Provider & Attempt" : "Cổng & Lần thử"}</th>
                                    <th style={{ textAlign: "right" }}>{lang === "en" ? "Amount" : "Số tiền"}</th>
                                    <th style={{ textAlign: "center" }}>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                    <th>{lang === "en" ? "Reason" : "Lý do"}</th>
                                    <th style={{ textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={8} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en" ? "Loading refund records..." : "Đang tải danh sách hoàn tiền..."}
                                        </td>
                                    </tr>
                                ) : filteredRefunds.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en"
                                                ? "No refund records returned by the API."
                                                : "Chưa có phiếu hoàn tiền nào."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRefunds.map((refund) => (
                                        <tr
                                            key={refund.id}
                                            className={styles.tableRow}
                                            onClick={() => void handleViewRefundDetail(refund)}
                                        >
                                            <td className={styles.tableCell} style={{ color: "#F5E6AD", fontWeight: 700 }}>
                                                {refund.refundReference}
                                                <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>ID #{refund.id}</div>
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>ORD-#{refund.orderId}</strong>
                                            </td>
                                            <td className={styles.tableCell} style={{ color: "#94A3B8", fontSize: "0.78rem" }}>
                                                {formatDateTime(refund.createdAt, lang)}
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>{refund.provider}</strong>
                                                <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                    {lang === "en" ? `Attempt #${refund.attempt}` : `Lần thử #${refund.attempt}`}
                                                </div>
                                            </td>
                                            <td className={styles.tableCell} style={{ textAlign: "right", fontWeight: 700, color: "#F5E6AD" }}>
                                                {formatMoney(refund.amount, refund.currency)}
                                            </td>
                                            <td className={styles.tableCell} style={{ textAlign: "center" }}>
                                                {renderStatusBadge(refund.status)}
                                            </td>
                                            <td className={styles.tableCell} style={{ maxWidth: "220px", fontSize: "0.8rem", color: "#CBD5E1" }}>
                                                {refund.reason || "—"}
                                            </td>
                                            <td
                                                className={styles.tableCell}
                                                style={{ textAlign: "right" }}
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <div style={{ display: "inline-flex", gap: "0.4rem" }}>
                                                    <button
                                                        type="button"
                                                        disabled={saving}
                                                        onClick={() => void handleViewRefundDetail(refund)}
                                                        className={styles.secondaryGoldBtn}
                                                        style={{ padding: "0.35rem 0.6rem" }}
                                                    >
                                                        <Eye size={13} color="#D4AF37" />
                                                    </button>
                                                    {refund.status.toUpperCase() === "FAILED" && canManage && (
                                                        <button
                                                            type="button"
                                                            disabled={saving}
                                                            onClick={() => void handleRetryRefund(refund)}
                                                            className={styles.secondaryGoldBtn}
                                                            style={{ padding: "0.35rem 0.65rem", color: "#FBBF24" }}
                                                        >
                                                            <RotateCcw size={13} />
                                                            <span>{lang === "en" ? "Retry" : "Thử lại"}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* MODAL CHI TIẾT ĐƠN & ĐỐI SOÁT / HOÀN TIỀN */}
            {selectedOrder && (
                <div className={styles.modalOverlay} onClick={() => setSelectedOrder(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>ORD-#{selectedOrder.orderId}</h3>
                            <button
                                type="button"
                                onClick={() => setSelectedOrder(null)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", fontSize: "0.86rem", marginBottom: "1rem" }}>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Status" : "Trạng thái"}:</span>
                                {renderStatusBadge(selectedOrder.status)}
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Product" : "Sản phẩm"}:</span>
                                <strong>{selectedOrder.productName}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Station" : "Trạm máy"}:</span>
                                <strong>{selectedOrder.deviceId} (Slot 0{selectedOrder.slotNumber})</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Amount" : "Số tiền"}:</span>
                                <strong style={{ color: "#F5E6AD" }}>
                                    {formatMoney(selectedOrder.amount, selectedOrder.currency)}
                                </strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Created At" : "Thời điểm tạo"}:</span>
                                <strong>{formatDateTime(selectedOrder.createdAt, lang)}</strong>
                            </div>
                            {selectedOrder.failureReason && (
                                <div
                                    style={{
                                        padding: "0.7rem",
                                        borderRadius: "9px",
                                        background: "rgba(248,113,113,0.12)",
                                        border: "1px solid rgba(248,113,113,0.35)",
                                        color: "#FCA5A5",
                                        fontSize: "0.8rem",
                                    }}
                                >
                                    {selectedOrder.failureReason}
                                </div>
                            )}
                        </div>

                        {modalError && (
                            <div
                                style={{
                                    marginBottom: "0.85rem",
                                    padding: "0.65rem",
                                    borderRadius: "8px",
                                    background: "rgba(248,113,113,0.14)",
                                    color: "#F87171",
                                    fontSize: "0.82rem",
                                }}
                            >
                                {modalError}
                            </div>
                        )}

                        {canManage && selectedOrder.status === "UNCERTAIN" && (
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", marginBottom: "0.9rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#D4AF37", fontWeight: 700, marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Review Note *" : "Ghi chú đối soát *"}
                                    </label>
                                    <textarea
                                        rows={2}
                                        maxLength={400}
                                        required
                                        value={reviewNote}
                                        onChange={(e) => setReviewNote(e.target.value)}
                                        placeholder={
                                            lang === "en"
                                                ? "Summary of verification outcome..."
                                                : "Tóm tắt kết quả xác minh lệnh phun..."
                                        }
                                        className={styles.searchInput}
                                        style={{ padding: "0.55rem 0.8rem", resize: "none" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Supporting Evidence (optional)" : "Bằng chứng / Log đối chiếu (tùy chọn)"}
                                    </label>
                                    <textarea
                                        rows={2}
                                        maxLength={1000}
                                        value={reviewEvidence}
                                        onChange={(e) => setReviewEvidence(e.target.value)}
                                        placeholder={
                                            lang === "en"
                                                ? "Device ACK log, camera check, or customer confirmation..."
                                                : "Log ACK từ thiết bị, camera hoặc xác nhận khách hàng..."
                                        }
                                        className={styles.searchInput}
                                        style={{ padding: "0.55rem 0.8rem", resize: "none" }}
                                    />
                                </div>
                                <div style={{ display: "flex", gap: "0.6rem" }}>
                                    <button
                                        type="button"
                                        disabled={saving || !reviewNote.trim()}
                                        onClick={() => void handleSubmitReview("DISPENSED")}
                                        className={styles.primaryGoldBtn}
                                        style={{ flex: 1 }}
                                    >
                                        <CheckCircle2 size={14} />
                                        <span>{lang === "en" ? "Confirm Dispensed" : "Xác nhận đã phun"}</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={saving || !reviewNote.trim()}
                                        onClick={() => void handleSubmitReview("FAILED")}
                                        className={styles.secondaryGoldBtn}
                                        style={{ flex: 1, color: "#F87171" }}
                                    >
                                        <AlertOctagon size={14} />
                                        <span>{lang === "en" ? "Confirm Failed" : "Xác nhận thất bại"}</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {canManage && selectedOrder.status === "FAILED" && (
                            <form onSubmit={(e) => void handleSubmitFailedRefund(e)} style={{ marginBottom: "0.9rem" }}>
                                <div style={{ marginBottom: "0.75rem" }}>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#D4AF37", fontWeight: 700, marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Refund Reason *" : "Lý do hoàn tiền *"}
                                    </label>
                                    <textarea
                                        rows={3}
                                        maxLength={1000}
                                        required
                                        value={refundReason}
                                        onChange={(e) => setRefundReason(e.target.value)}
                                        placeholder={
                                            lang === "en"
                                                ? "Reason for full refund request..."
                                                : "Nhập lý do yêu cầu hoàn tiền cho khách..."
                                        }
                                        className={styles.searchInput}
                                        style={{ padding: "0.55rem 0.8rem", resize: "none" }}
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={saving || !refundReason.trim()}
                                    className={styles.primaryGoldBtn}
                                    style={{ width: "100%" }}
                                >
                                    <RotateCcw size={14} />
                                    <span>{lang === "en" ? "Submit Refund Request" : "Gửi yêu cầu hoàn tiền"}</span>
                                </button>
                            </form>
                        )}

                        <div style={{ display: "flex", gap: "0.6rem" }}>
                            <button
                                type="button"
                                onClick={() => router.push(`/machines/${encodeURIComponent(selectedOrder.deviceId)}`)}
                                className={styles.secondaryGoldBtn}
                                style={{ flex: 1 }}
                            >
                                {lang === "en" ? "View Station" : "Xem trạm"}
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedOrder(null)}
                                className={styles.secondaryGoldBtn}
                                style={{ flex: 1 }}
                            >
                                {lang === "en" ? "Close" : "Đóng"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL CHI TIẾT PHIẾU HOÀN TIỀN */}
            {selectedRefund && (
                <div className={styles.modalOverlay} onClick={() => setSelectedRefund(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>{selectedRefund.refundReference}</h3>
                            <button
                                type="button"
                                onClick={() => setSelectedRefund(null)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", fontSize: "0.86rem", marginBottom: "1.1rem" }}>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Status" : "Trạng thái"}:</span>
                                {renderStatusBadge(selectedRefund.status)}
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Order / Payment" : "Đơn hàng / Thanh toán"}:</span>
                                <strong>ORD-#{selectedRefund.orderId} • PAY-#{selectedRefund.paymentId}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Amount" : "Số tiền hoàn"}:</span>
                                <strong style={{ color: "#F5E6AD" }}>
                                    {formatMoney(selectedRefund.amount, selectedRefund.currency)}
                                </strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Provider / Attempt" : "Cổng / Lần thử"}:</span>
                                <strong>{selectedRefund.provider} (#{selectedRefund.attempt})</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Provider Ref" : "Mã tham chiếu cổng"}:</span>
                                <strong>{selectedRefund.providerReference || "—"}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Result Code" : "Mã kết quả"}:</span>
                                <strong>{selectedRefund.resultCode || "—"}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Requested At" : "Thời điểm yêu cầu"}:</span>
                                <strong>{formatDateTime(selectedRefund.createdAt, lang)}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Completed At" : "Hoàn tất lúc"}:</span>
                                <strong>
                                    {selectedRefund.completedAt
                                        ? formatDateTime(selectedRefund.completedAt, lang)
                                        : lang === "en"
                                            ? "Pending"
                                            : "Đang xử lý"}
                                </strong>
                            </div>
                            {selectedRefund.reason && (
                                <div
                                    style={{
                                        padding: "0.7rem",
                                        borderRadius: "9px",
                                        background: "rgba(255,255,255,0.04)",
                                        border: "1px solid rgba(255,255,255,0.1)",
                                        color: "#CBD5E1",
                                        fontSize: "0.8rem",
                                    }}
                                >
                                    {selectedRefund.reason}
                                </div>
                            )}
                        </div>

                        <div style={{ display: "flex", gap: "0.6rem" }}>
                            {selectedRefund.status.toUpperCase() === "FAILED" && canManage && (
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleRetryRefund(selectedRefund)}
                                    className={styles.primaryGoldBtn}
                                    style={{ flex: 1 }}
                                >
                                    <RotateCcw size={14} />
                                    <span>{lang === "en" ? "Retry Refund" : "Thử lại hoàn tiền"}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setSelectedRefund(null)}
                                className={styles.secondaryGoldBtn}
                                style={{ flex: 1 }}
                            >
                                {lang === "en" ? "Close" : "Đóng"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {toastMessage && (
                <div
                    style={{
                        position: "fixed",
                        bottom: "1.5rem",
                        right: "1.5rem",
                        background: "#181D2C",
                        border: "1px solid #D4AF37",
                        borderRadius: "12px",
                        padding: "0.85rem 1.15rem",
                        color: "#F5E6AD",
                        fontWeight: 600,
                        fontSize: "0.84rem",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.55rem",
                        zIndex: 99999,
                    }}
                >
                    <CheckCircle2 size={16} color="#34D399" />
                    <span>{toastMessage}</span>
                </div>
            )}
        </div>
    );
}
