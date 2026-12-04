// noinspection SpellCheckingInspection
"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "./maintenance.module.css";
import {
    Search,
    Plus,
    RefreshCw,
    Wrench,
    CheckCircle2,
    AlertTriangle,
    Play,
    X,
    ArrowUpRight,
    Globe,
    History,
    UserPlus,
    FlaskConical,
    FileText,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import LuxurySelect from "@/components/ui/LuxurySelect";
import { getCurrentUser } from "@/lib/auth-api";
import { getMachines, getMachineSlots, MachineResponse, MachineSlotResponse } from "@/lib/machines-api";
import {
    assignTicket,
    closeTicket,
    createTicket,
    getTickets,
    MaintenanceCategory,
    recordTicketRepair,
    requestTicketTest,
    startTicket,
    TicketPriority,
    TicketResponse,
    TicketStatus,
} from "@/lib/maintenance-api";

type DrawerTab = "details" | "repair" | "timeline";
type QuickDatePreset = "ALL" | "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "LAST_30_DAYS";

const CATEGORIES: MaintenanceCategory[] = [
    "REPAIR",
    "INSPECTION",
    "REFILL",
    "LEAK",
    "DISPENSING",
    "OFFLINE",
    "OTHER",
];

const PRIORITIES: TicketPriority[] = ["CRITICAL", "HIGH", "NORMAL", "LOW"];

const STATUSES: TicketStatus[] = [
    "OPEN",
    "ASSIGNED",
    "IN_PROGRESS",
    "REPAIRED",
    "TESTING",
    "CLOSED",
];

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

function toLocalYmd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDaysToYmd(ymd: string, deltaDays: number): string {
    const [y, m, d] = ymd.split("-").map(Number);
    return toLocalYmd(new Date(y, (m || 1) - 1, (d || 1) + deltaDays));
}

function formatDateTime(value: string | null): string {
    if (!value) return "—";
    const dt = new Date(value);
    return Number.isNaN(dt.getTime()) ? value : dt.toLocaleString();
}

export default function MaintenancePage(): React.ReactElement {
    const router = useRouter();
    const todayYmd = useMemo(() => toLocalYmd(new Date()), []);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [currentUserId, setCurrentUserId] = useState<number | null>(null);
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [tickets, setTickets] = useState<TicketResponse[]>([]);
    const [machines, setMachines] = useState<MachineResponse[]>([]);
    const [slots, setSlots] = useState<MachineSlotResponse[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [slotsLoading, setSlotsLoading] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>("");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const [activeStatusTab, setActiveStatusTab] = useState<"ALL" | TicketStatus>("ALL");
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedPriority, setSelectedPriority] = useState<string>("ALL");
    const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
    const [datePreset, setDatePreset] = useState<QuickDatePreset>("ALL");
    const [startDate, setStartDate] = useState<string>("");
    const [endDate, setEndDate] = useState<string>("");

    const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
    const [drawerTab, setDrawerTab] = useState<DrawerTab>("details");
    const [repairText, setRepairText] = useState<string>("");
    const [assignIdInput, setAssignIdInput] = useState<string>("");
    const [selectedTestSlotId, setSelectedTestSlotId] = useState<string>("");

    // Create modal
    const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
    const [createMachineId, setCreateMachineId] = useState<string>("");
    const [createTitle, setCreateTitle] = useState<string>("");
    const [createCategory, setCreateCategory] = useState<MaintenanceCategory>("REPAIR");
    const [createPriority, setCreatePriority] = useState<TicketPriority>("HIGH");
    const [createAssigneeId, setCreateAssigneeId] = useState<string>("");
    const [createDueAt, setCreateDueAt] = useState<string>("");
    const [createDesc, setCreateDesc] = useState<string>("");
    const [createWarning, setCreateWarning] = useState<string>("");

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const isSupervisor = ["PSA", "BA", "OM"].includes(currentRole);
    const canAccess = ["PSA", "BA", "OM", "TE"].includes(currentRole);

    const machineMap = useMemo(
        () => new Map(machines.map((m) => [m.id, m])),
        [machines],
    );

    const selectedTicket = useMemo(
        () => tickets.find((t) => t.id === selectedTicketId) || null,
        [tickets, selectedTicketId],
    );

    const canActOnSelectedTicket =
        isSupervisor || (selectedTicket !== null && selectedTicket.assignedTo === currentUserId);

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

    const formatStatus = (st: TicketStatus) => {
        const map: Record<TicketStatus, { en: string; vi: string }> = {
            OPEN: { en: "Open", vi: "Mới mở" },
            ASSIGNED: { en: "Assigned", vi: "Đã giao" },
            IN_PROGRESS: { en: "In Progress", vi: "Đang xử lý" },
            REPAIRED: { en: "Repaired", vi: "Đã sửa" },
            TESTING: { en: "Testing", vi: "Đang kiểm tra" },
            CLOSED: { en: "Closed", vi: "Đã đóng" },
        };
        return map[st]?.[lang] || st;
    };

    const formatPriority = (p: TicketPriority) => {
        const map: Record<TicketPriority, { en: string; vi: string }> = {
            CRITICAL: { en: "Critical", vi: "Khẩn cấp" },
            HIGH: { en: "High", vi: "Cao" },
            NORMAL: { en: "Normal", vi: "Bình thường" },
            LOW: { en: "Low", vi: "Thấp" },
        };
        return map[p]?.[lang] || p;
    };

    const formatCategory = (cat: MaintenanceCategory) => {
        const map: Record<MaintenanceCategory, { en: string; vi: string }> = {
            REPAIR: { en: "Repair", vi: "Sửa chữa phần cứng" },
            INSPECTION: { en: "Inspection", vi: "Kiểm tra định kỳ" },
            REFILL: { en: "Refill", vi: "Nạp bình / Tồn kho" },
            LEAK: { en: "Leak", vi: "Rò rỉ dung dịch" },
            DISPENSING: { en: "Dispensing", vi: "Lỗi vòi phun / Xịt" },
            OFFLINE: { en: "Offline", vi: "Mất kết nối mạng" },
            OTHER: { en: "Other", vi: "Sự cố khác" },
        };
        return map[cat]?.[lang] || cat;
    };

    const handleApplyDatePreset = useCallback((preset: QuickDatePreset) => {
        const now = new Date();
        const todayStr = toLocalYmd(now);
        setDatePreset(preset);
        if (preset === "ALL") {
            setStartDate("");
            setEndDate("");
        } else if (preset === "TODAY") {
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
        } else {
            setStartDate(addDaysToYmd(todayStr, -29));
            setEndDate(todayStr);
        }
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        setErrorMsg("");
        try {
            const [ticketsRes, machinesRes] = await Promise.all([
                getTickets(),
                getMachines().catch(() => [] as MachineResponse[]),
            ]);
            setTickets(ticketsRes);
            setMachines(machinesRes);
            if (machinesRes.length > 0) {
                setCreateMachineId((prev) => prev || String(machinesRes[0].id));
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Không thể tải danh sách phiếu bảo trì.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        try {
            const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (savedLang === "vi" || savedLang === "en") setLang(savedLang);
        } catch {
            // Safe fallback
        }

        const initSession = async () => {
            try {
                const me = await getCurrentUser();
                const resolvedRole = normalizeRole(me.roles?.[0]);
                setCurrentRole(resolvedRole);
                setCurrentUserId(me.id);
                if (resolvedRole === "BA" && me.brandId) {
                    setLockedBrandScope(`Brand #${me.brandId}`);
                }
            } catch {
                try {
                    const rawUser = sessionStorage.getItem("scentstation-user") || localStorage.getItem("scentstation-user");
                    if (rawUser) {
                        const parsed = JSON.parse(rawUser);
                        setCurrentRole(normalizeRole(parsed.roleCode || parsed.role || parsed.roles?.[0]));
                        if (typeof parsed.id === "number") setCurrentUserId(parsed.id);
                    }
                } catch {
                    // Safe fallback
                }
            }
        };

        void initSession();
        void loadData();
    }, [loadData]);

    const selectedTicketMachineId = selectedTicket?.machineId;
    useEffect(() => {
        if (selectedTicketMachineId === undefined) {
            setSlots([]);
            setSelectedTestSlotId("");
            return;
        }
        let cancelled = false;
        setSlotsLoading(true);
        getMachineSlots(selectedTicketMachineId)
            .then((result) => {
                if (!cancelled) {
                    setSlots(result);
                    setSelectedTestSlotId(result[0] ? String(result[0].id) : "");
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setSlots([]);
                    setSelectedTestSlotId("");
                }
            })
            .finally(() => {
                if (!cancelled) setSlotsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [selectedTicketMachineId, selectedTicketId]);

    const runTicketAction = async (
        action: () => Promise<TicketResponse>,
        successMessage: string,
    ) => {
        setSaving(true);
        setErrorMsg("");
        try {
            const updated = await action();
            setTickets((current) => {
                const exists = current.some((t) => t.id === updated.id);
                return exists
                    ? current.map((t) => (t.id === updated.id ? updated : t))
                    : [updated, ...current];
            });
            showToast(successMessage);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Thao tác bảo trì thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleCreateTicketSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setCreateWarning("");
        const mId = Number(createMachineId);
        if (!Number.isSafeInteger(mId) || mId <= 0) {
            setCreateWarning(lang === "en" ? "Please select a machine." : "Vui lòng chọn máy Kiosk.");
            return;
        }
        if (!createTitle.trim()) {
            setCreateWarning(lang === "en" ? "Please enter a ticket title." : "Vui lòng nhập tiêu đề phiếu.");
            return;
        }
        setSaving(true);
        setErrorMsg("");
        try {
            const parsedAssignee = createAssigneeId.trim() ? Number(createAssigneeId.trim()) : null;
            const created = await createTicket({
                machineId: mId,
                title: createTitle.trim(),
                description: createDesc.trim(),
                category: createCategory,
                priority: createPriority,
                dueAt: createDueAt ? new Date(createDueAt).toISOString() : null,
                assigneeId: parsedAssignee && Number.isSafeInteger(parsedAssignee) && parsedAssignee > 0 ? parsedAssignee : null,
            });
            setTickets((current) => [created, ...current]);
            setSelectedTicketId(created.id);
            setRepairText(created.repairResult || "");
            setAssignIdInput(created.assignedTo ? String(created.assignedTo) : "");
            setIsCreateModalOpen(false);
            setCreateTitle("");
            setCreateDesc("");
            setCreateAssigneeId("");
            setCreateDueAt("");
            showToast(lang === "en" ? `Created ticket #${created.id}.` : `Đã tạo phiếu bảo trì #${created.id}.`);
        } catch (err) {
            setCreateWarning(err instanceof Error ? err.message : "Không thể tạo phiếu bảo trì.");
        } finally {
            setSaving(false);
        }
    };

    const handleAssignSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!selectedTicket) return;
        const parsed = Number(assignIdInput.trim());
        if (!Number.isSafeInteger(parsed) || parsed <= 0) {
            setErrorMsg(lang === "en" ? "Enter a valid positive technician user ID." : "Nhập ID kỹ thuật viên hợp lệ.");
            return;
        }
        void runTicketAction(
            () => assignTicket(selectedTicket.id, parsed),
            lang === "en" ? `Ticket #${selectedTicket.id} assigned.` : `Đã phân công phiếu #${selectedTicket.id}.`,
        );
    };

    const handleStartMaintenance = (ticket: TicketResponse) => {
        void runTicketAction(
            () => startTicket(ticket.id),
            lang === "en" ? `Started service on ticket #${ticket.id}.` : `Đã bắt đầu xử lý phiếu #${ticket.id}.`,
        );
    };

    const handleSaveRepair = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!selectedTicket || !repairText.trim()) return;
        void runTicketAction(
            () => recordTicketRepair(selectedTicket.id, repairText.trim()),
            lang === "en" ? `Repair result saved for #${selectedTicket.id}.` : `Đã lưu kết quả sửa chữa cho phiếu #${selectedTicket.id}.`,
        );
    };

    const handleRequestDiagnosticTest = () => {
        if (!selectedTicket) return;
        const slotId = Number(selectedTestSlotId);
        if (!Number.isSafeInteger(slotId) || slotId <= 0) {
            setErrorMsg(lang === "en" ? "Select a valid machine slot." : "Vui lòng chọn khoang để kiểm tra xịt.");
            return;
        }
        const ok = window.confirm(
            lang === "en"
                ? "This sends a real diagnostic dispense command to the kiosk. Continue only if it is safe."
                : "Lệnh này sẽ gửi yêu cầu xịt chẩn đoán thực tế xuống máy Kiosk. Xác nhận máy đang an toàn và tiếp tục?",
        );
        if (!ok) return;
        void runTicketAction(
            () => requestTicketTest(selectedTicket.id, slotId),
            lang === "en"
                ? `Diagnostic test requested for #${selectedTicket.id}. Refresh after device reports.`
                : `Đã gửi lệnh kiểm tra sau sửa cho phiếu #${selectedTicket.id}. Nhấn Làm mới để xem kết quả.`,
        );
    };

    const handleCloseTicket = () => {
        if (!selectedTicket) return;
        void runTicketAction(
            () => closeTicket(selectedTicket.id),
            lang === "en" ? `Ticket #${selectedTicket.id} closed.` : `Đã đóng phiếu #${selectedTicket.id} và hoàn tất bảo trì.`,
        );
    };

    const dateFilteredTickets = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return tickets.filter((t) => {
            const machine = machineMap.get(t.machineId);
            const createdYmd = t.createdAt ? toLocalYmd(new Date(t.createdAt)) : todayYmd;
            const matchDate =
                (!startDate || createdYmd >= startDate) &&
                (!endDate || createdYmd <= endDate);
            const matchPriority = selectedPriority === "ALL" || t.priority === selectedPriority;
            const matchCategory = selectedCategory === "ALL" || t.category === selectedCategory;
            const matchSearch =
                !q ||
                String(t.id).includes(q) ||
                t.title.toLowerCase().includes(q) ||
                (t.description || "").toLowerCase().includes(q) ||
                t.category.toLowerCase().includes(q) ||
                (machine?.deviceIdentity || "").toLowerCase().includes(q) ||
                (machine?.locationName || "").toLowerCase().includes(q);
            return matchDate && matchPriority && matchCategory && matchSearch;
        });
    }, [tickets, machineMap, startDate, endDate, todayYmd, selectedPriority, selectedCategory, searchQuery]);

    const filteredTickets = useMemo(
        () => dateFilteredTickets.filter((t) => activeStatusTab === "ALL" || t.status === activeStatusTab),
        [dateFilteredTickets, activeStatusTab],
    );

    const summaryMetrics = useMemo(() => {
        return {
            total: dateFilteredTickets.length,
            open: dateFilteredTickets.filter((t) => t.status === "OPEN").length,
            assigned: dateFilteredTickets.filter((t) => t.status === "ASSIGNED").length,
            inProgress: dateFilteredTickets.filter((t) => t.status === "IN_PROGRESS").length,
            repairedOrTesting: dateFilteredTickets.filter((t) => t.status === "REPAIRED" || t.status === "TESTING").length,
            closed: dateFilteredTickets.filter((t) => t.status === "CLOSED").length,
        };
    }, [dateFilteredTickets]);

    const renderStatusBadge = (st: TicketStatus) => {
        const color =
            st === "CLOSED"
                ? "#34D399"
                : st === "IN_PROGRESS" || st === "TESTING"
                    ? "#38BDF8"
                    : st === "REPAIRED"
                        ? "#A78BFA"
                        : st === "ASSIGNED"
                            ? "#F5E6AD"
                            : "#FACC15";
        return (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "0.22rem 0.6rem", borderRadius: "99px", fontSize: "0.72rem", fontWeight: 700, color, border: `1px solid ${color}66`, background: `${color}22`, whiteSpace: "nowrap" }}>
                {st === "CLOSED" && <CheckCircle2 size={11} />}
                {formatStatus(st)}
            </span>
        );
    };

    const renderPriorityBadge = (p: TicketPriority) => {
        const color = p === "CRITICAL" ? "#F87171" : p === "HIGH" ? "#FB923C" : p === "NORMAL" ? "#F5E6AD" : "#94A3B8";
        return (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "0.2rem 0.55rem", borderRadius: "99px", fontSize: "0.72rem", fontWeight: 700, color, border: `1px solid ${color}55`, background: `${color}1A`, whiteSpace: "nowrap" }}>
                {p === "CRITICAL" && <AlertTriangle size={11} />}
                {formatPriority(p)}
            </span>
        );
    };

    const buildTicketTimeline = (t: TicketResponse) => {
        const items: { id: string; label: string; time: string; detail: string }[] = [
            {
                id: "created",
                label: lang === "en" ? "Ticket Created" : "Khởi tạo phiếu",
                time: formatDateTime(t.createdAt),
                detail: t.createdBy ? `User #${t.createdBy}` : "System",
            },
        ];
        if (t.startedAt) {
            items.unshift({
                id: "started",
                label: lang === "en" ? "Service Started" : "Bắt đầu bảo trì",
                time: formatDateTime(t.startedAt),
                detail: t.assignedTo ? `Technician #${t.assignedTo}` : "Field Service",
            });
        }
        if (t.repairedAt) {
            items.unshift({
                id: "repaired",
                label: lang === "en" ? "Repair Recorded" : "Ghi nhận kết quả sửa",
                time: formatDateTime(t.repairedAt),
                detail: t.repairResult || "—",
            });
        }
        if (t.testCommandId) {
            items.unshift({
                id: "test",
                label: lang === "en" ? "Diagnostic Test" : "Xịt chẩn đoán",
                time: t.testStatus || "ISSUED",
                detail: `Command #${t.testCommandId} · ${t.testPassed ? (lang === "en" ? "PASSED" : "ĐẠT") : (t.testStatus || "PENDING")}`,
            });
        }
        if (t.closedAt) {
            items.unshift({
                id: "closed",
                label: lang === "en" ? "Ticket Closed" : "Hoàn tất & Đóng phiếu",
                time: formatDateTime(t.closedAt),
                detail: t.closedBy ? `Closed by User #${t.closedBy}` : "Completed",
            });
        }
        return items;
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Maintenance" : "Bảo trì & Sự cố kỹ thuật"}</h1>
                        <div className={styles.scopeBadge}>
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                        </div>
                    </div>

                    <div className={styles.headerActions}>
                        <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>

                        <button type="button" onClick={() => void loadData()} disabled={loading || saving} className={styles.secondaryGoldBtn}>
                            <RefreshCw size={14} color="#D4AF37" />
                            <span>{loading ? (lang === "en" ? "Loading..." : "Đang tải...") : (lang === "en" ? "Refresh" : "Làm mới")}</span>
                        </button>

                        {canAccess && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCreateWarning("");
                                    setIsCreateModalOpen(true);
                                }}
                                disabled={saving || machines.length === 0}
                                className={styles.primaryGoldBtn}
                            >
                                <Plus size={15} />
                                <span>{lang === "en" ? "Create Ticket" : "Tạo phiếu bảo trì"}</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* 6 KPI */}
                <div className={styles.kpiGrid6}>
                    {[
                        { key: "ALL", label: lang === "en" ? "Total" : "Tổng phiếu", val: summaryMetrics.total, color: "#FFFFFF" },
                        { key: "OPEN", label: formatStatus("OPEN"), val: summaryMetrics.open, color: "#FACC15" },
                        { key: "ASSIGNED", label: formatStatus("ASSIGNED"), val: summaryMetrics.assigned, color: "#F5E6AD" },
                        { key: "IN_PROGRESS", label: formatStatus("IN_PROGRESS"), val: summaryMetrics.inProgress, color: "#38BDF8" },
                        { key: "TESTING", label: lang === "en" ? "Repaired / Testing" : "Đã sửa / Kiểm tra", val: summaryMetrics.repairedOrTesting, color: "#A78BFA" },
                        { key: "CLOSED", label: formatStatus("CLOSED"), val: summaryMetrics.closed, color: "#34D399" },
                    ].map((c) => (
                        <div
                            key={c.key}
                            onClick={() => setActiveStatusTab(c.key as "ALL" | TicketStatus)}
                            className={`${styles.kpiCard} ${activeStatusTab === c.key ? styles.kpiCardActive : ""}`}
                        >
                            <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{c.label}</div>
                            <div style={{ fontSize: "1.4rem", fontWeight: 800, color: c.color, marginTop: "0.2rem" }}>{c.val}</div>
                        </div>
                    ))}
                </div>
            </div>

            {errorMsg && (
                <div role="alert" style={{ padding: "0.85rem 1rem", marginBottom: "1rem", borderRadius: "10px", background: "rgba(248, 113, 113, 0.14)", border: "1px solid rgba(248, 113, 113, 0.4)", color: "#F87171", fontSize: "0.84rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>{errorMsg}</span>
                    <button type="button" onClick={() => setErrorMsg("")} style={{ background: "none", border: "none", color: "#F87171", cursor: "pointer" }}><X size={14} /></button>
                </div>
            )}

            {!canAccess && (
                <div role="alert" style={{ padding: "1rem", marginBottom: "1rem", borderRadius: "10px", background: "rgba(251, 191, 36, 0.12)", border: "1px solid rgba(251, 191, 36, 0.35)", color: "#FBBF24", fontSize: "0.86rem" }}>
                    {lang === "en"
                        ? "This page requires a maintenance role (PSA, BA, OM, or TE)."
                        : "Trang này yêu cầu vai trò bảo trì hoặc vận hành (PSA, BA, OM, TE)."}
                </div>
            )}

            {/* PHÂN LOẠI SỰ CỐ */}
            <div className={styles.analyticsCard} style={{ marginBottom: "1rem" }}>
                <div style={{ fontWeight: 700, marginBottom: "0.65rem" }}>{lang === "en" ? "By Issue Category" : "Theo nhóm sự cố"}</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.45rem" }}>
                    {CATEGORIES.map((cat) => (
                        <div
                            key={cat}
                            onClick={() => setSelectedCategory(selectedCategory === cat ? "ALL" : cat)}
                            style={{ padding: "0.5rem 0.7rem", borderRadius: "8px", background: selectedCategory === cat ? "rgba(212,175,55,0.18)" : "#0B0D14", border: selectedCategory === cat ? "1px solid #D4AF37" : "1px solid rgba(255,255,255,0.1)", display: "flex", justifyContent: "space-between", fontSize: "0.8rem", cursor: "pointer" }}
                        >
                            <span>{formatCategory(cat)}</span>
                            <strong style={{ color: "#F5E6AD" }}>{dateFilteredTickets.filter((t) => t.category === cat).length}</strong>
                        </div>
                    ))}
                </div>
            </div>

            {/* TAB TRẠNG THÁI */}
            <div className={styles.tabsBar}>
                {(["ALL", ...STATUSES] as const).map((st) => (
                    <button key={st} type="button" onClick={() => setActiveStatusTab(st)} className={`${styles.tabBtn} ${activeStatusTab === st ? styles.tabBtnActive : ""}`}>
                        {st === "ALL" ? (lang === "en" ? `All (${summaryMetrics.total})` : `Tất cả (${summaryMetrics.total})`) : formatStatus(st)}
                    </button>
                ))}
            </div>

            {/* BỘ LỌC */}
            <div className={styles.filterBar}>
                <div className={styles.searchWrapper}>
                    <Search className={styles.searchIcon} />
                    <input
                        type="text"
                        placeholder={lang === "en" ? "Search ticket ID, title, station, category..." : "Tìm mã phiếu, tiêu đề, trạm, danh mục..."}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={styles.searchInput}
                    />
                    {searchQuery && <button type="button" onClick={() => setSearchQuery("")} style={{ position: "absolute", right: "0.6rem", background: "none", border: "none", color: "#94A3B8", cursor: "pointer" }}><X size={14} /></button>}
                </div>

                <div style={{ display: "inline-flex", gap: "0.2rem", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "9px", padding: "0.2rem" }}>
                    {(
                        [
                            { id: "ALL", label: lang === "en" ? "All" : "Tất cả" },
                            { id: "TODAY", label: lang === "en" ? "Today" : "Hôm nay" },
                            { id: "THIS_WEEK", label: lang === "en" ? "Week" : "Tuần này" },
                            { id: "THIS_MONTH", label: lang === "en" ? "Month" : "Tháng này" },
                            { id: "LAST_30_DAYS", label: lang === "en" ? "30d" : "30 ngày" },
                        ] as const
                    ).map((p) => (
                        <button key={p.id} type="button" onClick={() => handleApplyDatePreset(p.id)} style={{ padding: "0.34rem 0.6rem", borderRadius: "7px", border: "none", fontSize: "0.76rem", fontWeight: 600, cursor: "pointer", background: datePreset === p.id ? "#D4AF37" : "transparent", color: datePreset === p.id ? "#090A0F" : "#CBD5E1" }}>
                            {p.label}
                        </button>
                    ))}
                </div>

                <LuxurySelect
                    value={selectedPriority}
                    onChange={setSelectedPriority}
                    minWidth="155px"
                    options={[
                        { value: "ALL", label: lang === "en" ? "All Priority" : "Mọi ưu tiên" },
                        ...PRIORITIES.map((p) => ({ value: p, label: formatPriority(p) })),
                    ]}
                />

                {(searchQuery || selectedPriority !== "ALL" || selectedCategory !== "ALL" || activeStatusTab !== "ALL" || datePreset !== "ALL") && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery("");
                            setSelectedPriority("ALL");
                            setSelectedCategory("ALL");
                            setActiveStatusTab("ALL");
                            handleApplyDatePreset("ALL");
                        }}
                        className={styles.secondaryGoldBtn}
                    >
                        <RefreshCw size={13} />
                        <span>{lang === "en" ? "Reset" : "Xóa lọc"}</span>
                    </button>
                )}
            </div>

            {/* BẢNG PHIẾU BẢO TRÌ */}
            <div className={styles.tableCard}>
                <div className={styles.tableScrollContainer}>
                    <table className={styles.table}>
                        <thead className={styles.tableHead}>
                            <tr>
                                <th>{lang === "en" ? "Ticket ID" : "Mã phiếu"}</th>
                                <th>{lang === "en" ? "Title & Station" : "Tiêu đề & Trạm Kiosk"}</th>
                                <th>{lang === "en" ? "Category" : "Nhóm sự cố"}</th>
                                <th>{lang === "en" ? "Priority" : "Ưu tiên"}</th>
                                <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                <th>{lang === "en" ? "Assignee" : "Người phụ trách"}</th>
                                <th>{lang === "en" ? "Due Date" : "Hạn xử lý"}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td className={styles.tableCell} colSpan={7} style={{ textAlign: "center", padding: "2.5rem", color: "#94A3B8" }}>
                                        {lang === "en" ? "Loading maintenance tickets..." : "Đang tải danh sách phiếu bảo trì..."}
                                    </td>
                                </tr>
                            ) : filteredTickets.length > 0 ? (
                                filteredTickets.map((ticket) => {
                                    const machine = machineMap.get(ticket.machineId);
                                    return (
                                        <tr
                                            key={ticket.id}
                                            className={styles.tableRow}
                                            onClick={() => {
                                                setSelectedTicketId(ticket.id);
                                                setDrawerTab("details");
                                                setRepairText(ticket.repairResult || "");
                                                setAssignIdInput(ticket.assignedTo ? String(ticket.assignedTo) : "");
                                            }}
                                        >
                                            <td className={styles.tableCell} style={{ whiteSpace: "nowrap" }}>
                                                <strong style={{ color: "#F5E6AD" }}>#{ticket.id}</strong>
                                                <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{formatDateTime(ticket.createdAt)}</div>
                                            </td>
                                            <td className={styles.tableCell}>
                                                <div style={{ fontWeight: 700 }}>{ticket.title}</div>
                                                <div style={{ fontSize: "0.76rem", color: "#94A3B8" }}>
                                                    {machine?.deviceIdentity || `Machine #${ticket.machineId}`}
                                                    {machine?.locationName ? ` • ${machine.locationName}` : ""}
                                                </div>
                                            </td>
                                            <td className={styles.tableCell}>{formatCategory(ticket.category)}</td>
                                            <td className={styles.tableCell}>{renderPriorityBadge(ticket.priority)}</td>
                                            <td className={styles.tableCell}>
                                                {renderStatusBadge(ticket.status)}
                                                {ticket.testPassed && (
                                                    <div style={{ fontSize: "0.72rem", color: "#34D399", marginTop: "3px" }}>
                                                        ✓ {lang === "en" ? "Test Passed" : "Đạt xịt thử"}
                                                    </div>
                                                )}
                                            </td>
                                            <td className={styles.tableCell}>
                                                {ticket.assignedTo ? `User #${ticket.assignedTo}` : (lang === "en" ? "Unassigned" : "Chưa giao")}
                                            </td>
                                            <td className={styles.tableCell} style={{ whiteSpace: "nowrap", color: "#CBD5E1" }}>
                                                {formatDateTime(ticket.dueAt)}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td className={styles.tableCell} colSpan={7} style={{ textAlign: "center", padding: "2.5rem", color: "#94A3B8" }}>
                                        {lang === "en" ? "No maintenance tickets match the current filters." : "Không có phiếu bảo trì nào phù hợp."}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* DRAWER CHI TIẾT PHIẾU BẢO TRÌ */}
            {selectedTicket && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedTicketId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeader}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
                                <div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.3rem", flexWrap: "wrap" }}>
                                        <strong style={{ color: "#D4AF37", fontSize: "0.84rem" }}>#{selectedTicket.id}</strong>
                                        {renderPriorityBadge(selectedTicket.priority)}
                                        {renderStatusBadge(selectedTicket.status)}
                                    </div>
                                    <h2 style={{ margin: 0, fontSize: "1.18rem", fontWeight: 700 }}>{selectedTicket.title}</h2>
                                    <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: "3px" }}>
                                        {machineMap.get(selectedTicket.machineId)?.deviceIdentity || `Machine #${selectedTicket.machineId}`}
                                        {" • "}
                                        {formatCategory(selectedTicket.category)}
                                    </div>
                                </div>

                                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                                    <button type="button" onClick={() => router.push(`/machines/${selectedTicket.machineId}`)} className={styles.secondaryGoldBtn} style={{ padding: "0.4rem 0.65rem", fontSize: "0.76rem" }}>
                                        <span>{lang === "en" ? "Machine" : "Mở máy"}</span>
                                        <ArrowUpRight size={13} />
                                    </button>
                                    <button type="button" onClick={() => setSelectedTicketId(null)} className={styles.secondaryGoldBtn} style={{ padding: "0.45rem 0.6rem" }}>
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* DRAWER TABS */}
                        <div style={{ display: "flex", gap: "0.45rem", padding: "0.75rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                            {[
                                { id: "details", label: lang === "en" ? "Overview" : "Thông tin", icon: FileText },
                                { id: "repair", label: lang === "en" ? "Repair & Diagnostic" : "Sửa chữa & Xịt thử", icon: Wrench },
                                { id: "timeline", label: lang === "en" ? "Timeline" : "Lịch sử", icon: History },
                            ].map((tab) => {
                                const Icon = tab.icon;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setDrawerTab(tab.id as DrawerTab)}
                                        className={`${styles.tabBtn} ${drawerTab === tab.id ? styles.tabBtnActive : ""}`}
                                        style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                                    >
                                        <Icon size={13} />
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className={styles.drawerBody}>
                            {drawerTab === "details" && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    <div className={styles.glassCard}>
                                        <div style={{ fontSize: "0.76rem", color: "#D4AF37", fontWeight: 700, marginBottom: "0.35rem" }}>
                                            {lang === "en" ? "Issue Description" : "Mô tả sự cố"}
                                        </div>
                                        <p style={{ margin: 0, color: "#E2E8F0", fontSize: "0.88rem", lineHeight: 1.5 }}>
                                            {selectedTicket.description || (lang === "en" ? "No description provided." : "Không có mô tả chi tiết.")}
                                        </p>
                                    </div>

                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Created At" : "Thời điểm tạo"}</div>
                                            <div style={{ fontWeight: 600, marginTop: "0.2rem" }}>{formatDateTime(selectedTicket.createdAt)}</div>
                                        </div>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Due At" : "Hạn hoàn tất"}</div>
                                            <div style={{ fontWeight: 600, marginTop: "0.2rem" }}>{formatDateTime(selectedTicket.dueAt)}</div>
                                        </div>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Started At" : "Bắt đầu xử lý"}</div>
                                            <div style={{ fontWeight: 600, marginTop: "0.2rem" }}>{formatDateTime(selectedTicket.startedAt)}</div>
                                        </div>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Closed At" : "Hoàn tất lúc"}</div>
                                            <div style={{ fontWeight: 600, marginTop: "0.2rem" }}>{formatDateTime(selectedTicket.closedAt)}</div>
                                        </div>
                                    </div>

                                    {isSupervisor && selectedTicket.status !== "CLOSED" && (
                                        <form className={styles.glassCard} onSubmit={handleAssignSubmit}>
                                            <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#F5E6AD", marginBottom: "0.55rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                                <UserPlus size={14} color="#D4AF37" />
                                                <span>{lang === "en" ? "Assign Technician" : "Phân công kỹ thuật viên"}</span>
                                            </div>
                                            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={assignIdInput}
                                                    onChange={(e) => setAssignIdInput(e.target.value)}
                                                    placeholder={lang === "en" ? "Technician User ID" : "Nhập ID kỹ thuật viên"}
                                                    className={styles.searchInput}
                                                    style={{ paddingLeft: "0.75rem", flex: 1 }}
                                                    required
                                                />
                                                <button type="submit" disabled={saving} className={styles.secondaryGoldBtn}>
                                                    {lang === "en" ? "Assign" : "Giao việc"}
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                </div>
                            )}

                            {drawerTab === "repair" && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    {selectedTicket.status !== "CLOSED" && (
                                        <div className={styles.glassCard}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.65rem", flexWrap: "wrap", gap: "0.5rem" }}>
                                                <strong style={{ color: "#F5E6AD", fontSize: "0.88rem" }}>
                                                    {lang === "en" ? "1. Start & Record Repair" : "1. Bắt đầu & Ghi nhận sửa chữa"}
                                                </strong>
                                                {!["IN_PROGRESS", "REPAIRED", "TESTING"].includes(selectedTicket.status) && (
                                                    <button
                                                        type="button"
                                                        className={styles.secondaryGoldBtn}
                                                        disabled={saving || !canActOnSelectedTicket}
                                                        onClick={() => handleStartMaintenance(selectedTicket)}
                                                    >
                                                        <Play size={14} color="#D4AF37" />
                                                        <span>{lang === "en" ? "Start Service" : "Bắt đầu bảo trì"}</span>
                                                    </button>
                                                )}
                                            </div>

                                            <form onSubmit={handleSaveRepair}>
                                                <textarea
                                                    value={repairText}
                                                    onChange={(e) => setRepairText(e.target.value)}
                                                    maxLength={1000}
                                                    required
                                                    rows={4}
                                                    className={styles.searchInput}
                                                    style={{ paddingLeft: "0.75rem", height: "auto", marginBottom: "0.65rem" }}
                                                    placeholder={lang === "en" ? "Describe the repair performed..." : "Nhập biện pháp sửa chữa & linh kiện đã thay thế..."}
                                                />
                                                <button
                                                    type="submit"
                                                    className={styles.primaryGoldBtn}
                                                    disabled={
                                                        saving ||
                                                        !selectedTicket.startedAt ||
                                                        selectedTicket.testStatus === "ISSUED" ||
                                                        selectedTicket.testStatus === "ACKNOWLEDGED" ||
                                                        !canActOnSelectedTicket
                                                    }
                                                >
                                                    <CheckCircle2 size={14} />
                                                    <span>{lang === "en" ? "Save Repair Result" : "Lưu kết quả sửa chữa"}</span>
                                                </button>
                                            </form>
                                        </div>
                                    )}

                                    {selectedTicket.repairedAt && selectedTicket.status !== "CLOSED" && (
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#F5E6AD", marginBottom: "0.4rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                                <FlaskConical size={15} color="#D4AF37" />
                                                <span>{lang === "en" ? "2. Post-Repair Diagnostic Test" : "2. Kiểm tra xịt chẩn đoán sau sửa"}</span>
                                            </div>
                                            <p style={{ fontSize: "0.8rem", color: "#94A3B8", marginTop: 0 }}>
                                                {lang === "en"
                                                    ? "Sends a real diagnostic dispense command on the selected slot to verify hardware recovery."
                                                    : "Gửi lệnh xịt chẩn đoán thực tế trên khoang đã chọn để xác minh máy hoạt động ổn định."}
                                            </p>

                                            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.65rem" }}>
                                                <select
                                                    className={styles.selectInput}
                                                    value={selectedTestSlotId}
                                                    onChange={(e) => setSelectedTestSlotId(e.target.value)}
                                                    disabled={slotsLoading}
                                                    style={{ flex: "1 1 220px" }}
                                                >
                                                    <option value="">{slotsLoading ? (lang === "en" ? "Loading slots..." : "Đang tải khoang...") : (lang === "en" ? "Select slot" : "Chọn khoang kiểm tra")}</option>
                                                    {slots.map((slot) => (
                                                        <option key={slot.id} value={slot.id}>
                                                            Slot {slot.slotNumber} · #{slot.id} · {slot.productName || "Empty"}
                                                        </option>
                                                    ))}
                                                </select>

                                                <button
                                                    type="button"
                                                    className={styles.secondaryGoldBtn}
                                                    disabled={
                                                        saving ||
                                                        !selectedTicket.repairResult ||
                                                        selectedTicket.testStatus === "ISSUED" ||
                                                        selectedTicket.testStatus === "ACKNOWLEDGED"
                                                    }
                                                    onClick={handleRequestDiagnosticTest}
                                                >
                                                    <Wrench size={14} color="#D4AF37" />
                                                    <span>{lang === "en" ? "Run Diagnostic" : "Gửi lệnh xịt thử"}</span>
                                                </button>

                                                <button type="button" className={styles.secondaryGoldBtn} disabled={saving} onClick={() => void loadData()}>
                                                    <RefreshCw size={13} />
                                                    <span>{lang === "en" ? "Refresh Result" : "Cập nhật kết quả"}</span>
                                                </button>
                                            </div>

                                            {selectedTicket.testPassed && (
                                                <div style={{ color: "#34D399", fontSize: "0.82rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.35rem" }}>
                                                    <CheckCircle2 size={14} />
                                                    <span>{lang === "en" ? "Diagnostic test PASSED." : "Kiểm tra xịt chẩn đoán ĐẠT."}</span>
                                                </div>
                                            )}
                                            {selectedTicket.testStatus && !selectedTicket.testPassed && (
                                                <div style={{ color: "#FBBF24", fontSize: "0.82rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.35rem" }}>
                                                    <AlertTriangle size={14} />
                                                    <span>{lang === "en" ? "Test status:" : "Trạng thái kiểm tra:"} {selectedTicket.testStatus}</span>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {canActOnSelectedTicket && selectedTicket.status !== "CLOSED" && (
                                        <div className={styles.glassCard} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                                            <div style={{ fontSize: "0.8rem", color: "#CBD5E1", flex: "1 1 240px" }}>
                                                {lang === "en"
                                                    ? "A passed post-repair diagnostic test is required by the backend before closing this ticket."
                                                    : "Hệ thống yêu cầu hoàn tất sửa chữa và đạt kiểm tra xịt chẩn đoán trước khi đóng phiếu."}
                                            </div>
                                            <button
                                                type="button"
                                                className={styles.primaryGoldBtn}
                                                disabled={saving || !selectedTicket.testPassed}
                                                onClick={handleCloseTicket}
                                            >
                                                <CheckCircle2 size={14} />
                                                <span>{lang === "en" ? "Close Ticket" : "Hoàn tất & Đóng phiếu"}</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {drawerTab === "timeline" && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                                    {buildTicketTimeline(selectedTicket).map((item) => (
                                        <div key={item.id} className={styles.glassCard} style={{ borderLeft: "3px solid #D4AF37" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                                                <strong>{item.label}</strong>
                                                <span style={{ color: "#F5E6AD", fontSize: "0.78rem" }}>{item.time}</span>
                                            </div>
                                            <p style={{ margin: "0.3rem 0 0 0", fontSize: "0.82rem", color: "#CBD5E1" }}>{item.detail}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL TẠO PHIẾU BẢO TRÌ */}
            {isCreateModalOpen && (
                <div className={styles.modalOverlay} onClick={() => setIsCreateModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
                                {lang === "en" ? "Create Maintenance Ticket" : "Tạo phiếu bảo trì mới"}
                            </h3>
                            <button type="button" onClick={() => setIsCreateModalOpen(false)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}>
                                <X size={15} />
                            </button>
                        </div>

                        {createWarning && (
                            <div style={{ marginBottom: "0.85rem", padding: "0.7rem 0.9rem", borderRadius: "9px", background: "rgba(248, 113, 113, 0.14)", border: "1px solid rgba(248, 113, 113, 0.4)", color: "#F87171", fontSize: "0.82rem" }}>
                                {createWarning}
                            </div>
                        )}

                        <form onSubmit={(e) => void handleCreateTicketSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                            <div>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                    {lang === "en" ? "Machine *" : "Trạm Kiosk *"}
                                </label>
                                <select
                                    className={styles.selectInput}
                                    value={createMachineId}
                                    onChange={(e) => setCreateMachineId(e.target.value)}
                                    required
                                    style={{ width: "100%" }}
                                >
                                    <option value="" disabled>{lang === "en" ? "Select machine" : "Chọn máy Kiosk"}</option>
                                    {machines.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.deviceIdentity} · {m.locationName || m.brandName}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                    {lang === "en" ? "Title *" : "Tiêu đề sự cố *"}
                                </label>
                                <input
                                    type="text"
                                    maxLength={160}
                                    required
                                    value={createTitle}
                                    onChange={(e) => setCreateTitle(e.target.value)}
                                    placeholder={lang === "en" ? "e.g. Slot 01 nozzle pressure low" : "VD: Nghẹt vòi phun khoang 01"}
                                    className={styles.searchInput}
                                    style={{ paddingLeft: "0.75rem" }}
                                />
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Category" : "Nhóm sự cố"}
                                    </label>
                                    <select
                                        className={styles.selectInput}
                                        value={createCategory}
                                        onChange={(e) => setCreateCategory(e.target.value as MaintenanceCategory)}
                                        style={{ width: "100%" }}
                                    >
                                        {CATEGORIES.map((cat) => (
                                            <option key={cat} value={cat}>{formatCategory(cat)}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Priority" : "Mức ưu tiên"}
                                    </label>
                                    <select
                                        className={styles.selectInput}
                                        value={createPriority}
                                        onChange={(e) => setCreatePriority(e.target.value as TicketPriority)}
                                        style={{ width: "100%" }}
                                    >
                                        {PRIORITIES.map((p) => (
                                            <option key={p} value={p}>{formatPriority(p)}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: isSupervisor ? "1fr 1fr" : "1fr", gap: "0.75rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Due Date (optional)" : "Hạn xử lý (tùy chọn)"}
                                    </label>
                                    <input
                                        type="datetime-local"
                                        value={createDueAt}
                                        onChange={(e) => setCreateDueAt(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ paddingLeft: "0.75rem" }}
                                    />
                                </div>
                                {isSupervisor && (
                                    <div>
                                        <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                            {lang === "en" ? "Technician User ID (optional)" : "ID Kỹ thuật viên (tùy chọn)"}
                                        </label>
                                        <input
                                            type="number"
                                            min="1"
                                            value={createAssigneeId}
                                            onChange={(e) => setCreateAssigneeId(e.target.value)}
                                            placeholder="e.g. 4"
                                            className={styles.searchInput}
                                            style={{ paddingLeft: "0.75rem" }}
                                        />
                                    </div>
                                )}
                            </div>

                            <div>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                    {lang === "en" ? "Description" : "Mô tả chi tiết"}
                                </label>
                                <textarea
                                    rows={3}
                                    maxLength={1000}
                                    value={createDesc}
                                    onChange={(e) => setCreateDesc(e.target.value)}
                                    className={styles.searchInput}
                                    style={{ paddingLeft: "0.75rem", height: "auto" }}
                                />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.25rem" }}>
                                <button type="button" onClick={() => setIsCreateModalOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={saving || machines.length === 0} className={styles.primaryGoldBtn}>
                                    <Plus size={14} />
                                    <span>{saving ? (lang === "en" ? "Saving..." : "Đang lưu...") : (lang === "en" ? "Create Ticket" : "Tạo phiếu")}</span>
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
