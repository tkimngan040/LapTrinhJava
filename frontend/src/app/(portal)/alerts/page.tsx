// noinspection SpellCheckingInspection
"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./alerts.module.css";
import {
    Search,
    AlertTriangle,
    AlertOctagon,
    CheckCircle2,
    RefreshCw,
    MoreHorizontal,
    Wrench,
    History,
    Cpu,
    Droplets,
    ShieldAlert,
    X,
    ArrowUpRight,
    MapPin,
    Sparkles,
    Radio,
    Check,
    RotateCcw,
    Calendar,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Globe,
    UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import {
    acknowledgeAlert,
    AlertResponse,
    assignAlert,
    getAlerts,
    reopenAlert,
    resolveAlert,
} from "@/lib/alerts-api";
import { getMachines, MachineResponse } from "@/lib/machines-api";
import { createTicket, MaintenanceCategory, TicketPriority } from "@/lib/maintenance-api";
import { getCurrentUser } from "@/lib/auth-api";

type AlertSeverity = "CRITICAL" | "WARNING" | "INFO";
type AlertStatus = "OPEN" | "ACKNOWLEDGED" | "ASSIGNED" | "RESOLVED";
type AlertCategory = "MACHINE" | "INVENTORY" | "SYSTEM";
type QuickDatePreset =
    | "TODAY"
    | "THIS_WEEK"
    | "LAST_WEEK"
    | "THIS_MONTH"
    | "LAST_30_DAYS"
    | "CUSTOM";

interface AlertHistoryRecord {
    id: string;
    timestamp: string;
    actor: string;
    note: string;
}

interface AlertItem {
    id: string;
    numericId: number;
    timestamp: string;
    dateStr?: string;
    machineId: number;
    machineLabel: string;
    machineLocation: string;
    brandName: string;
    slotId: number | null;
    category: AlertCategory;
    alertType: string;
    description: string;
    severity: AlertSeverity;
    status: AlertStatus;
    remainingVolumeMl: number | null;
    thresholdMl: number | null;
    createdAtDisplay: string;
    underlyingIssuePersists: boolean;
    assignedTo: number | null;
    activeTicketId?: string;
    history: AlertHistoryRecord[];
}

function toLocalYmd(d: Date): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function addDaysToYmd(ymd: string, deltaDays: number): string {
    const [y, m, d] = ymd.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
    return toLocalYmd(dt);
}

function formatFullDisplayDate(ymd: string): string {
    const parts = ymd.split("-");
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : ymd;
}

function toAlertItem(alert: AlertResponse, machineMap: Map<number, MachineResponse>): AlertItem {
    const createdAt = new Date(alert.createdAt);
    const timestamp = Number.isNaN(createdAt.getTime())
        ? alert.createdAt
        : createdAt.toLocaleString();
    const machine = machineMap.get(alert.machineId);

    const history: AlertHistoryRecord[] = [
        {
            id: `created-${alert.id}`,
            timestamp,
            actor: "Alert Engine",
            note: alert.message,
        },
    ];

    if (alert.acknowledgedAt) {
        history.unshift({
            id: `acknowledged-${alert.id}`,
            timestamp: new Date(alert.acknowledgedAt).toLocaleString(),
            actor: alert.acknowledgedBy ? `User #${alert.acknowledgedBy}` : "User",
            note: "Alert acknowledged.",
        });
    }
    if (alert.resolvedAt) {
        history.unshift({
            id: `resolved-${alert.id}`,
            timestamp: new Date(alert.resolvedAt).toLocaleString(),
            actor: alert.resolvedBy ? `User #${alert.resolvedBy}` : "User",
            note: alert.resolution || "Alert resolved.",
        });
    }
    if (alert.reopenedAt) {
        history.unshift({
            id: `reopened-${alert.id}`,
            timestamp: new Date(alert.reopenedAt).toLocaleString(),
            actor: alert.reopenedBy ? `User #${alert.reopenedBy}` : "User",
            note: `Alert reopened (${alert.reopenCount}x).`,
        });
    }

    return {
        id: `ALT-${alert.id}`,
        numericId: alert.id,
        timestamp,
        dateStr: Number.isNaN(createdAt.getTime()) ? undefined : toLocalYmd(createdAt),
        machineId: alert.machineId,
        machineLabel: machine?.deviceIdentity || machine?.serialNumber || `Machine #${alert.machineId}`,
        machineLocation: machine?.locationName || "—",
        brandName: machine?.brandName || "—",
        slotId: alert.slotId,
        category:
            alert.alertType === "LOW_STOCK"
                ? "INVENTORY"
                : ["OFFLINE", "DOOR_OPEN", "LEAK", "DISPENSE_FAILED"].includes(alert.alertType)
                    ? "MACHINE"
                    : "SYSTEM",
        alertType: alert.alertType,
        description: alert.message,
        severity: alert.severity,
        status: alert.status,
        remainingVolumeMl: alert.remainingQuantityMl,
        thresholdMl: alert.thresholdMl,
        createdAtDisplay: timestamp,
        underlyingIssuePersists: alert.conditionActive,
        assignedTo: alert.assignedTo,
        activeTicketId: alert.maintenanceTicketId ? String(alert.maintenanceTicketId) : undefined,
        history,
    };
}

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

export default function AlertsNotificationsPage(): React.ReactElement {
    const router = useRouter();
    const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
    const defaultStart30d = useMemo(() => addDaysToYmd(todayYmd, -29), [todayYmd]);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [isRoleLoading, setIsRoleLoading] = useState(true);
    const [lockedTenantBrand, setLockedTenantBrand] = useState<string | null>(null);

    const [rawAlerts, setRawAlerts] = useState<AlertResponse[]>([]);
    const [machines, setMachines] = useState<MachineResponse[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

    const [selectedCategory, setSelectedCategory] = useState<"ALL" | AlertCategory>("ALL");
    const [selectedSeverity, setSelectedSeverity] = useState<"ALL" | AlertSeverity>("ALL");
    const [selectedStatus, setSelectedStatus] = useState<"ALL" | AlertStatus>("ALL");
    const [searchQuery, setSearchQuery] = useState<string>("");

    const [startDate, setStartDate] = useState<string>(defaultStart30d);
    const [endDate, setEndDate] = useState<string>(todayYmd);
    const [datePreset, setDatePreset] = useState<QuickDatePreset>("LAST_30_DAYS");
    const [calendarViewYear, setCalendarViewYear] = useState<number>(() => new Date().getFullYear());
    const [calendarViewMonth, setCalendarViewMonth] = useState<number>(() => new Date().getMonth());
    const [selectingEdge, setSelectingEdge] = useState<"START" | "END">("START");

    const [openDropdown, setOpenDropdown] = useState<
        "CALENDAR" | "SEVERITY" | "STATUS" | "TICKET_PRIORITY" | null
    >(null);

    const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
    const [drawerTab, setDrawerTab] = useState<"details" | "history">("details");
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [actionFeedback, setActionFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Create maintenance ticket modal
    const [isTicketModalOpen, setIsTicketModalOpen] = useState<boolean>(false);
    const [ticketPriority, setTicketPriority] = useState<TicketPriority>("HIGH");
    const [ticketAssigneeId, setTicketAssigneeId] = useState<string>("");
    const [ticketNotes, setTicketNotes] = useState<string>("");
    const [creatingTicket, setCreatingTicket] = useState<boolean>(false);

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canAcknowledgeAlert = !isRoleLoading && ["PSA", "BA", "OM", "TE", "IS"].includes(currentRole);
    const canAssignAlert = !isRoleLoading && ["PSA", "BA", "OM"].includes(currentRole);
    const canResolveAlert = !isRoleLoading && ["PSA", "BA", "OM", "TE"].includes(currentRole);
    const canDispatchTicket = !isRoleLoading && ["PSA", "BA", "OM"].includes(currentRole);

    const machineMap = useMemo(
        () => new Map(machines.map((m) => [m.id, m])),
        [machines],
    );

    const alerts = useMemo(
        () => rawAlerts.map((a) => toAlertItem(a, machineMap)),
        [rawAlerts, machineMap],
    );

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

    const formatSeverity = (sev: AlertSeverity) => {
        if (lang === "en") return sev;
        if (sev === "CRITICAL") return "Khẩn cấp";
        if (sev === "WARNING") return "Cảnh báo";
        return "Thông tin";
    };

    const formatStatus = (st: AlertStatus) => {
        const labels: Record<AlertStatus, [string, string]> = {
            OPEN: ["Open", "Đang mở"],
            ACKNOWLEDGED: ["Acknowledged", "Đã tiếp nhận"],
            ASSIGNED: ["Assigned", "Đã phân công"],
            RESOLVED: ["Resolved", "Đã xử lý"],
        };
        return labels[st][lang === "en" ? 0 : 1];
    };

    const formatCategory = (cat: AlertCategory) => {
        if (lang === "en") return cat === "MACHINE" ? "Machine" : cat === "INVENTORY" ? "Inventory" : "System";
        return cat === "MACHINE" ? "Máy" : cat === "INVENTORY" ? "Tồn kho" : "Hệ thống";
    };

    const handleApplyDatePreset = useCallback((preset: QuickDatePreset) => {
        const now = new Date();
        const todayStr = toLocalYmd(now);
        setDatePreset(preset);
        if (preset === "TODAY") {
            setStartDate(todayStr);
            setEndDate(todayStr);
        } else if (preset === "THIS_WEEK") {
            const dow = now.getDay();
            const diffToMon = dow === 0 ? -6 : 1 - dow;
            const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
            const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
            setStartDate(toLocalYmd(mon));
            setEndDate(toLocalYmd(sun));
        } else if (preset === "LAST_WEEK") {
            const dow = now.getDay();
            const diffToMon = dow === 0 ? -6 : 1 - dow;
            const lastMon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon - 7);
            const lastSun = new Date(lastMon.getFullYear(), lastMon.getMonth(), lastMon.getDate() + 6);
            setStartDate(toLocalYmd(lastMon));
            setEndDate(toLocalYmd(lastSun));
        } else if (preset === "THIS_MONTH") {
            const first = new Date(now.getFullYear(), now.getMonth(), 1);
            const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
            setStartDate(toLocalYmd(first));
            setEndDate(toLocalYmd(last));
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
            const dt = new Date(calendarViewYear, calendarViewMonth - 1, prevMonthDays - i);
            cells.push({ ymd: toLocalYmd(dt), dayNum: prevMonthDays - i, isCurrentMonth: false });
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const dt = new Date(calendarViewYear, calendarViewMonth, d);
            cells.push({ ymd: toLocalYmd(dt), dayNum: d, isCurrentMonth: true });
        }
        while (cells.length < 42) {
            const nextD = cells.length - (startWeekday + daysInMonth) + 1;
            const dt = new Date(calendarViewYear, calendarViewMonth + 1, nextD);
            cells.push({ ymd: toLocalYmd(dt), dayNum: nextD, isCurrentMonth: false });
        }
        return cells;
    }, [calendarViewYear, calendarViewMonth]);

    const handleSelectCalendarDay = (pickedYmd: string) => {
        setDatePreset("CUSTOM");
        if (selectingEdge === "START") {
            if (pickedYmd > endDate) {
                setStartDate(pickedYmd);
                setEndDate(pickedYmd);
            } else {
                setStartDate(pickedYmd);
            }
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

    const monthTitleText = useMemo(() => {
        const dt = new Date(calendarViewYear, calendarViewMonth, 1);
        return dt.toLocaleDateString(lang === "en" ? "en-US" : "vi-VN", { month: "long", year: "numeric" });
    }, [calendarViewYear, calendarViewMonth, lang]);

    const selectedAlert = useMemo(() => alerts.find((a) => a.id === selectedAlertId) || null, [alerts, selectedAlertId]);

    const refreshAlerts = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const [alertsRes, machinesRes] = await Promise.all([
                getAlerts(false),
                getMachines().catch(() => [] as MachineResponse[]),
            ]);
            setRawAlerts(alertsRes);
            if (machinesRes.length > 0) setMachines(machinesRes);
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : "Could not load alerts.");
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        try {
            const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (savedLang === "vi" || savedLang === "en") setLang(savedLang);
        } catch {
            // Safe fallback
        }

        const initRole = async () => {
            try {
                const rawUser = sessionStorage.getItem("scentstation-user") || localStorage.getItem("scentstation-user");
                if (rawUser) {
                    const parsedUser = JSON.parse(rawUser);
                    const resolvedRole = normalizeRole(parsedUser.roleCode || parsedUser.role || parsedUser.roles?.[0]);
                    setCurrentRole(resolvedRole);
                    setLockedTenantBrand(resolvedRole === "BA" ? parsedUser.brandScope || parsedUser.brand || null : null);
                    setIsRoleLoading(false);
                    return;
                }
                const me = await getCurrentUser();
                const resolvedRole = normalizeRole(me.roles?.[0]);
                setCurrentRole(resolvedRole);
            } catch {
                // Keep default
            } finally {
                setIsRoleLoading(false);
            }
        };

        void initRole();
        void refreshAlerts();
        const handleFocus = () => void refreshAlerts();
        window.addEventListener("focus", handleFocus);
        return () => window.removeEventListener("focus", handleFocus);
    }, [refreshAlerts]);

    const updateAlert = useCallback((response: AlertResponse) => {
        setRawAlerts((current) => current.map((a) => (a.id === response.id ? response : a)));
    }, []);

    const contextFilteredAlerts = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return alerts.filter((a) => {
            const dStr = a.dateStr || todayYmd;
            const matchesDate = dStr >= startDate && dStr <= endDate;
            const matchesStatus = selectedStatus === "ALL" || a.status === selectedStatus;
            const matchesSearch =
                !q ||
                a.id.toLowerCase().includes(q) ||
                a.machineLabel.toLowerCase().includes(q) ||
                a.brandName.toLowerCase().includes(q) ||
                a.alertType.toLowerCase().includes(q) ||
                a.description.toLowerCase().includes(q);
            return matchesDate && matchesStatus && matchesSearch;
        });
    }, [alerts, startDate, endDate, todayYmd, selectedStatus, searchQuery]);

    const baseFilteredAlerts = useMemo(
        () => contextFilteredAlerts.filter((a) => selectedCategory === "ALL" || a.category === selectedCategory),
        [contextFilteredAlerts, selectedCategory]
    );

    const displayedAlerts = useMemo(
        () => baseFilteredAlerts.filter((a) => selectedSeverity === "ALL" || a.severity === selectedSeverity),
        [baseFilteredAlerts, selectedSeverity]
    );

    const summaryCounts = useMemo(
        () => ({
            ALL: baseFilteredAlerts.length,
            CRITICAL: baseFilteredAlerts.filter((a) => a.severity === "CRITICAL").length,
            WARNING: baseFilteredAlerts.filter((a) => a.severity === "WARNING").length,
            INFO: baseFilteredAlerts.filter((a) => a.severity === "INFO").length,
        }),
        [baseFilteredAlerts]
    );

    const handleResetFilters = () => {
        setStartDate(defaultStart30d);
        setEndDate(todayYmd);
        setDatePreset("LAST_30_DAYS");
        setSelectedCategory("ALL");
        setSelectedSeverity("ALL");
        setSelectedStatus("ALL");
        setSearchQuery("");
        setOpenDropdown(null);
    };

    const performAlertAction = async (
        alertItem: AlertItem,
        action: () => Promise<AlertResponse>,
        successMessage: string,
    ) => {
        setSelectedAlertId(alertItem.id);
        setActionFeedback(null);
        setBusyAlertId(alertItem.id);
        try {
            updateAlert(await action());
            setActionFeedback({ type: "success", text: successMessage });
            showToast(successMessage);
        } catch (error) {
            setActionFeedback({
                type: "error",
                text: error instanceof Error ? error.message : "Thao tác thất bại.",
            });
        } finally {
            setBusyAlertId(null);
        }
    };

    const handleAcknowledge = (alert: AlertItem) => {
        void performAlertAction(
            alert,
            () => acknowledgeAlert(alert.numericId),
            lang === "en" ? "Alert acknowledged." : "Đã xác nhận tiếp nhận cảnh báo.",
        );
    };

    const handleAssign = (alert: AlertItem) => {
        const input = window.prompt(
            lang === "en" ? "Enter the assignee's numeric user ID:" : "Nhập ID số của nhân viên được giao:",
            alert.assignedTo ? String(alert.assignedTo) : "",
        );
        if (input === null) return;
        const assigneeId = Number(input.trim());
        if (!Number.isSafeInteger(assigneeId) || assigneeId <= 0) {
            setSelectedAlertId(alert.id);
            setActionFeedback({
                type: "error",
                text: lang === "en" ? "Enter a valid positive user ID." : "ID nhân viên phải là số nguyên dương.",
            });
            return;
        }
        void performAlertAction(
            alert,
            () => assignAlert(alert.numericId, assigneeId),
            lang === "en" ? "Alert assigned." : "Đã phân công cảnh báo.",
        );
    };

    const handleResolve = (alert: AlertItem) => {
        const reason = window.prompt(lang === "en" ? "Resolution reason:" : "Lý do xử lý cảnh báo:");
        if (reason === null) return;
        if (!reason.trim()) {
            setSelectedAlertId(alert.id);
            setActionFeedback({
                type: "error",
                text: lang === "en" ? "A resolution reason is required." : "Cần nhập lý do xử lý.",
            });
            return;
        }
        void performAlertAction(
            alert,
            () => resolveAlert(alert.numericId, reason.trim()),
            lang === "en" ? "Alert resolved." : "Đã đóng cảnh báo.",
        );
    };

    const handleReopen = (alert: AlertItem) => {
        const reason = window.prompt(lang === "en" ? "Reason for reopening:" : "Lý do mở lại cảnh báo:");
        if (reason === null) return;
        if (!reason.trim()) {
            setSelectedAlertId(alert.id);
            setActionFeedback({
                type: "error",
                text: lang === "en" ? "A reason is required." : "Cần nhập lý do mở lại.",
            });
            return;
        }
        void performAlertAction(
            alert,
            () => reopenAlert(alert.numericId, reason.trim()),
            lang === "en" ? "Alert reopened." : "Đã mở lại cảnh báo.",
        );
    };

    const openCreateTicketModal = (alertItem: AlertItem) => {
        setSelectedAlertId(alertItem.id);
        setActionFeedback(null);
        if (!canDispatchTicket) return;
        if (alertItem.activeTicketId) {
            router.push("/maintenance");
            return;
        }
        setTicketPriority(alertItem.severity === "CRITICAL" ? "CRITICAL" : "HIGH");
        setTicketAssigneeId(alertItem.assignedTo ? String(alertItem.assignedTo) : "");
        setTicketNotes(`${alertItem.alertType} — ${alertItem.machineLabel}: ${alertItem.description}`);
        setOpenDropdown(null);
        setIsTicketModalOpen(true);
    };

    const handleCreateTicketSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!selectedAlert || !canDispatchTicket) return;
        setCreatingTicket(true);
        setActionFeedback(null);
        try {
            const category: MaintenanceCategory =
                selectedAlert.alertType === "LOW_STOCK"
                    ? "REFILL"
                    : selectedAlert.alertType === "OFFLINE"
                        ? "OFFLINE"
                        : selectedAlert.alertType === "LEAK"
                            ? "LEAK"
                            : selectedAlert.alertType === "DISPENSE_FAILED"
                                ? "DISPENSING"
                                : "REPAIR";
            const parsedAssignee = ticketAssigneeId.trim() ? Number(ticketAssigneeId.trim()) : null;
            const created = await createTicket({
                machineId: selectedAlert.machineId,
                title: `[${selectedAlert.id}] ${selectedAlert.alertType}`,
                description: ticketNotes.trim() || selectedAlert.description,
                category,
                priority: ticketPriority,
                dueAt: null,
                assigneeId: parsedAssignee && Number.isSafeInteger(parsedAssignee) && parsedAssignee > 0 ? parsedAssignee : null,
            });
            setIsTicketModalOpen(false);
            showToast(
                lang === "en"
                    ? `Created maintenance ticket #${created.id}.`
                    : `Đã tạo phiếu bảo trì #${created.id}.`,
            );
            void refreshAlerts();
        } catch (err) {
            setActionFeedback({
                type: "error",
                text: err instanceof Error ? err.message : "Không thể tạo phiếu bảo trì.",
            });
        } finally {
            setCreatingTicket(false);
        }
    };

    const renderSeverityBadge = (sev: AlertSeverity) => {
        if (sev === "CRITICAL") return <span className={styles.sevCritical}><AlertOctagon size={12} /> {formatSeverity(sev)}</span>;
        if (sev === "WARNING") return <span className={styles.sevHigh}><AlertTriangle size={12} /> {formatSeverity(sev)}</span>;
        return <span className={styles.sevLow}><Radio size={12} /> {formatSeverity(sev)}</span>;
    };

    const renderStatusBadge = (st: AlertStatus) => {
        if (st === "OPEN") return <span className={styles.statusOpen}>● {formatStatus(st)}</span>;
        if (st !== "RESOLVED") return <span className={styles.statusInvestigating}>◐ {formatStatus(st)}</span>;
        return <span className={styles.statusResolved}><CheckCircle2 size={12} /> {formatStatus(st)}</span>;
    };

    const severityCards: { key: "ALL" | AlertSeverity; label: string; count: number; color: string }[] = [
        { key: "ALL", label: lang === "en" ? "All" : "Tất cả", count: summaryCounts.ALL, color: "#FFFFFF" },
        { key: "CRITICAL", label: formatSeverity("CRITICAL"), count: summaryCounts.CRITICAL, color: "#F87171" },
        { key: "WARNING", label: formatSeverity("WARNING"), count: summaryCounts.WARNING, color: "#FB923C" },
        { key: "INFO", label: formatSeverity("INFO"), count: summaryCounts.INFO, color: "#38BDF8" },
    ];

    const categoryTabs: { id: "ALL" | AlertCategory; label: string; icon: typeof ShieldAlert; count: number }[] = [
        { id: "ALL", label: lang === "en" ? "All" : "Tất cả", icon: ShieldAlert, count: contextFilteredAlerts.length },
        { id: "MACHINE", label: formatCategory("MACHINE"), icon: Cpu, count: contextFilteredAlerts.filter((a) => a.category === "MACHINE").length },
        { id: "INVENTORY", label: formatCategory("INVENTORY"), icon: Droplets, count: contextFilteredAlerts.filter((a) => a.category === "INVENTORY").length },
        { id: "SYSTEM", label: formatCategory("SYSTEM"), icon: Radio, count: contextFilteredAlerts.filter((a) => a.category === "SYSTEM").length },
    ];

    return (
        <div
            className={`${styles.container} notranslate`}
            translate="no"
            onClick={() => {
                setOpenMenuId(null);
                setOpenDropdown(null);
            }}
        >
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>
                            {lang === "en" ? "Alerts" : "Cảnh báo hệ thống"}
                        </h1>
                        <div className={styles.scopeBadge}>
                            <span>{roleConfig.label}</span>
                            {lockedTenantBrand && <span>• {lockedTenantBrand}</span>}
                        </div>
                    </div>

                    <div className={styles.headerActions} onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => void refreshAlerts()}
                            disabled={isLoading}
                            className={styles.secondaryGoldBtn}
                        >
                            <RotateCcw size={13} color="#D4AF37" />
                            <span>{isLoading ? (lang === "en" ? "Loading..." : "Đang tải...") : lang === "en" ? "Refresh" : "Làm mới"}</span>
                        </button>
                    </div>
                </div>

                {/* KPI MỨC ĐỘ */}
                <div className={styles.summaryGrid}>
                    {severityCards.map((card) => (
                        <div
                            key={card.key}
                            onClick={() => setSelectedSeverity(card.key)}
                            className={`${styles.summaryCard} ${selectedSeverity === card.key ? styles.summaryCardActive : ""}`}
                        >
                            <div style={{ fontSize: "0.76rem", color: "#94A3B8", fontWeight: 600 }}>{card.label}</div>
                            <div style={{ fontSize: "1.5rem", fontWeight: 800, color: card.color, marginTop: "0.25rem" }}>{card.count}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* TAB DANH MỤC */}
            <div className={styles.categoryTabsBar}>
                {categoryTabs.map((tab) => {
                    const IconComp = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSelectedCategory(tab.id)}
                            className={`${styles.categoryTabBtn} ${selectedCategory === tab.id ? styles.categoryTabBtnActive : ""}`}
                        >
                            <IconComp size={14} />
                            <span>{tab.label}</span>
                            <span className={styles.categoryBadge}>{tab.count}</span>
                        </button>
                    );
                })}
            </div>

            {/* BỘ LỌC */}
            <div className={styles.filterBar} onClick={(e) => e.stopPropagation()}>
                <div className={styles.filterRowTop}>
                    <div className={styles.searchWrapper}>
                        <Search className={styles.searchIcon} />
                        <input
                            type="text"
                            placeholder={lang === "en" ? "Search alert ID, station, brand, alert type..." : "Tìm mã cảnh báo, trạm, thương hiệu, loại cảnh báo..."}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className={styles.searchInput}
                        />
                        {searchQuery && (
                            <button type="button" onClick={() => setSearchQuery("")} style={{ position: "absolute", right: "0.6rem", background: "none", border: "none", color: "#94A3B8", cursor: "pointer" }}>
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* LỊCH */}
                    <div className={styles.customDropdownWrap}>
                        <button
                            type="button"
                            onClick={() => setOpenDropdown(openDropdown === "CALENDAR" ? null : "CALENDAR")}
                            className={`${styles.customDropdownTrigger} ${openDropdown === "CALENDAR" ? styles.customDropdownTriggerActive : ""}`}
                        >
                            <Calendar size={14} color="#D4AF37" />
                            <span>{formatFullDisplayDate(startDate)} — {formatFullDisplayDate(endDate)}</span>
                            <ChevronDown size={13} color="#D4AF37" />
                        </button>

                        {openDropdown === "CALENDAR" && (
                            <div className={styles.calendarPopover}>
                                <div className={styles.calendarHeader}>
                                    <button type="button" onClick={() => { if (calendarViewMonth === 0) { setCalendarViewMonth(11); setCalendarViewYear((y) => y - 1); } else { setCalendarViewMonth((m) => m - 1); } }} className={styles.calendarNavBtn}>
                                        <ChevronLeft size={14} />
                                    </button>
                                    <span className={styles.calendarMonthTitle}>{monthTitleText}</span>
                                    <button type="button" onClick={() => { if (calendarViewMonth === 11) { setCalendarViewMonth(0); setCalendarViewYear((y) => y + 1); } else { setCalendarViewMonth((m) => m + 1); } }} className={styles.calendarNavBtn}>
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                                <div className={styles.calendarWeekdaysGrid}>
                                    {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((wd) => <span key={wd}>{wd}</span>)}
                                </div>
                                <div className={styles.calendarDaysGrid}>
                                    {calendarGridCells.map((cell) => (
                                        <button
                                            key={cell.ymd}
                                            type="button"
                                            onClick={() => handleSelectCalendarDay(cell.ymd)}
                                            className={`${styles.calendarDayBtn} ${!cell.isCurrentMonth ? styles.calendarDayMuted : ""} ${cell.ymd > startDate && cell.ymd < endDate ? styles.calendarDayInRange : ""} ${cell.ymd === startDate || cell.ymd === endDate ? styles.calendarDaySelected : ""}`}
                                        >
                                            {cell.dayNum}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* MỨC ĐỘ */}
                    <div className={styles.customDropdownWrap}>
                        <button type="button" onClick={() => setOpenDropdown(openDropdown === "SEVERITY" ? null : "SEVERITY")} className={styles.customDropdownTrigger}>
                            <span>{selectedSeverity === "ALL" ? (lang === "en" ? "All Severity" : "Mọi mức độ") : formatSeverity(selectedSeverity)}</span>
                            <ChevronDown size={13} color="#D4AF37" />
                        </button>
                        {openDropdown === "SEVERITY" && (
                            <div className={`${styles.customDropdownMenu} ${styles.customDropdownMenuRight}`}>
                                {(["ALL", "CRITICAL", "WARNING", "INFO"] as const).map((sev) => (
                                    <button key={sev} type="button" onClick={() => { setSelectedSeverity(sev); setOpenDropdown(null); }} className={`${styles.customDropdownItem} ${selectedSeverity === sev ? styles.customDropdownItemActive : ""}`}>
                                        <span>{sev === "ALL" ? (lang === "en" ? "All Severity" : "Mọi mức độ") : formatSeverity(sev)}</span>
                                        {selectedSeverity === sev && <Check size={13} color="#D4AF37" />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* TRẠNG THÁI */}
                    <div className={styles.customDropdownWrap}>
                        <button type="button" onClick={() => setOpenDropdown(openDropdown === "STATUS" ? null : "STATUS")} className={styles.customDropdownTrigger}>
                            <span>{selectedStatus === "ALL" ? (lang === "en" ? "All Status" : "Mọi trạng thái") : formatStatus(selectedStatus)}</span>
                            <ChevronDown size={13} color="#D4AF37" />
                        </button>
                        {openDropdown === "STATUS" && (
                            <div className={`${styles.customDropdownMenu} ${styles.customDropdownMenuRight}`}>
                                {(["ALL", "OPEN", "ACKNOWLEDGED", "ASSIGNED", "RESOLVED"] as const).map((st) => (
                                    <button key={st} type="button" onClick={() => { setSelectedStatus(st); setOpenDropdown(null); }} className={`${styles.customDropdownItem} ${selectedStatus === st ? styles.customDropdownItemActive : ""}`}>
                                        <span>{st === "ALL" ? (lang === "en" ? "All Status" : "Mọi trạng thái") : formatStatus(st)}</span>
                                        {selectedStatus === st && <Check size={13} color="#D4AF37" />}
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

                    <button type="button" onClick={handleResetFilters} className={styles.secondaryGoldBtn}>
                        <RefreshCw size={13} />
                        <span>{lang === "en" ? "Clear Filters" : "Xóa lọc"}</span>
                    </button>
                </div>
            </div>

            {loadError && (
                <div role="alert" style={{ padding: "1rem", marginBottom: "1rem", borderRadius: "10px", color: "#F87171", background: "rgba(248, 113, 113, 0.12)", border: "1px solid rgba(248, 113, 113, 0.4)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
                    <span>{lang === "en" ? "Could not load alerts: " : "Không tải được cảnh báo: "}{loadError}</span>
                    <button type="button" onClick={() => void refreshAlerts()} className={styles.secondaryGoldBtn}>
                        {lang === "en" ? "Retry" : "Thử lại"}
                    </button>
                </div>
            )}

            {/* BẢNG CẢNH BÁO */}
            {isLoading ? (
                <div role="status" style={{ textAlign: "center", padding: "3rem", background: "#121622", borderRadius: "14px", border: "1px solid rgba(255,255,255,0.12)", color: "#CBD5E1" }}>
                    {lang === "en" ? "Loading alerts..." : "Đang tải cảnh báo..."}
                </div>
            ) : loadError && alerts.length === 0 ? null : displayedAlerts.length > 0 ? (
                <div className={styles.tableCard}>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                            <tr>
                                <th>{lang === "en" ? "Time & ID" : "Thời điểm & Mã"}</th>
                                <th>{lang === "en" ? "Station & Brand" : "Trạm & Thương hiệu"}</th>
                                <th>{lang === "en" ? "Alert Type" : "Loại cảnh báo"}</th>
                                <th>{lang === "en" ? "Level" : "Mức tồn"}</th>
                                <th>{lang === "en" ? "Severity" : "Mức độ"}</th>
                                <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                <th style={{ textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {displayedAlerts.map((alert) => (
                                <tr
                                    key={alert.id}
                                    className={`${styles.tableRow} ${selectedAlert?.id === alert.id ? styles.tableRowSelected : ""}`}
                                    onClick={() => {
                                        setSelectedAlertId(alert.id);
                                        setDrawerTab("details");
                                        setActionFeedback(null);
                                    }}
                                >
                                    <td className={styles.tableCell} style={{ whiteSpace: "nowrap" }}>
                                        <div>{alert.timestamp}</div>
                                        <div style={{ fontSize: "0.76rem", color: "#F5E6AD", fontWeight: 700 }}>{alert.id}</div>
                                    </td>
                                    <td className={styles.tableCell}>
                                        <div style={{ fontWeight: 700 }}>{alert.machineLabel}</div>
                                        <div style={{ fontSize: "0.76rem", color: "#94A3B8" }}>
                                            {alert.brandName}{alert.machineLocation !== "—" ? ` • ${alert.machineLocation}` : ""}
                                        </div>
                                    </td>
                                    <td className={styles.tableCell}>
                                        <div style={{ fontWeight: 700, color: "#F5E6AD" }}>{alert.alertType}</div>
                                        <div style={{ fontSize: "0.76rem", color: "#CBD5E1", maxWidth: "260px" }}>{alert.description}</div>
                                    </td>
                                    <td className={styles.tableCell} style={{ whiteSpace: "nowrap" }}>
                                        <strong style={{ color: alert.underlyingIssuePersists ? "#F87171" : "#34D399" }}>
                                            {alert.remainingVolumeMl === null ? "—" : `${alert.remainingVolumeMl}ml`}
                                            {alert.thresholdMl === null ? "" : ` / ${lang === "en" ? "threshold" : "ngưỡng"} ${alert.thresholdMl}ml`}
                                        </strong>
                                    </td>
                                    <td className={styles.tableCell}>{renderSeverityBadge(alert.severity)}</td>
                                    <td className={styles.tableCell}>
                                        {renderStatusBadge(alert.status)}
                                        {alert.activeTicketId && (
                                            <div style={{ fontSize: "0.72rem", color: "#F5E6AD", marginTop: "3px" }}>#{alert.activeTicketId}</div>
                                        )}
                                    </td>
                                    <td className={styles.tableCell} style={{ textAlign: "right", position: "relative" }} onClick={(e) => e.stopPropagation()}>
                                        <button type="button" className={styles.actionButton} style={{ padding: "0.38rem 0.55rem" }} onClick={() => setOpenMenuId(openMenuId === alert.id ? null : alert.id)}>
                                            <MoreHorizontal size={15} color="#D4AF37" />
                                        </button>
                                        {openMenuId === alert.id && (
                                            <div className={`${styles.customDropdownMenu} ${styles.customDropdownMenuRight}`}>
                                                <button type="button" onClick={() => { setSelectedAlertId(alert.id); setDrawerTab("details"); setOpenMenuId(null); }} className={styles.customDropdownItem}>
                                                    {lang === "en" ? "View Details" : "Xem chi tiết"}
                                                </button>
                                                {canAcknowledgeAlert && alert.status !== "RESOLVED" && (
                                                    <button type="button" disabled={busyAlertId === alert.id} onClick={() => { handleAcknowledge(alert); setOpenMenuId(null); }} className={styles.customDropdownItem} style={{ color: "#38BDF8" }}>
                                                        {lang === "en" ? "Acknowledge" : "Xác nhận tiếp nhận"}
                                                    </button>
                                                )}
                                                {canAssignAlert && alert.status !== "RESOLVED" && (
                                                    <button type="button" disabled={busyAlertId === alert.id} onClick={() => { handleAssign(alert); setOpenMenuId(null); }} className={styles.customDropdownItem}>
                                                        {lang === "en" ? "Assign" : "Phân công"}
                                                    </button>
                                                )}
                                                {canDispatchTicket && (
                                                    <button type="button" onClick={() => { openCreateTicketModal(alert); setOpenMenuId(null); }} className={styles.customDropdownItem} style={{ color: "#F5E6AD" }}>
                                                        {alert.activeTicketId
                                                            ? (lang === "en" ? `View Ticket #${alert.activeTicketId}` : `Xem phiếu #${alert.activeTicketId}`)
                                                            : (lang === "en" ? "Create Ticket" : "Tạo phiếu bảo trì")}
                                                    </button>
                                                )}
                                                {canResolveAlert && alert.status !== "RESOLVED" && (
                                                    <button type="button" disabled={busyAlertId === alert.id} onClick={() => { handleResolve(alert); setOpenMenuId(null); }} className={styles.customDropdownItem} style={{ color: "#34D399" }}>
                                                        {lang === "en" ? "Resolve" : "Đánh dấu đã xử lý"}
                                                    </button>
                                                )}
                                                {canResolveAlert && alert.status === "RESOLVED" && (
                                                    <button type="button" disabled={busyAlertId === alert.id} onClick={() => { handleReopen(alert); setOpenMenuId(null); }} className={styles.customDropdownItem} style={{ color: "#FBBF24" }}>
                                                        {lang === "en" ? "Reopen" : "Mở lại"}
                                                    </button>
                                                )}
                                                <button type="button" onClick={() => { setSelectedAlertId(alert.id); setDrawerTab("history"); setOpenMenuId(null); }} className={styles.customDropdownItem}>
                                                    {lang === "en" ? "View History" : "Xem lịch sử"}
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div style={{ textAlign: "center", padding: "3rem", background: "#121622", borderRadius: "14px", border: "1px solid rgba(255,255,255,0.12)" }}>
                    <p style={{ fontSize: "1rem", fontWeight: 700, color: "#F5E6AD", marginBottom: "0.75rem" }}>
                        {lang === "en" ? "No alerts found" : "Không có cảnh báo phù hợp"}
                    </p>
                    <button type="button" onClick={handleResetFilters} className={styles.secondaryGoldBtn}>
                        {lang === "en" ? "Clear Filters" : "Xóa bộ lọc"}
                    </button>
                </div>
            )}

            {/* MODAL CHI TIẾT CẢNH BÁO */}
            {selectedAlert && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedAlertId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeader}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.25rem", flexWrap: "wrap" }}>
                                        <strong style={{ color: "#D4AF37", fontSize: "0.82rem" }}>{selectedAlert.id}</strong>
                                        {renderSeverityBadge(selectedAlert.severity)}
                                        {renderStatusBadge(selectedAlert.status)}
                                    </div>
                                    <h2 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0 }}>{selectedAlert.alertType}</h2>
                                    <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: "2px" }}>
                                        {selectedAlert.timestamp} • {selectedAlert.machineLabel}{selectedAlert.brandName !== "—" ? ` • ${selectedAlert.brandName}` : ""}
                                    </div>
                                </div>

                                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexShrink: 0, flexWrap: "wrap" }}>
                                    {canDispatchTicket && (
                                        <button type="button" onClick={() => openCreateTicketModal(selectedAlert)} className={styles.secondaryGoldBtn}>
                                            <Wrench size={14} color="#D4AF37" />
                                            <span>{selectedAlert.activeTicketId ? `#${selectedAlert.activeTicketId}` : lang === "en" ? "Ticket" : "Tạo phiếu"}</span>
                                        </button>
                                    )}
                                    {canAcknowledgeAlert && selectedAlert.status !== "RESOLVED" && (
                                        <button type="button" onClick={() => handleAcknowledge(selectedAlert)} disabled={busyAlertId === selectedAlert.id} className={styles.secondaryGoldBtn}>
                                            <Check size={14} /><span>{lang === "en" ? "Acknowledge" : "Tiếp nhận"}</span>
                                        </button>
                                    )}
                                    {canAssignAlert && selectedAlert.status !== "RESOLVED" && (
                                        <button type="button" onClick={() => handleAssign(selectedAlert)} disabled={busyAlertId === selectedAlert.id} className={styles.secondaryGoldBtn}>
                                            <UserPlus size={14} /><span>{lang === "en" ? "Assign" : "Phân công"}</span>
                                        </button>
                                    )}
                                    {canResolveAlert && (
                                        <button
                                            type="button"
                                            onClick={() => selectedAlert.status === "RESOLVED" ? handleReopen(selectedAlert) : handleResolve(selectedAlert)}
                                            disabled={busyAlertId === selectedAlert.id}
                                            className={styles.primaryGoldBtn}
                                        >
                                            <Check size={14} />
                                            <span>{selectedAlert.status === "RESOLVED" ? (lang === "en" ? "Reopen" : "Mở lại") : lang === "en" ? "Resolve" : "Đóng cảnh báo"}</span>
                                        </button>
                                    )}
                                    <button type="button" onClick={() => setSelectedAlertId(null)} className={styles.secondaryGoldBtn} style={{ padding: "0.45rem 0.6rem" }}>
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className={styles.drawerTabsBar}>
                            <button type="button" onClick={() => setDrawerTab("details")} className={`${styles.categoryTabBtn} ${drawerTab === "details" ? styles.categoryTabBtnActive : ""}`} style={{ justifyContent: "center" }}>
                                <Sparkles size={14} />
                                <span>{lang === "en" ? "Details" : "Chi tiết"}</span>
                            </button>
                            <button type="button" onClick={() => setDrawerTab("history")} className={`${styles.categoryTabBtn} ${drawerTab === "history" ? styles.categoryTabBtnActive : ""}`} style={{ justifyContent: "center" }}>
                                <History size={14} />
                                <span>{lang === "en" ? `History (${selectedAlert.history.length})` : `Lịch sử (${selectedAlert.history.length})`}</span>
                            </button>
                        </div>

                        <div className={styles.drawerBody}>
                            {actionFeedback && (
                                <div style={{ marginBottom: "0.85rem", padding: "0.75rem 0.95rem", borderRadius: "10px", background: actionFeedback.type === "success" ? "rgba(52, 211, 153, 0.14)" : "rgba(248, 113, 113, 0.14)", border: `1px solid ${actionFeedback.type === "success" ? "rgba(52, 211, 153, 0.4)" : "rgba(248, 113, 113, 0.45)"}`, color: actionFeedback.type === "success" ? "#34D399" : "#F87171", fontSize: "0.84rem" }}>
                                    {actionFeedback.text}
                                </div>
                            )}

                            {drawerTab === "details" ? (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    <div className={styles.glassCard}>
                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", marginBottom: "0.35rem" }}>
                                            <strong style={{ color: "#D4AF37" }}>{lang === "en" ? "Description" : "Mô tả sự cố"}</strong>
                                            <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Created:" : "Tạo lúc:"} {selectedAlert.createdAtDisplay}</span>
                                        </div>
                                        <p style={{ margin: 0, color: "#E2E8F0", fontSize: "0.88rem", lineHeight: 1.5 }}>{selectedAlert.description}</p>
                                    </div>

                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem" }}>
                                        <div className={styles.glassCard} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                            <div>
                                                <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Station" : "Trạm Kiosk"}</div>
                                                <div style={{ fontWeight: 700 }}>{selectedAlert.machineLabel}</div>
                                                {selectedAlert.machineLocation !== "—" && (
                                                    <div style={{ fontSize: "0.78rem", color: "#CBD5E1" }}>
                                                        <MapPin size={12} color="#D4AF37" style={{ display: "inline", marginRight: "4px" }} />
                                                        {selectedAlert.machineLocation}
                                                    </div>
                                                )}
                                            </div>
                                            <button type="button" onClick={() => router.push(`/machines/${selectedAlert.machineId}`)} className={styles.secondaryGoldBtn} style={{ padding: "0.4rem 0.65rem", fontSize: "0.76rem" }}>
                                                <span>{lang === "en" ? "Open" : "Mở máy"}</span>
                                                <ArrowUpRight size={12} />
                                            </button>
                                        </div>

                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Slot & Assignment" : "Khoang & Phân công"}</div>
                                            <div style={{ fontWeight: 700, color: "#F5E6AD" }}>
                                                {selectedAlert.slotId === null ? (lang === "en" ? "No linked slot" : "Không có khoang liên kết") : `${lang === "en" ? "Slot" : "Khoang"} #${selectedAlert.slotId}`}
                                            </div>
                                            <div style={{ fontSize: "0.78rem", color: "#CBD5E1" }}>
                                                {formatCategory(selectedAlert.category)} • {selectedAlert.assignedTo ? `User #${selectedAlert.assignedTo}` : (lang === "en" ? "Unassigned" : "Chưa phân công")}
                                            </div>
                                        </div>
                                    </div>

                                    <div className={styles.glassCard}>
                                        <strong style={{ color: "#D4AF37", fontSize: "0.82rem" }}>{lang === "en" ? "Condition Status" : "Tình trạng cảm biến / điều kiện"}</strong>
                                        <p style={{ margin: "0.35rem 0 0", color: "#CBD5E1", fontSize: "0.84rem" }}>
                                            {selectedAlert.underlyingIssuePersists
                                                ? (lang === "en" ? "The reported condition is still active." : "Điều kiện gây cảnh báo vẫn đang hoạt động.")
                                                : (lang === "en" ? "The reported condition is no longer active." : "Điều kiện gây cảnh báo hiện đã ổn định.")}
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                                    {selectedAlert.history.map((h) => (
                                        <div key={h.id} className={styles.glassCard} style={{ borderLeft: "3px solid #D4AF37" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                                                <strong>{h.actor}</strong>
                                                <span style={{ color: "#F5E6AD", fontSize: "0.78rem" }}>{h.timestamp}</span>
                                            </div>
                                            <p style={{ margin: "0.3rem 0 0 0", fontSize: "0.82rem", color: "#CBD5E1" }}>{h.note}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className={styles.drawerFooter}>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Slot" : "Khoang"}</span>
                                <strong>{selectedAlert.slotId === null ? "—" : `#${selectedAlert.slotId}`}</strong>
                            </div>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Remaining" : "Còn lại"}</span>
                                <strong style={{ color: selectedAlert.underlyingIssuePersists ? "#F87171" : "#34D399" }}>
                                    {selectedAlert.remainingVolumeMl === null ? "—" : `${selectedAlert.remainingVolumeMl}ml`}
                                </strong>
                            </div>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Threshold" : "Ngưỡng"}</span>
                                <strong style={{ color: "#F5E6AD" }}>{selectedAlert.thresholdMl === null ? "—" : `${selectedAlert.thresholdMl}ml`}</strong>
                            </div>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Condition" : "Điều kiện"}</span>
                                <strong style={{ color: selectedAlert.underlyingIssuePersists ? "#FBBF24" : "#34D399" }}>
                                    {selectedAlert.underlyingIssuePersists ? (lang === "en" ? "Fault Active" : "Còn lỗi") : (lang === "en" ? "Normal" : "Ổn định")}
                                </strong>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL TẠO PHIẾU BẢO TRÌ */}
            {isTicketModalOpen && selectedAlert && canDispatchTicket && (
                <div className={styles.modalOverlay} onClick={() => setIsTicketModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
                                {lang === "en" ? "Create Maintenance Ticket" : "Tạo phiếu bảo trì"}
                            </h3>
                            <button type="button" onClick={() => setIsTicketModalOpen(false)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}>
                                <X size={15} />
                            </button>
                        </div>

                        <form onSubmit={(e) => void handleCreateTicketSubmit(e)}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.9rem" }}>
                                <div className={styles.customDropdownWrap}>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Priority" : "Mức ưu tiên"}
                                    </label>
                                    <button type="button" onClick={() => setOpenDropdown(openDropdown === "TICKET_PRIORITY" ? null : "TICKET_PRIORITY")} className={styles.customDropdownTrigger} style={{ width: "100%" }}>
                                        <span>{ticketPriority}</span>
                                        <ChevronDown size={13} color="#D4AF37" />
                                    </button>
                                    {openDropdown === "TICKET_PRIORITY" && (
                                        <div className={styles.customDropdownMenu} style={{ width: "100%" }}>
                                            {(["CRITICAL", "HIGH", "NORMAL", "LOW"] as const).map((p) => (
                                                <button key={p} type="button" onClick={() => { setTicketPriority(p); setOpenDropdown(null); }} className={styles.customDropdownItem}>
                                                    {p}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Technician User ID (optional)" : "ID Kỹ thuật viên (tùy chọn)"}
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={ticketAssigneeId}
                                        onChange={(e) => setTicketAssigneeId(e.target.value)}
                                        placeholder="e.g. 4"
                                        className={styles.searchInput}
                                        style={{ paddingLeft: "0.75rem" }}
                                    />
                                </div>
                            </div>

                            <div style={{ marginBottom: "1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                    {lang === "en" ? "Work Order Notes" : "Mô tả công việc bảo trì"}
                                </label>
                                <textarea
                                    rows={3}
                                    value={ticketNotes}
                                    onChange={(e) => setTicketNotes(e.target.value)}
                                    className={styles.searchInput}
                                    style={{ paddingLeft: "0.75rem", height: "auto" }}
                                />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsTicketModalOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={creatingTicket} className={styles.primaryGoldBtn}>
                                    <Wrench size={14} />
                                    <span>{creatingTicket ? (lang === "en" ? "Creating..." : "Đang tạo...") : (lang === "en" ? "Create Ticket" : "Tạo phiếu")}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {toastMessage && (
                <div style={{ position: "fixed", bottom: "1.5rem", right: "1.5rem", background: "#181D2C", border: "1px solid #D4AF37", padding: "0.85rem 1.15rem", borderRadius: "12px", color: "#F5E6AD", zIndex: 99999, fontWeight: 600, fontSize: "0.84rem", display: "flex", alignItems: "center", gap: "0.55rem" }}>
                    <CheckCircle2 size={16} color="#34D399" />
                    <span>{toastMessage}</span>
                </div>
            )}
        </div>
    );
}
