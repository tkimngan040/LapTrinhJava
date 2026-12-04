// noinspection SpellCheckingInspection
"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
    ArrowLeft,
    MapPin,
    Cpu,
    Activity,
    Thermometer,
    Zap,
    RotateCcw,
    Wrench,
    Power,
    Edit3,
    Terminal,
    FileText,
    CheckCircle2,
    X,
    Droplets,
    AlertOctagon,
    Smartphone,
    WifiOff,
    Globe,
    ChevronDown,
    RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import styles from "./machine-detail.module.css";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import { getMachine, getMachines, getMachineSlots } from "@/lib/machines-api";
import type { MachineResponse } from "@/lib/machines-api";

interface MachineSlotConfig {
    slotNumber: number;
    productName: string;
    brand: string;
    bottleCode: string | null;
    pricePerSpray: number;
    sprayDurationMs: number;
    remainingVolumeMl: number | null;
    capacityMl: number | null;
    thresholdMl: number;
    enabled: boolean;
    status: string;
}

interface DeviceLogEntry {
    id: string;
    timestamp: string;
    type: "HEARTBEAT" | "COMMAND" | "ERROR" | "EVENT";
    severity: "INFO" | "WARNING" | "CRITICAL";
    message: string;
}

interface CatalogPerfumeOption {
    slot: number;
    name: string;
    brand: string;
    price: number;
    cap: number;
}

const DEFAULT_CATALOG_OPTIONS: CatalogPerfumeOption[] = [
    { slot: 1, name: "Acqua Di Gio", brand: "Giorgio Armani", price: 12000, cap: 100 },
    { slot: 2, name: "Acqua Di Gio Profondo", brand: "Giorgio Armani", price: 14000, cap: 100 },
    { slot: 3, name: "Bleu de Chanel", brand: "Chanel", price: 15000, cap: 100 },
    { slot: 4, name: "Coco Mademoiselle", brand: "Chanel", price: 15500, cap: 100 },
    { slot: 5, name: "Burberry Goddess", brand: "Burberry", price: 13000, cap: 100 },
    { slot: 9, name: "Creed Aventus", brand: "Creed", price: 20000, cap: 100 },
    { slot: 10, name: "Dior Sauvage", brand: "Dior", price: 14500, cap: 100 },
    { slot: 14, name: "Le Labo Another 13", brand: "Le Labo", price: 18000, cap: 100 },
    { slot: 19, name: "MFK Baccarat Rouge 540", brand: "Maison Francis Kurkdjian", price: 21000, cap: 70 },
    { slot: 28, name: "Tom Ford Black Orchid", brand: "Tom Ford", price: 16000, cap: 100 },
    { slot: 33, name: "YSL Libre Eau de Parfum", brand: "Yves Saint Laurent", price: 14000, cap: 90 },
];

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

const isExactMatch = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function MachineDetailPage() {
    const router = useRouter();
    const params = useParams<{ id: string }>();
    const rawId = decodeURIComponent(params?.id || "");

    const assignMenuRef = useRef<HTMLDivElement | null>(null);
    const cmdMenuRef = useRef<HTMLDivElement | null>(null);
    const priorityMenuRef = useRef<HTMLDivElement | null>(null);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");

    const [canonicalCode, setCanonicalCode] = useState<string>(rawId);
    const [serialNumber, setSerialNumber] = useState<string>("—");
    const [connectionStatus, setConnectionStatus] = useState<"ONLINE" | "OFFLINE">("OFFLINE");
    const [operatingMode, setOperatingMode] = useState<"ACTIVE" | "MAINTENANCE" | "DISABLED">("DISABLED");
    const [locationName, setLocationName] = useState<string>("—");
    const [streetAddress, setStreetAddress] = useState<string>("—");
    const [brandTenant, setBrandTenant] = useState<string>("—");
    const [firmwareVersion, setFirmwareVersion] = useState<string>("—");
    const [configVersion, setConfigVersion] = useState<string>("—");
    const [chamberTemp, setChamberTemp] = useState<string>("—");
    const [syncState] = useState<"SYNCED" | "PENDING_ACK">("SYNCED");

    const [slots, setSlots] = useState<MachineSlotConfig[]>([]);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [machineApiError, setMachineApiError] = useState<string | null>(null);
    const [logs] = useState<DeviceLogEntry[]>([]);

    const [activeModal, setActiveModal] = useState<"RESTART" | "EDIT_INFO" | "REMOTE_CONTROL" | "LOGS" | "TICKET" | "ASSIGN_SLOT" | null>(null);
    const [selectedSlotForAssign, setSelectedSlotForAssign] = useState<MachineSlotConfig | null>(null);
    const [assignPerfumeName, setAssignPerfumeName] = useState<string>("Bleu de Chanel");
    const [isAssignMenuOpen, setIsAssignMenuOpen] = useState<boolean>(false);
    const [assignPrice, setAssignPrice] = useState<number>(15000);
    const [assignDurationMs, setAssignDurationMs] = useState<number>(1200);
    const [assignThresholdMl, setAssignThresholdMl] = useState<number>(15);

    const [selectedCommand, setSelectedCommand] = useState<string>("STATUS_PING");
    const [isCmdMenuOpen, setIsCmdMenuOpen] = useState<boolean>(false);
    const [commandFeedback, setCommandFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
    const [hasOpenTicket] = useState<boolean>(false);
    const [activeTicketCode] = useState<string | null>(null);
    const [ticketPriority, setTicketPriority] = useState<"URGENT" | "HIGH" | "NORMAL">("HIGH");
    const [isPriorityMenuOpen, setIsPriorityMenuOpen] = useState<boolean>(false);
    const [ticketDesc, setTicketDesc] = useState<string>("");
    const [logFilterType, setLogFilterType] = useState<string>("ALL");

    // API hiện tại chỉ cung cấp đọc chi tiết máy và khe chứa
    const canOperateMachine = false;
    const canToggleMaintenance = false;
    const canDiagnosticSpray = false;
    const canRefillSlot = false;
    const canAssignSlot = false;
    const canCreateTicket = false;

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (assignMenuRef.current && !assignMenuRef.current.contains(e.target as Node)) setIsAssignMenuOpen(false);
            if (cmdMenuRef.current && !cmdMenuRef.current.contains(e.target as Node)) setIsCmdMenuOpen(false);
            if (priorityMenuRef.current && !priorityMenuRef.current.contains(e.target as Node)) setIsPriorityMenuOpen(false);
        };
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, []);

    const showBanner = useCallback((text: string, type: "success" | "error" = "success") => {
        setCommandFeedback({ type, text });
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

    const formatModeLabel = (mode: "ACTIVE" | "MAINTENANCE" | "DISABLED") => {
        if (lang === "en") return mode === "ACTIVE" ? "Active" : mode === "MAINTENANCE" ? "Maintenance" : "Disabled";
        return mode === "ACTIVE" ? "Hoạt động" : mode === "MAINTENANCE" ? "Bảo trì" : "Tạm ngưng";
    };

    const loadMachineData = useCallback(async () => {
        try {
            const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (savedLang && (savedLang.toLowerCase() === "vi" || savedLang.toLowerCase() === "en")) {
                setLang(savedLang.toLowerCase() as "en" | "vi");
            }

            const rawUser = sessionStorage.getItem("scentstation-user") || localStorage.getItem("scentstation-user");
            if (rawUser) {
                const parsedUser = JSON.parse(rawUser);
                const resolvedRole = normalizeRole(parsedUser.roleCode || parsedUser.role || parsedUser.roles?.[0]);
                setCurrentRole(resolvedRole);
            }

            setIsLoading(true);
            setMachineApiError(null);

            let machine: MachineResponse;
            const parsedNum = Number(rawId);
            if (Number.isSafeInteger(parsedNum) && parsedNum > 0) {
                machine = await getMachine(parsedNum);
            } else {
                const allMachines = await getMachines();
                const found = allMachines.find(
                    (m) =>
                        m.deviceIdentity.toLowerCase() === rawId.toLowerCase() ||
                        m.serialNumber.toLowerCase() === rawId.toLowerCase()
                );
                if (!found) {
                    throw new Error(
                        lang === "en"
                            ? `Machine "${rawId}" not found.`
                            : `Không tìm thấy máy "${rawId}".`
                    );
                }
                machine = found;
            }

            const machineSlots = await getMachineSlots(machine.id);

            const nextConn: "ONLINE" | "OFFLINE" = machine.connectionStatus === "ONLINE" ? "ONLINE" : "OFFLINE";
            const nextMode: "ACTIVE" | "MAINTENANCE" | "DISABLED" =
                machine.operatingStatus === "MAINTENANCE"
                    ? "MAINTENANCE"
                    : machine.operatingStatus === "DISABLED" || nextConn === "OFFLINE"
                        ? "DISABLED"
                        : "ACTIVE";

            setCanonicalCode(machine.deviceIdentity);
            setSerialNumber(machine.serialNumber);
            setBrandTenant(machine.brandName);
            setLocationName(machine.locationName ?? "—");
            setStreetAddress(machine.locationName ?? "—");
            setFirmwareVersion(machine.firmwareVersion ?? "—");
            setConfigVersion("—");
            setChamberTemp("—");
            setConnectionStatus(nextConn);
            setOperatingMode(nextMode);
            setSlots(
                machineSlots.map((slot) => ({
                    slotNumber: slot.slotNumber,
                    productName: slot.productName ?? "—",
                    brand: machine.brandName,
                    bottleCode: null,
                    pricePerSpray: slot.effectivePrice,
                    sprayDurationMs: slot.sprayDurationMs,
                    remainingVolumeMl: null,
                    capacityMl: null,
                    thresholdMl: slot.lowStockThreshold,
                    enabled: slot.status === "ACTIVE" && nextConn === "ONLINE" && nextMode === "ACTIVE",
                    status: slot.status,
                }))
            );
        } catch (error) {
            setMachineApiError(error instanceof Error ? error.message : "Unable to load machine details.");
        } finally {
            setIsLoading(false);
        }
    }, [rawId, lang]);

    useEffect(() => {
        void loadMachineData();
        const handleSync = () => void loadMachineData();
        window.addEventListener("storage", handleSync);
        window.addEventListener("focus", handleSync);
        window.addEventListener("scentstation-sync", handleSync);
        return () => {
            window.removeEventListener("storage", handleSync);
            window.removeEventListener("focus", handleSync);
            window.removeEventListener("scentstation-sync", handleSync);
        };
    }, [loadMachineData]);

    const handleToggleMaintenance = () => {
        if (!canToggleMaintenance) return;
        showBanner(lang === "en" ? "Maintenance control API is not available." : "API điều khiển bảo trì chưa khả dụng.", "error");
    };

    const handleToggleConnection = () => {
        if (!canOperateMachine) return;
        showBanner(lang === "en" ? "Connection control API is not available." : "API điều khiển kết nối chưa khả dụng.", "error");
    };

    const handleDiagnosticSpray = (_slotNum: number) => {
        if (!canDiagnosticSpray) return;
        showBanner(lang === "en" ? "Diagnostic spray API is not available." : "API xịt chẩn đoán chưa khả dụng.", "error");
    };

    const handleQuickRefillSlot = (_slotNum: number) => {
        if (!canRefillSlot) return;
        showBanner(lang === "en" ? "Refill API is not available." : "API nạp bình chưa khả dụng.", "error");
    };

    const handleToggleSlotLock = (_slotNum: number) => {
        if (!canOperateMachine) return;
        showBanner(lang === "en" ? "Slot lock API is not available." : "API khóa khoang chưa khả dụng.", "error");
    };

    const handleSaveSlotAssignment = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedSlotForAssign || !canAssignSlot) return;
        setActiveModal(null);
        showBanner(lang === "en" ? "Slot assignment API is not available." : "API gán khoang chưa khả dụng.", "error");
    };

    const handleExecuteRemoteCommand = () => {
        if (!canOperateMachine) return;
        setActiveModal(null);
        showBanner(lang === "en" ? "Remote command API is not available." : "API lệnh từ xa chưa khả dụng.", "error");
    };

    const handleCreateTicket = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canCreateTicket || hasOpenTicket) return;
        setActiveModal(null);
        showBanner(lang === "en" ? "Maintenance ticket API is not available." : "API tạo phiếu bảo trì chưa khả dụng.", "error");
    };

    const filteredLogs = useMemo(() => logs.filter((l) => logFilterType === "ALL" || l.type === logFilterType), [logs, logFilterType]);
    const selectedAssignMeta = DEFAULT_CATALOG_OPTIONS.find((c) => isExactMatch(c.name, assignPerfumeName)) || DEFAULT_CATALOG_OPTIONS[0];

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.topBarRow}>
                <Link href="/machines" className={styles.backLink}>
                    <ArrowLeft size={15} />
                    <span>{lang === "en" ? "Back to Machines" : "Quay lại đội máy"}</span>
                </Link>

                <div style={{ display: "flex", gap: "0.55rem", alignItems: "center", flexWrap: "wrap" }}>
                    <span className={styles.syncBadge}>
                        {ROLE_PERMISSIONS[currentRole].label} •{" "}
                        {syncState === "SYNCED"
                            ? lang === "en" ? "Synced" : "Đã đồng bộ"
                            : lang === "en" ? "Pending ACK" : "Chờ máy xác nhận"}
                    </span>

                    <button type="button" onClick={() => void loadMachineData()} className={styles.restartBtn}>
                        <RefreshCw size={14} color="#D4AF37" />
                        <span>{lang === "en" ? "Refresh" : "Làm mới"}</span>
                    </button>

                    <button type="button" onClick={handleToggleLanguage} className={styles.restartBtn}>
                        <Globe size={14} color="#D4AF37" />
                        <span>{lang === "en" ? "EN" : "VI"}</span>
                    </button>

                    <button type="button" onClick={() => router.push(`/kiosk/${encodeURIComponent(canonicalCode || rawId)}`)} className={styles.restartBtn}>
                        <Smartphone size={14} color="#34D399" />
                        <span>{lang === "en" ? "Kiosk Screen" : "Màn hình Kiosk"}</span>
                    </button>
                </div>
            </div>

            {machineApiError && (
                <div role="alert" style={{ color: "#FCA5A5", padding: "0.75rem 1rem", background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.35)", borderRadius: "10px", marginBottom: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                    <span>{machineApiError}</span>
                    <button type="button" onClick={() => void loadMachineData()} className={styles.restartBtn}>
                        <RefreshCw size={13} /> {lang === "en" ? "Retry" : "Thử lại"}
                    </button>
                </div>
            )}

            {isLoading && (
                <p role="status" style={{ color: "#CBD5E1", padding: "0.5rem 0" }}>
                    {lang === "en" ? "Loading machine details…" : "Đang tải thông tin máy…"}
                </p>
            )}

            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <div className={styles.titleGroup}>
                            <h1 className={styles.machineTitle}>{locationName} ({canonicalCode})</h1>
                            <span className={connectionStatus === "OFFLINE" ? styles.offlineBadge : operatingMode === "MAINTENANCE" ? styles.maintenanceBadge : styles.onlineBadge}>
                                <span className={styles.dotOnline} />
                                {connectionStatus === "OFFLINE" ? (lang === "en" ? "Offline" : "Mất kết nối") : formatModeLabel(operatingMode)}
                            </span>
                        </div>
                        <p className={styles.addressText}>
                            <MapPin size={14} color="#D4AF37" />
                            <span>{streetAddress} • {brandTenant} • {serialNumber}</span>
                        </p>
                    </div>

                    <div className={styles.actionsGroup}>
                        {canToggleMaintenance && (
                            <button type="button" onClick={handleToggleMaintenance} className={styles.restartBtn}>
                                <Power size={14} color="#34D399" />
                                <span>{operatingMode === "ACTIVE" ? (lang === "en" ? "Maintenance Mode" : "Bật bảo trì") : (lang === "en" ? "Exit Maintenance" : "Thoát bảo trì")}</span>
                            </button>
                        )}
                        {canOperateMachine && (
                            <>
                                <button type="button" onClick={handleToggleConnection} className={styles.restartBtn} style={{ color: connectionStatus === "ONLINE" ? "#F87171" : "#34D399" }}>
                                    <WifiOff size={14} />
                                    <span>{connectionStatus === "ONLINE" ? (lang === "en" ? "Disconnect" : "Ngắt kết nối") : (lang === "en" ? "Reconnect" : "Kết nối lại")}</span>
                                </button>
                                <button type="button" onClick={() => setActiveModal("REMOTE_CONTROL")} className={styles.restartBtn}>
                                    <Terminal size={14} color="#D4AF37" />
                                    <span>{lang === "en" ? "Command" : "Lệnh từ xa"}</span>
                                </button>
                                <button type="button" onClick={() => setActiveModal("RESTART")} className={styles.restartBtn}>
                                    <RotateCcw size={14} color="#D4AF37" />
                                    <span>{lang === "en" ? "Restart" : "Khởi động lại"}</span>
                                </button>
                            </>
                        )}
                        <button type="button" onClick={() => setActiveModal("LOGS")} className={styles.restartBtn}>
                            <FileText size={14} color="#38BDF8" />
                            <span>{lang === "en" ? `Logs (${logs.length})` : `Nhật ký (${logs.length})`}</span>
                        </button>
                        {canCreateTicket && (
                            <button type="button" onClick={() => setActiveModal("TICKET")} className={styles.maintenanceBtn}>
                                <Wrench size={14} />
                                <span>{hasOpenTicket ? `#${activeTicketCode}` : lang === "en" ? "Create Ticket" : "Tạo phiếu bảo trì"}</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {commandFeedback && (
                <div style={{ marginBottom: "1rem", padding: "0.75rem 1rem", borderRadius: "10px", background: commandFeedback.type === "error" ? "rgba(248,113,113,0.14)" : "rgba(52,211,153,0.12)", border: `1px solid ${commandFeedback.type === "error" ? "rgba(248,113,113,0.4)" : "rgba(52,211,153,0.4)"}`, color: commandFeedback.type === "error" ? "#FCA5A5" : "#34D399", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.84rem", fontWeight: 600 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        {commandFeedback.type === "error" ? <AlertOctagon size={16} /> : <CheckCircle2 size={16} />}
                        {commandFeedback.text}
                    </span>
                    <button type="button" onClick={() => setCommandFeedback(null)} style={{ background: "none", border: "none", color: "#FFF", cursor: "pointer" }}><X size={15} /></button>
                </div>
            )}

            {/* THÔNG SỐ & CẢM BIẾN */}
            <div className={styles.gridSection}>
                <div className={styles.card}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
                        <h2 className={styles.cardTitle} style={{ margin: 0 }}><Cpu size={16} color="#D4AF37" />{lang === "en" ? "Hardware Info" : "Thông tin thiết bị"}</h2>
                        {canOperateMachine && (
                            <button type="button" onClick={() => setActiveModal("EDIT_INFO")} className={styles.toggleSlotBtn} style={{ background: "#0B0D14", color: "#F5E6AD" }}>
                                <Edit3 size={13} />
                                <span>{lang === "en" ? "Edit Venue" : "Sửa địa điểm"}</span>
                            </button>
                        )}
                    </div>
                    <div className={styles.infoCardGrid}>
                        <div className={styles.infoBoxItem}><span className={styles.infoBoxLabel}>Serial</span><span className={styles.infoBoxValue}>{serialNumber}</span></div>
                        <div className={styles.infoBoxItem}><span className={styles.infoBoxLabel}>{lang === "en" ? "Brand" : "Thương hiệu"}</span><span className={styles.infoBoxValue}>{brandTenant}</span></div>
                        <div className={styles.infoBoxItem}><span className={styles.infoBoxLabel}>Firmware / Config</span><span className={styles.infoBoxValue} style={{ color: "#F5E6AD" }}>{firmwareVersion} • {configVersion}</span></div>
                        <div className={styles.infoBoxItem}><span className={styles.infoBoxLabel}>MQTT</span><span className={styles.infoBoxValue} style={{ color: connectionStatus === "ONLINE" ? "#34D399" : "#F87171" }}>{connectionStatus}</span></div>
                    </div>
                </div>

                <div className={styles.card}>
                    <h2 className={styles.cardTitle}><Activity size={16} color="#34D399" />{lang === "en" ? "Sensors" : "Cảm biến"}</h2>
                    {connectionStatus === "OFFLINE" && (
                        <div style={{ padding: "0.55rem 0.75rem", borderRadius: "8px", background: "rgba(251,191,36,0.14)", color: "#FBBF24", fontSize: "0.76rem", marginBottom: "0.75rem" }}>
                            {lang === "en" ? "Offline: showing last recorded readings." : "Ngoại tuyến: đang hiển thị số đo ghi nhận lần cuối."}
                        </div>
                    )}
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                        <div className={styles.infoBoxItem}><span className={styles.infoBoxLabel}><Thermometer size={12} style={{ display: "inline", marginRight: "4px" }} />{lang === "en" ? "Temperature" : "Nhiệt độ"}</span><span className={styles.infoBoxValue} style={{ color: "#34D399" }}>{chamberTemp}</span></div>
                        <div className={styles.infoBoxItem}><span className={styles.infoBoxLabel}><Zap size={12} style={{ display: "inline", marginRight: "4px" }} />{lang === "en" ? "Power & Door" : "Nguồn & Cửa"}</span><span className={styles.infoBoxValue}>{connectionStatus === "ONLINE" ? "24.0V" : "0.0V"} • {lang === "en" ? "Closed" : "Đóng"}</span></div>
                    </div>
                </div>
            </div>

            {/* KHOANG CHỨA NƯỚC HOA */}
            <div className={styles.card}>
                <h2 className={styles.cardTitle}>
                    <Droplets size={16} color="#D4AF37" />
                    {lang === "en" ? `Fragrance Slots (${slots.length})` : `Khoang nước hoa (${slots.length})`}
                </h2>
                {slots.length === 0 && !isLoading ? (
                    <p style={{ color: "#94A3B8", fontSize: "0.86rem" }}>
                        {lang === "en" ? "No fragrance slots configured for this machine." : "Chưa có khoang nước hoa nào được cấu hình cho máy này."}
                    </p>
                ) : (
                    <div className={styles.slotsGrid}>
                        {slots.map((slot) => {
                            const pct =
                                slot.remainingVolumeMl !== null && slot.capacityMl
                                    ? Math.round((slot.remainingVolumeMl / slot.capacityMl) * 100)
                                    : null;
                            const isLow = slot.remainingVolumeMl !== null && slot.remainingVolumeMl <= slot.thresholdMl;
                            return (
                                <div key={slot.slotNumber} className={styles.slotCard}>
                                    <div>
                                        <div className={styles.slotHeader}>
                                            <span className={styles.slotNumberTag}>{lang === "en" ? `Slot 0${slot.slotNumber}` : `Khoang 0${slot.slotNumber}`}</span>
                                            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: slot.enabled ? "#34D399" : "#F87171" }}>
                                                {slot.enabled ? (lang === "en" ? "Active" : "Mở") : (lang === "en" ? "Locked" : "Khóa")}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: "0.74rem", color: "#D4AF37", fontWeight: 700 }}>{slot.brand}</div>
                                        <h3 style={{ margin: "0.15rem 0", fontSize: "0.98rem", color: "#FFF" }}>{slot.productName}</h3>
                                        <div style={{ fontSize: "0.76rem", color: "#94A3B8" }}>
                                            {slot.pricePerSpray.toLocaleString("vi-VN")} VND • {slot.sprayDurationMs}ms
                                        </div>
                                        <div className={styles.progressBarContainer}>
                                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.76rem", marginBottom: "0.3rem" }}>
                                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Low-Stock Alert" : "Ngưỡng cảnh báo"}</span>
                                                <strong style={{ color: isLow ? "#F87171" : "#34D399" }}>
                                                    {pct === null
                                                        ? `${slot.thresholdMl} ml • ${slot.status}`
                                                        : `${slot.remainingVolumeMl}ml / ${slot.capacityMl}ml (${pct}%)`}
                                                </strong>
                                            </div>
                                            <div className={styles.progressBarTrack}>
                                                <div style={{ width: `${pct ?? (slot.enabled ? 100 : 0)}%`, height: "100%", background: isLow ? "#F87171" : "#34D399" }} />
                                            </div>
                                        </div>
                                    </div>

                                    {(canAssignSlot || canDiagnosticSpray || canRefillSlot || canOperateMachine) && (
                                        <div className={styles.slotActionGrid}>
                                            {canAssignSlot && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedSlotForAssign(slot);
                                                        setAssignPerfumeName(slot.productName);
                                                        setAssignPrice(slot.pricePerSpray);
                                                        setAssignDurationMs(slot.sprayDurationMs);
                                                        setAssignThresholdMl(slot.thresholdMl);
                                                        setActiveModal("ASSIGN_SLOT");
                                                    }}
                                                    className={styles.toggleSlotBtn}
                                                    style={{ background: "rgba(212,175,55,0.14)", color: "#F5E6AD" }}
                                                >
                                                    {lang === "en" ? "Assign" : "Đổi mùi"}
                                                </button>
                                            )}
                                            {canDiagnosticSpray && (
                                                <button type="button" onClick={() => handleDiagnosticSpray(slot.slotNumber)} className={styles.toggleSlotBtn} style={{ background: "#181D2C", color: "#FFF" }}>
                                                    <Zap size={12} color="#D4AF37" />
                                                    <span>{lang === "en" ? "Diag Spray" : "Xịt thử"}</span>
                                                </button>
                                            )}
                                            {canRefillSlot && (
                                                <button type="button" onClick={() => handleQuickRefillSlot(slot.slotNumber)} className={styles.toggleSlotBtn} style={{ background: "rgba(52,211,153,0.14)", color: "#34D399" }}>
                                                    <Droplets size={12} />
                                                    <span>{lang === "en" ? "Refill" : "Nạp 100%"}</span>
                                                </button>
                                            )}
                                            {canOperateMachine && (
                                                <button type="button" onClick={() => handleToggleSlotLock(slot.slotNumber)} className={styles.toggleSlotBtn} style={{ background: "#181D2C", color: slot.enabled ? "#F87171" : "#34D399" }}>
                                                    {slot.enabled ? (lang === "en" ? "Lock" : "Khóa") : (lang === "en" ? "Unlock" : "Mở")}
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* MODAL KHỞI ĐỘNG LẠI */}
            {activeModal === "RESTART" && canOperateMachine && (
                <div className={styles.modalOverlay} onClick={() => setActiveModal(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ marginTop: 0 }}>{lang === "en" ? `Restart ${canonicalCode}?` : `Khởi động lại ${canonicalCode}?`}</h3>
                        <p style={{ color: "#CBD5E1", fontSize: "0.86rem" }}>
                            {lang === "en" ? "Active QR sessions will pause for ~15s." : "Các phiên quét QR sẽ tạm dừng khoảng 15 giây."}
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "1.1rem" }}>
                            <button type="button" onClick={() => setActiveModal(null)} className={styles.cancelBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                            <button type="button" onClick={() => { setActiveModal(null); showBanner(lang === "en" ? "Restart API unavailable." : "API khởi động lại chưa khả dụng.", "error"); }} className={styles.confirmBtn}>{lang === "en" ? "Confirm" : "Xác nhận"}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL LỆNH TỪ XA */}
            {activeModal === "REMOTE_CONTROL" && canOperateMachine && (
                <div className={styles.modalOverlay} onClick={() => setActiveModal(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ marginTop: 0 }}>{lang === "en" ? "Remote Command" : "Gửi lệnh từ xa"}</h3>
                        <div className={styles.customDropdownWrap} ref={cmdMenuRef} style={{ marginBottom: "1rem" }}>
                            <button type="button" onClick={() => setIsCmdMenuOpen((p) => !p)} className={styles.customDropdownTrigger}>
                                <span>{selectedCommand}</span>
                                <ChevronDown size={14} color="#D4AF37" />
                            </button>
                            {isCmdMenuOpen && (
                                <div className={styles.customDropdownMenu}>
                                    {["STATUS_PING", "SYNC_SLOT_CONFIG"].map((cmd) => (
                                        <button key={cmd} type="button" onClick={() => { setSelectedCommand(cmd); setIsCmdMenuOpen(false); }} className={styles.customDropdownItem}>{cmd}</button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                            <button type="button" onClick={() => setActiveModal(null)} className={styles.cancelBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                            <button type="button" onClick={handleExecuteRemoteCommand} className={styles.confirmBtn}>{lang === "en" ? "Send" : "Gửi lệnh"}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL NHẬT KÝ */}
            {activeModal === "LOGS" && (
                <div className={styles.modalOverlay} onClick={() => setActiveModal(null)}>
                    <div className={styles.modalContent} style={{ maxWidth: "42rem" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
                            <h3 style={{ margin: 0 }}>{lang === "en" ? "Device Logs" : "Nhật ký thiết bị"}</h3>
                            <div style={{ display: "flex", gap: "0.3rem" }}>
                                {(["ALL", "HEARTBEAT", "COMMAND", "EVENT", "ERROR"] as const).map((t) => (
                                    <button key={t} type="button" onClick={() => setLogFilterType(t)} className={styles.cancelBtn} style={{ padding: "0.28rem 0.55rem", fontSize: "0.72rem", borderColor: logFilterType === t ? "#D4AF37" : undefined }}>{t}</button>
                                ))}
                            </div>
                        </div>
                        <div style={{ maxHeight: "260px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1rem" }}>
                            {filteredLogs.length === 0 ? (
                                <p style={{ color: "#94A3B8", fontSize: "0.82rem", textAlign: "center", padding: "1rem 0" }}>
                                    {lang === "en" ? "No device logs returned by the API." : "Chưa có nhật ký thiết bị từ API."}
                                </p>
                            ) : (
                                filteredLogs.map((l) => (
                                    <div key={l.id} style={{ padding: "0.65rem 0.85rem", borderRadius: "8px", background: "#0B0D14", borderLeft: `3px solid ${l.severity === "CRITICAL" ? "#F87171" : l.severity === "WARNING" ? "#FBBF24" : "#34D399"}`, fontSize: "0.82rem" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", color: "#94A3B8" }}><span>{l.type}</span><span>{l.timestamp}</span></div>
                                        <div style={{ marginTop: "2px" }}>{l.message}</div>
                                    </div>
                                ))
                            )}
                        </div>
                        <button type="button" onClick={() => setActiveModal(null)} className={styles.confirmBtn} style={{ width: "100%" }}>{lang === "en" ? "Close" : "Đóng"}</button>
                    </div>
                </div>
            )}

            {/* MODAL SỬA ĐỊA ĐIỂM */}
            {activeModal === "EDIT_INFO" && canOperateMachine && (
                <div className={styles.modalOverlay} onClick={() => setActiveModal(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ marginTop: 0 }}>{lang === "en" ? "Edit Venue" : "Sửa địa điểm"}</h3>
                        <form onSubmit={(e) => { e.preventDefault(); setActiveModal(null); showBanner(lang === "en" ? "Venue update API unavailable." : "API cập nhật địa điểm chưa khả dụng.", "error"); }}>
                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>{lang === "en" ? "Venue Name" : "Tên địa điểm"}</label>
                                <input type="text" required value={locationName} onChange={(e) => setLocationName(e.target.value)} className={styles.inputField} />
                            </div>
                            <div style={{ marginBottom: "1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>{lang === "en" ? "Address" : "Địa chỉ"}</label>
                                <input type="text" required value={streetAddress} onChange={(e) => setStreetAddress(e.target.value)} className={styles.inputField} />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setActiveModal(null)} className={styles.cancelBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                                <button type="submit" className={styles.confirmBtn}>{lang === "en" ? "Save" : "Lưu"}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL ĐỔI MÙI HƯƠNG KHOANG */}
            {activeModal === "ASSIGN_SLOT" && selectedSlotForAssign && canAssignSlot && (
                <div className={styles.modalOverlay} onClick={() => setActiveModal(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ marginTop: 0 }}>{lang === "en" ? `Configure Slot 0${selectedSlotForAssign.slotNumber}` : `Cấu hình Khoang 0${selectedSlotForAssign.slotNumber}`}</h3>
                        <form onSubmit={handleSaveSlotAssignment}>
                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>{lang === "en" ? "Fragrance" : "Mùi hương"}</label>
                                <div className={styles.customDropdownWrap} ref={assignMenuRef}>
                                    <button type="button" onClick={() => setIsAssignMenuOpen((p) => !p)} className={styles.customDropdownTrigger}>
                                        <span>{selectedAssignMeta.brand} — {selectedAssignMeta.name}</span>
                                        <ChevronDown size={14} color="#D4AF37" />
                                    </button>
                                    {isAssignMenuOpen && (
                                        <div className={styles.customDropdownMenu}>
                                            {DEFAULT_CATALOG_OPTIONS.map((c) => (
                                                <button key={c.name} type="button" onClick={() => { setAssignPerfumeName(c.name); setAssignPrice(c.price); setIsAssignMenuOpen(false); }} className={styles.customDropdownItem}>
                                                    <span>{c.brand} — {c.name}</span>
                                                    <span>{c.price.toLocaleString("vi-VN")}đ</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.65rem", marginBottom: "1rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.74rem", color: "#CBD5E1", marginBottom: "0.25rem" }}>{lang === "en" ? "Price (VND)" : "Giá (VND)"}</label>
                                    <input type="number" min={1000} step={500} value={assignPrice} onChange={(e) => setAssignPrice(Number(e.target.value))} className={styles.inputField} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.74rem", color: "#CBD5E1", marginBottom: "0.25rem" }}>Pulse (ms)</label>
                                    <input type="number" min={800} max={2000} step={50} value={assignDurationMs} onChange={(e) => setAssignDurationMs(Number(e.target.value))} className={styles.inputField} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.74rem", color: "#CBD5E1", marginBottom: "0.25rem" }}>{lang === "en" ? "Min Alert (ml)" : "Ngưỡng (ml)"}</label>
                                    <input type="number" min={5} max={40} value={assignThresholdMl} onChange={(e) => setAssignThresholdMl(Number(e.target.value))} className={styles.inputField} />
                                </div>
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setActiveModal(null)} className={styles.cancelBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                                <button type="submit" className={styles.confirmBtn}>{lang === "en" ? "Save Config" : "Lưu cấu hình"}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL TẠO PHIẾU BẢO TRÌ */}
            {activeModal === "TICKET" && canCreateTicket && (
                <div className={styles.modalOverlay} onClick={() => setActiveModal(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ marginTop: 0 }}>{lang === "en" ? "Create Maintenance Ticket" : "Tạo phiếu bảo trì"}</h3>
                        <form onSubmit={handleCreateTicket}>
                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>{lang === "en" ? "Priority" : "Ưu tiên"}</label>
                                <div className={styles.customDropdownWrap} ref={priorityMenuRef}>
                                    <button type="button" onClick={() => setIsPriorityMenuOpen((p) => !p)} className={styles.customDropdownTrigger}>
                                        <span>{ticketPriority}</span>
                                        <ChevronDown size={14} color="#D4AF37" />
                                    </button>
                                    {isPriorityMenuOpen && (
                                        <div className={styles.customDropdownMenu}>
                                            {(["URGENT", "HIGH", "NORMAL"] as const).map((p) => (
                                                <button key={p} type="button" onClick={() => { setTicketPriority(p); setIsPriorityMenuOpen(false); }} className={styles.customDropdownItem}>{p}</button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div style={{ marginBottom: "1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>{lang === "en" ? "Description *" : "Mô tả lỗi *"}</label>
                                <textarea rows={3} required value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} className={styles.inputField} />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setActiveModal(null)} className={styles.cancelBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                                <button type="submit" className={styles.confirmBtn}>{lang === "en" ? "Create" : "Tạo phiếu"}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
