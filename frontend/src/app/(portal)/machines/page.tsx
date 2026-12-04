// noinspection SpellCheckingInspection
"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
    Search,
    Server,
    MapPin,
    Clock,
    ExternalLink,
    Cpu,
    Activity,
    AlertTriangle,
    WifiOff,
    RefreshCw,
    LayoutGrid,
    List as ListIcon,
    Map as MapIcon,
    ZoomIn,
    ZoomOut,
    X,
    Wrench,
    Terminal,
    Plus,
    Power,
    Zap,
    CheckCircle2,
    Droplets,
    Smartphone,
    Globe,
    SlidersHorizontal,
    ChevronDown,
    Check,
} from "lucide-react";
import Link from "next/link";
import styles from "./machines.module.css";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import { getMachines, getMachineSlots } from "@/lib/machines-api";
import type { MachineResponse, MachineSlotResponse } from "@/lib/machines-api";

interface MachineSlotCartridge {
    slotLabel: string;
    fragranceName: string;
    brand: string;
    remainingMl: number | null;
    capacityMl: number | null;
    lowStockThresholdMl?: number;
    productStatus?: "ACTIVE" | "INACTIVE" | "DRAFT";
    pricePerSpray?: number;
    status?: string;
}

interface KioskMachineItem {
    id: string;
    code: string;
    serialNumber: string;
    deviceIdentity: string;
    brand: string;
    locationName: string;
    address: string;
    coordinates?: { lat: string; lng: string };
    status: "ONLINE" | "OFFLINE" | "MAINTENANCE";
    connectionStatus: "ONLINE" | "OFFLINE";
    operatingStatus: "ACTIVE" | "MAINTENANCE" | "DISABLED" | "ERROR";
    activeSlots: number | null;
    totalSlots: number | null;
    lastActivity: string;
    firmwareVersion: string;
    configVersion: string;
    chamberTemp: string;
    todaySprays: number | null;
    todayRevenue: number | null;
    slots: MachineSlotCartridge[];
}

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

function mapSlotResponse(slot: MachineSlotResponse, brandName: string): MachineSlotCartridge {
    return {
        slotLabel: `Slot 0${slot.slotNumber}`,
        fragranceName: slot.productName ?? "—",
        brand: brandName,
        remainingMl: null,
        capacityMl: null,
        lowStockThresholdMl: slot.lowStockThreshold,
        productStatus: slot.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
        pricePerSpray: slot.effectivePrice,
        status: slot.status,
    };
}

export default function MachinesPage() {
    const brandDropdownRef = useRef<HTMLDivElement | null>(null);
    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [machines, setMachines] = useState<KioskMachineItem[]>([]);
    const [isLoadingMachines, setIsLoadingMachines] = useState(true);
    const [machinesApiError, setMachinesApiError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [brandFilter, setBrandFilter] = useState<string>("ALL");
    const [isBrandMenuOpen, setIsBrandMenuOpen] = useState<boolean>(false);
    const [viewMode, setViewMode] = useState<"cards" | "list" | "map">("cards");
    const [mapZoom, setMapZoom] = useState<number>(1);

    const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
    const [mapFocusedId, setMapFocusedId] = useState<string>("");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const [isAddMachineOpen, setIsAddMachineOpen] = useState<boolean>(false);
    const [newMachineCode, setNewMachineCode] = useState<string>("KIOSK-SGN-05");
    const [newMachineSerial, setNewMachineSerial] = useState<string>("SN-2026-8899");
    const [newMachineBrand, setNewMachineBrand] = useState<string>("Chanel");
    const [newMachineLocation, setNewMachineLocation] = useState<string>("Landmark 81, TP.HCM");
    const [newMachineAddress, setNewMachineAddress] = useState<string>("720A Điện Biên Phủ, Bình Thạnh, TP.HCM");
    const [formError, setFormError] = useState<string>("");

    // Phân quyền chuẩn theo 6 vai trò nội bộ (src/lib/rbac.ts)
    // API hiện tại chỉ hỗ trợ đọc danh sách máy và khe chứa
    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canProvisionMachine = false;
    const canControlPowerOrOta = false;
    const canToggleMaintenance = false;
    const canDiagnosticSpray = false;
    const canRefillSlot = false;

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (brandDropdownRef.current && !brandDropdownRef.current.contains(e.target as Node)) setIsBrandMenuOpen(false);
        };
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, []);

    const selectedMachine = useMemo(
        () => machines.find((m) => m.id.toLowerCase() === String(selectedMachineId || "").toLowerCase()) || null,
        [machines, selectedMachineId]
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

    const formatStatus = (st: KioskMachineItem["status"]) => {
        if (lang === "en") return st === "ONLINE" ? "Online" : st === "MAINTENANCE" ? "Maintenance" : "Offline";
        return st === "ONLINE" ? "Sẵn sàng" : st === "MAINTENANCE" ? "Bảo trì" : "Mất kết nối";
    };

    const loadAndReconcileFleet = useCallback(async () => {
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
                const scope = parsedUser.brandScope || parsedUser.brand || null;
                if (resolvedRole === "BA" && scope) {
                    setLockedBrandScope(scope);
                    setBrandFilter(scope);
                } else {
                    setLockedBrandScope(null);
                }
            }

            setIsLoadingMachines(true);
            setMachinesApiError(null);

            const apiMachines = await getMachines();
            const slotsByMachine = await Promise.all(
                apiMachines.map(async (machine) => {
                    try {
                        return await getMachineSlots(machine.id);
                    } catch {
                        return [] as MachineSlotResponse[];
                    }
                })
            );

            const mapped: KioskMachineItem[] = apiMachines.map((machine: MachineResponse, idx: number) => {
                const connectionStatus = machine.connectionStatus === "ONLINE" ? "ONLINE" : "OFFLINE";
                const operatingStatus = machine.operatingStatus as KioskMachineItem["operatingStatus"];
                const status: KioskMachineItem["status"] =
                    operatingStatus === "MAINTENANCE"
                        ? "MAINTENANCE"
                        : connectionStatus === "OFFLINE" || operatingStatus === "DISABLED"
                            ? "OFFLINE"
                            : "ONLINE";

                const rawSlots = slotsByMachine[idx] ?? [];
                const mappedSlots = rawSlots.map((sl) => mapSlotResponse(sl, machine.brandName));
                const activeSlotCount = rawSlots.length > 0
                    ? status === "ONLINE"
                        ? rawSlots.filter((sl) => sl.status === "ACTIVE").length
                        : 0
                    : null;

                return {
                    id: String(machine.id),
                    code: machine.deviceIdentity,
                    serialNumber: machine.serialNumber,
                    deviceIdentity: machine.deviceIdentity,
                    brand: machine.brandName,
                    locationName: machine.locationName ?? "—",
                    address: machine.locationName ?? "—",
                    status,
                    connectionStatus,
                    operatingStatus,
                    activeSlots: activeSlotCount,
                    totalSlots: rawSlots.length > 0 ? rawSlots.length : null,
                    lastActivity: connectionStatus === "ONLINE" ? "Live" : "—",
                    firmwareVersion: machine.firmwareVersion ?? "—",
                    configVersion: "—",
                    chamberTemp: "—",
                    todaySprays: null,
                    todayRevenue: null,
                    slots: mappedSlots,
                };
            });

            setMachines(mapped);
            if (mapped.length > 0) {
                setMapFocusedId((prev) => (prev && mapped.some((m) => m.id === prev) ? prev : mapped[0].id));
            }
        } catch (error) {
            setMachinesApiError(error instanceof Error ? error.message : "Unable to load machines.");
        } finally {
            setIsLoadingMachines(false);
        }
    }, []);

    useEffect(() => {
        void loadAndReconcileFleet();
        const handleSync = () => void loadAndReconcileFleet();
        window.addEventListener("storage", handleSync);
        window.addEventListener("focus", handleSync);
        window.addEventListener("scentstation-sync", handleSync);
        return () => {
            window.removeEventListener("storage", handleSync);
            window.removeEventListener("focus", handleSync);
            window.removeEventListener("scentstation-sync", handleSync);
        };
    }, [loadAndReconcileFleet]);

    const handleTogglePower = (target: KioskMachineItem) => {
        if (!canControlPowerOrOta) return;
        showToast(lang === "en" ? `Control API unavailable for ${target.code}.` : `API điều khiển nguồn chưa hỗ trợ cho ${target.code}.`);
    };

    const handleToggleMaintenance = (target: KioskMachineItem) => {
        if (!canToggleMaintenance) return;
        showToast(lang === "en" ? `Maintenance API unavailable for ${target.code}.` : `API bảo trì chưa hỗ trợ cho ${target.code}.`);
    };

    const handleDiagnosticSpray = (target: KioskMachineItem, _slotIdx: number) => {
        if (!canDiagnosticSpray) return;
        showToast(lang === "en" ? `Diagnostic spray API unavailable for ${target.code}.` : `API xịt chẩn đoán chưa hỗ trợ cho ${target.code}.`);
    };

    const handleRefillSlot = (target: KioskMachineItem, _slotIdx?: number) => {
        if (!canRefillSlot) return;
        showToast(lang === "en" ? `Refill API unavailable for ${target.code}.` : `API nạp bình chưa hỗ trợ cho ${target.code}.`);
    };

    const handleOtaSync = (target: KioskMachineItem) => {
        if (!canControlPowerOrOta) return;
        showToast(lang === "en" ? `OTA sync API unavailable for ${target.code}.` : `API đồng bộ OTA chưa hỗ trợ cho ${target.code}.`);
    };

    const handleCreateMachineSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canProvisionMachine) return;
        setFormError(lang === "en" ? "Machine provisioning API is not available." : "API thêm máy mới chưa khả dụng.");
    };

    const uniqueBrands = useMemo(() => {
        const s = new Set<string>();
        machines.forEach((m) => {
            if (m.brand) s.add(m.brand);
            m.slots.forEach((sl) => { if (sl.brand) s.add(sl.brand); });
        });
        return Array.from(s).sort();
    }, [machines]);

    const effectiveBrand = lockedBrandScope || brandFilter;

    const filteredMachines = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return machines.filter((m) => {
            const matchesSearch =
                !q ||
                m.code.toLowerCase().includes(q) ||
                m.serialNumber.toLowerCase().includes(q) ||
                m.locationName.toLowerCase().includes(q) ||
                m.brand.toLowerCase().includes(q);
            const matchesStatus = statusFilter === "ALL" || m.status === statusFilter;
            const matchesBrand = effectiveBrand === "ALL" || m.brand === effectiveBrand || m.slots.some((sl) => sl.brand === effectiveBrand);
            return matchesSearch && matchesStatus && matchesBrand;
        });
    }, [machines, searchQuery, statusFilter, effectiveBrand]);

    const onlineCount = machines.filter((m) => m.status === "ONLINE").length;
    const maintenanceCount = machines.filter((m) => m.status === "MAINTENANCE").length;
    const offlineCount = machines.filter((m) => m.status === "OFFLINE").length;

    const renderStatusBadge = (status: KioskMachineItem["status"]) => {
        if (status === "ONLINE") return <div className={styles.badgeOnline}><span className={styles.dotOnline} />{formatStatus(status)}</div>;
        if (status === "MAINTENANCE") return <div className={styles.badgeMaintenance}><span className={styles.dotMaintenance} />{formatStatus(status)}</div>;
        return <div className={styles.badgeOffline}><span className={styles.dotOffline} />{formatStatus(status)}</div>;
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.workspaceInner}>
                <div className={styles.heroBannerCard}>
                    <div className={styles.header}>
                        <div>
                            <h1 className={styles.title}>{lang === "en" ? "Machines" : "Quản lý đội máy"}</h1>
                            <div className={styles.scopeBadge}>
                                <span>{roleConfig.label}</span>
                                {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                            </div>
                        </div>

                        <div className={styles.headerActionGroup}>
                            <button type="button" onClick={() => void loadAndReconcileFleet()} className={styles.secondaryGoldBtn}>
                                <RefreshCw size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "Refresh" : "Làm mới"}</span>
                            </button>

                            <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                                <Globe size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "EN" : "VI"}</span>
                            </button>

                            {canProvisionMachine && (
                                <button type="button" onClick={() => { setFormError(""); setIsAddMachineOpen(true); }} className={styles.primaryGoldBtn}>
                                    <Plus size={15} />
                                    <span>{lang === "en" ? "Add Station" : "Thêm trạm"}</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className={styles.statsGrid}>
                        <div onClick={() => setStatusFilter("ALL")} className={`${styles.statCard} ${statusFilter === "ALL" ? styles.statCardActive : ""}`}>
                            <div>
                                <p className={styles.statLabel}>{lang === "en" ? "Total" : "Tổng số trạm"}</p>
                                <p className={styles.statValue}>{machines.length}</p>
                            </div>
                            <div className={styles.statIconBox}><Cpu size={18} /></div>
                        </div>

                        <div onClick={() => setStatusFilter("ONLINE")} className={`${styles.statCard} ${statusFilter === "ONLINE" ? styles.statCardActive : ""}`}>
                            <div>
                                <p className={styles.statLabel}>{formatStatus("ONLINE")}</p>
                                <p className={styles.statValue} style={{ color: "#34D399" }}>{onlineCount}</p>
                            </div>
                            <div className={styles.statIconBox} style={{ color: "#34D399", background: "rgba(52,211,153,0.12)" }}><Activity size={18} /></div>
                        </div>

                        <div onClick={() => setStatusFilter("MAINTENANCE")} className={`${styles.statCard} ${statusFilter === "MAINTENANCE" ? styles.statCardActive : ""}`}>
                            <div>
                                <p className={styles.statLabel}>{formatStatus("MAINTENANCE")}</p>
                                <p className={styles.statValue} style={{ color: "#FBBF24" }}>{maintenanceCount}</p>
                            </div>
                            <div className={styles.statIconBox} style={{ color: "#FBBF24", background: "rgba(251,191,36,0.12)" }}><AlertTriangle size={18} /></div>
                        </div>

                        <div onClick={() => setStatusFilter("OFFLINE")} className={`${styles.statCard} ${statusFilter === "OFFLINE" ? styles.statCardActive : ""}`}>
                            <div>
                                <p className={styles.statLabel}>{formatStatus("OFFLINE")}</p>
                                <p className={styles.statValue} style={{ color: "#F87171" }}>{offlineCount}</p>
                            </div>
                            <div className={styles.statIconBox} style={{ color: "#F87171", background: "rgba(248,113,113,0.12)" }}><WifiOff size={18} /></div>
                        </div>
                    </div>
                </div>

                {machinesApiError && (
                    <div role="alert" style={{ color: "#FCA5A5", padding: "0.75rem", background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.3)", borderRadius: "10px", marginBottom: "0.85rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                        <span>{lang === "en" ? "Unable to load machines:" : "Không tải được danh sách máy:"} {machinesApiError}</span>
                        <button type="button" onClick={() => void loadAndReconcileFleet()} className={styles.secondaryGoldBtn}>
                            <RefreshCw size={13} /> {lang === "en" ? "Retry" : "Thử lại"}
                        </button>
                    </div>
                )}
                {isLoadingMachines && (
                    <p role="status" style={{ color: "#CBD5E1", padding: "0.75rem" }}>
                        {lang === "en" ? "Loading machines…" : "Đang tải danh sách máy…"}
                    </p>
                )}

                {/* BỘ LỌC */}
                <div className={styles.filterBar}>
                    <div className={styles.searchWrapper}>
                        <Search className={styles.searchIcon} />
                        <input
                            type="text"
                            placeholder={lang === "en" ? "Search station code, serial, location, brand..." : "Tìm mã trạm, serial, địa điểm, thương hiệu..."}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className={styles.searchInput}
                        />
                        {searchQuery && <button type="button" onClick={() => setSearchQuery("")} className={styles.clearSearchBtn}><X size={14} /></button>}
                    </div>

                    <div className={styles.pillGroup}>
                        {(["ALL", "ONLINE", "MAINTENANCE", "OFFLINE"] as const).map((st) => (
                            <button key={st} type="button" onClick={() => setStatusFilter(st)} className={`${styles.filterPillBtn} ${statusFilter === st ? styles.filterPillBtnActive : ""}`}>
                                {st === "ALL" ? (lang === "en" ? "All" : "Tất cả") : formatStatus(st)}
                            </button>
                        ))}
                    </div>

                    {!lockedBrandScope && (
                        <div className={styles.customDropdownWrap} ref={brandDropdownRef}>
                            <button type="button" onClick={() => setIsBrandMenuOpen((p) => !p)} className={styles.customDropdownTrigger}>
                                <SlidersHorizontal size={13} color="#D4AF37" />
                                <span>{brandFilter === "ALL" ? (lang === "en" ? "All Brands" : "Tất cả thương hiệu") : brandFilter}</span>
                                <ChevronDown size={13} color="#D4AF37" />
                            </button>
                            {isBrandMenuOpen && (
                                <div className={styles.customDropdownMenu}>
                                    <button type="button" onClick={() => { setBrandFilter("ALL"); setIsBrandMenuOpen(false); }} className={`${styles.customDropdownItem} ${brandFilter === "ALL" ? styles.customDropdownItemActive : ""}`}>
                                        <span>{lang === "en" ? "All Brands" : "Tất cả thương hiệu"}</span>
                                        {brandFilter === "ALL" && <Check size={13} color="#D4AF37" />}
                                    </button>
                                    {uniqueBrands.map((b) => (
                                        <button key={b} type="button" onClick={() => { setBrandFilter(b); setIsBrandMenuOpen(false); }} className={`${styles.customDropdownItem} ${brandFilter === b ? styles.customDropdownItemActive : ""}`}>
                                            <span>{b}</span>
                                            {brandFilter === b && <Check size={13} color="#D4AF37" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className={styles.viewToggleGroup}>
                        <button type="button" onClick={() => setViewMode("cards")} className={`${styles.viewToggleBtn} ${viewMode === "cards" ? styles.viewToggleBtnActive : ""}`}><LayoutGrid size={14} /><span>{lang === "en" ? "Cards" : "Thẻ"}</span></button>
                        <button type="button" onClick={() => setViewMode("list")} className={`${styles.viewToggleBtn} ${viewMode === "list" ? styles.viewToggleBtnActive : ""}`}><ListIcon size={14} /><span>{lang === "en" ? "List" : "Bảng"}</span></button>
                        <button type="button" onClick={() => setViewMode("map")} className={`${styles.viewToggleBtn} ${viewMode === "map" ? styles.viewToggleBtnActive : ""}`}><MapIcon size={14} /><span>{lang === "en" ? "Map" : "Bản đồ"}</span></button>
                    </div>
                </div>

                {/* BẢN ĐỒ VỆ TINH */}
                {viewMode === "map" && (() => {
                    const activeMapMachine = filteredMachines.find((m) => m.id === mapFocusedId) || filteredMachines[0] || machines[0];
                    const numericZoom = Math.min(20, Math.max(6, Math.round(16 * mapZoom)));
                    const mapSrc = activeMapMachine?.coordinates
                        ? `https://maps.google.com/maps?q=${activeMapMachine.coordinates.lat},${activeMapMachine.coordinates.lng}&t=h&z=${numericZoom}&ie=UTF8&iwloc=&output=embed`
                        : `https://maps.google.com/maps?q=${encodeURIComponent(activeMapMachine?.locationName && activeMapMachine.locationName !== "—" ? activeMapMachine.locationName : "Ho Chi Minh City")}&t=h&z=${numericZoom}&ie=UTF8&iwloc=&output=embed`;

                    return (
                        <div className={styles.mapCanvasCard}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem", flexWrap: "wrap", gap: "0.5rem" }}>
                                <strong>{activeMapMachine?.code} — {activeMapMachine?.locationName}</strong>
                                <div style={{ display: "flex", gap: "0.45rem" }}>
                                    <button type="button" onClick={() => setMapZoom((z) => Math.min(1.25, +(z + 0.1).toFixed(2)))} className={styles.secondaryGoldBtn}><ZoomIn size={14} /></button>
                                    <button type="button" onClick={() => setMapZoom((z) => Math.max(0.65, +(z - 0.1).toFixed(2)))} className={styles.secondaryGoldBtn}><ZoomOut size={14} /></button>
                                </div>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: "0.9rem", minHeight: "420px" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", maxHeight: "420px", overflowY: "auto" }}>
                                    {filteredMachines.map((m) => (
                                        <div key={m.id} onClick={() => setMapFocusedId(m.id)} style={{ padding: "0.7rem 0.85rem", borderRadius: "10px", background: activeMapMachine?.id === m.id ? "rgba(212,175,55,0.16)" : "#0B0D14", border: activeMapMachine?.id === m.id ? "1px solid #D4AF37" : "1px solid rgba(255,255,255,0.1)", cursor: "pointer" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 700 }}>
                                                <span>{m.code}</span>
                                                <span style={{ fontSize: "0.72rem", color: m.status === "ONLINE" ? "#34D399" : m.status === "MAINTENANCE" ? "#FBBF24" : "#F87171" }}>{formatStatus(m.status)}</span>
                                            </div>
                                            <div style={{ fontSize: "0.76rem", color: "#CBD5E1" }}>{m.locationName}</div>
                                            {!m.coordinates && <div style={{ fontSize: "0.7rem", color: "#FBBF24", marginTop: "2px" }}>{lang === "en" ? "Address fallback (no GPS)" : "Hiển thị theo địa điểm (chưa có GPS)"}</div>}
                                        </div>
                                    ))}
                                </div>
                                <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid rgba(255,255,255,0.12)", minHeight: "420px" }}>
                                    <iframe key={`${activeMapMachine?.id}-${numericZoom}`} title={activeMapMachine?.code} src={mapSrc} width="100%" height="100%" style={{ border: 0, minHeight: "420px" }} loading="lazy" />
                                </div>
                            </div>
                        </div>
                    );
                })()}

                {/* DANH SÁCH / THẺ */}
                {viewMode === "list" ? (
                    <div style={{ background: "#121622", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "14px", padding: "0.85rem 1.1rem", overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                            <thead>
                            <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.12)", fontSize: "0.76rem", color: "#CBD5E1" }}>
                                <th style={{ padding: "0.7rem" }}>{lang === "en" ? "Station" : "Mã trạm"}</th>
                                <th style={{ padding: "0.7rem" }}>{lang === "en" ? "Location" : "Địa điểm"}</th>
                                <th style={{ padding: "0.7rem" }}>{lang === "en" ? "Slots" : "Khoang"}</th>
                                <th style={{ padding: "0.7rem" }}>Firmware</th>
                                <th style={{ padding: "0.7rem" }}>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                <th style={{ padding: "0.7rem", textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {filteredMachines.map((m) => (
                                <tr key={m.id} onClick={() => setSelectedMachineId(m.id)} style={{ borderBottom: "1px solid rgba(255,255,255,0.06)", cursor: "pointer" }}>
                                    <td style={{ padding: "0.75rem", fontWeight: 700 }}>{m.code}<div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>{m.brand}</div></td>
                                    <td style={{ padding: "0.75rem" }}>{m.locationName}<div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{m.serialNumber}</div></td>
                                    <td style={{ padding: "0.75rem", fontWeight: 700, color: m.activeSlots && m.activeSlots > 0 ? "#34D399" : "#94A3B8" }}>
                                        {m.activeSlots === null ? "—" : `${m.activeSlots}/${m.totalSlots}`}
                                    </td>
                                    <td style={{ padding: "0.75rem", fontSize: "0.8rem" }}>{m.firmwareVersion}</td>
                                    <td style={{ padding: "0.75rem" }}>{renderStatusBadge(m.status)}</td>
                                    <td style={{ padding: "0.75rem", textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                                        <Link href={`/machines/${encodeURIComponent(m.id)}`} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.65rem", fontSize: "0.76rem" }}>
                                            {lang === "en" ? "Details" : "Chi tiết"}
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className={styles.machinesGrid}>
                        {filteredMachines.map((machine) => (
                            <div key={machine.id} onClick={() => setSelectedMachineId(machine.id)} className={`${styles.machineCard} ${selectedMachine?.id === machine.id ? styles.machineCardSelected : ""}`}>
                                <div>
                                    <div className={styles.cardHeader}>
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", minWidth: 0 }}>
                                            <div className={styles.serverIconBox}><Server size={17} color="#D4AF37" /></div>
                                            <div style={{ minWidth: 0 }}>
                                                <h3 className={styles.machineCode}>{machine.code}</h3>
                                                <p className={styles.machineLocation}><MapPin size={12} color="#D4AF37" /><span>{machine.locationName}</span></p>
                                            </div>
                                        </div>
                                        {renderStatusBadge(machine.status)}
                                    </div>

                                    <div className={styles.infoBox}>
                                        <div className={styles.infoRow}>
                                            <span className={styles.infoLabel}>{lang === "en" ? "Ready Slots" : "Khoang sẵn sàng"}</span>
                                            <span className={styles.infoValue}>{machine.activeSlots === null ? "—" : `${machine.activeSlots}/${machine.totalSlots}`}</span>
                                        </div>
                                        <div className={styles.infoRow}>
                                            <span className={styles.infoLabel}>{lang === "en" ? "Firmware / Brand" : "Firmware / Thương hiệu"}</span>
                                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "0.78rem" }}><Clock size={12} color="#D4AF37" />{machine.firmwareVersion} • {machine.brand}</span>
                                        </div>
                                    </div>

                                    {machine.slots.length > 0 && (
                                        <div className={styles.slotMiniGrid}>
                                            {machine.slots.slice(0, 4).map((sl) => (
                                                <div key={sl.slotLabel} className={styles.slotMiniCard}>
                                                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem" }}>
                                                        <strong style={{ color: "#D4AF37" }}>{sl.slotLabel}</strong>
                                                        <strong style={{ color: sl.status === "ACTIVE" ? "#34D399" : "#94A3B8" }}>
                                                            {sl.pricePerSpray ? `${sl.pricePerSpray.toLocaleString("vi-VN")}đ` : "—"}
                                                        </strong>
                                                    </div>
                                                    <div style={{ fontSize: "0.78rem", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sl.fragranceName}</div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className={styles.cardActionRow} onClick={(e) => e.stopPropagation()}>
                                    <Link href={`/machines/${encodeURIComponent(machine.id)}`} className={styles.detailLink}>
                                        <span>{lang === "en" ? "Machine Details" : "Chi tiết máy"}</span>
                                        <ExternalLink size={14} />
                                    </Link>
                                    <Link href={`/kiosk/${encodeURIComponent(machine.code)}`} className={styles.secondaryGoldBtn} style={{ padding: "0.62rem 0.75rem" }} title="Kiosk">
                                        <Smartphone size={14} color="#34D399" />
                                    </Link>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* MODAL CHI TIẾT 4 KHOANG & THAO TÁC THEO VAI TRÒ */}
            {selectedMachine && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedMachineId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeader}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                                <div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                        <strong style={{ color: "#D4AF37" }}>{selectedMachine.code}</strong>
                                        {renderStatusBadge(selectedMachine.status)}
                                    </div>
                                    <h2 style={{ margin: "0.15rem 0 0 0", fontSize: "1.2rem", fontWeight: 700 }}>{selectedMachine.locationName}</h2>
                                    <div style={{ fontSize: "0.78rem", color: "#94A3B8" }}>{selectedMachine.serialNumber} • {selectedMachine.brand} • {selectedMachine.firmwareVersion}</div>
                                </div>
                                <div style={{ display: "flex", gap: "0.45rem" }}>
                                    <Link href={`/machines/${encodeURIComponent(selectedMachine.id)}`} className={styles.primaryGoldBtn}>
                                        <Terminal size={14} />
                                        <span>{lang === "en" ? "Full Console" : "Mở chi tiết"}</span>
                                    </Link>
                                    <button type="button" onClick={() => setSelectedMachineId(null)} className={styles.secondaryGoldBtn} style={{ padding: "0.45rem 0.6rem" }}><X size={16} /></button>
                                </div>
                            </div>
                        </div>

                        <div className={styles.drawerBody}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0.85rem", marginBottom: "1rem" }}>
                                {selectedMachine.slots.map((sl, idx) => (
                                    <div key={sl.slotLabel} className={styles.slotMiniCard} style={{ padding: "0.8rem" }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.76rem" }}>
                                            <strong style={{ color: "#D4AF37" }}>{sl.slotLabel} • {sl.brand}</strong>
                                            <strong style={{ color: sl.status === "ACTIVE" ? "#34D399" : "#F87171" }}>
                                                {sl.pricePerSpray ? `${sl.pricePerSpray.toLocaleString("vi-VN")} VND` : "—"}
                                            </strong>
                                        </div>
                                        <div style={{ fontWeight: 700, margin: "0.25rem 0 0.5rem 0" }}>{sl.fragranceName}</div>
                                        <div style={{ display: "flex", gap: "0.45rem" }}>
                                            {canDiagnosticSpray && (
                                                <button type="button" onClick={() => handleDiagnosticSpray(selectedMachine, idx)} className={styles.secondaryGoldBtn} style={{ flex: 1, padding: "0.35rem 0.5rem", fontSize: "0.74rem" }}>
                                                    <Zap size={12} color="#D4AF37" />
                                                    <span>{lang === "en" ? "Diagnostic Spray" : "Xịt chẩn đoán"}</span>
                                                </button>
                                            )}
                                            {canRefillSlot && (
                                                <button type="button" onClick={() => handleRefillSlot(selectedMachine, idx)} className={styles.secondaryGoldBtn} style={{ flex: 1, padding: "0.35rem 0.5rem", fontSize: "0.74rem", color: "#34D399" }}>
                                                    <Droplets size={12} color="#34D399" />
                                                    <span>{lang === "en" ? "Refill 100%" : "Nạp 100%"}</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
                                {canControlPowerOrOta && (
                                    <>
                                        <button type="button" onClick={() => handleTogglePower(selectedMachine)} className={styles.secondaryGoldBtn} style={{ color: selectedMachine.status === "OFFLINE" ? "#34D399" : "#F87171" }}>
                                            <Power size={14} />
                                            <span>{selectedMachine.status === "OFFLINE" ? (lang === "en" ? "Restore Online" : "Khôi phục kết nối") : (lang === "en" ? "Set Offline" : "Ngắt kết nối")}</span>
                                        </button>
                                        <button type="button" onClick={() => handleOtaSync(selectedMachine)} className={styles.secondaryGoldBtn}>
                                            <RefreshCw size={14} color="#D4AF37" />
                                            <span>{lang === "en" ? "Push OTA Config" : "Gửi cấu hình OTA"}</span>
                                        </button>
                                    </>
                                )}
                                {canToggleMaintenance && (
                                    <button type="button" onClick={() => handleToggleMaintenance(selectedMachine)} className={styles.secondaryGoldBtn} style={{ color: "#FBBF24" }}>
                                        <Wrench size={14} />
                                        <span>{selectedMachine.status === "MAINTENANCE" ? (lang === "en" ? "Exit Maintenance" : "Thoát bảo trì") : (lang === "en" ? "Maintenance Mode" : "Chế độ bảo trì")}</span>
                                    </button>
                                )}
                                {canRefillSlot && (
                                    <button type="button" onClick={() => handleRefillSlot(selectedMachine)} className={styles.primaryGoldBtn}>
                                        <Droplets size={14} />
                                        <span>{lang === "en" ? "Refill All 4 Slots" : "Nạp đầy cả 4 khoang"}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL THÊM TRẠM */}
            {isAddMachineOpen && canProvisionMachine && (
                <div className={styles.modalOverlay} onClick={() => setIsAddMachineOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>{lang === "en" ? "Add Station" : "Thêm trạm Kiosk mới"}</h3>
                            <button type="button" onClick={() => setIsAddMachineOpen(false)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}><X size={15} /></button>
                        </div>
                        {formError && <div style={{ padding: "0.65rem", borderRadius: "8px", background: "rgba(248,113,113,0.14)", color: "#F87171", fontSize: "0.82rem", marginBottom: "0.85rem" }}>{formError}</div>}
                        <form onSubmit={handleCreateMachineSubmit}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Station Code *" : "Mã trạm *"}</label>
                                    <input type="text" required value={newMachineCode} onChange={(e) => setNewMachineCode(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>Serial *</label>
                                    <input type="text" required value={newMachineSerial} onChange={(e) => setNewMachineSerial(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                </div>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Brand *" : "Thương hiệu *"}</label>
                                    <input type="text" required value={newMachineBrand} onChange={(e) => setNewMachineBrand(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Location *" : "Địa điểm *"}</label>
                                    <input type="text" required value={newMachineLocation} onChange={(e) => setNewMachineLocation(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                </div>
                            </div>
                            <div style={{ marginBottom: "1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Address *" : "Địa chỉ *"}</label>
                                <input type="text" required value={newMachineAddress} onChange={(e) => setNewMachineAddress(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsAddMachineOpen(false)} className={styles.secondaryGoldBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                                <button type="submit" className={styles.primaryGoldBtn}>{lang === "en" ? "Create" : "Tạo mới"}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {toastMessage && (
                <div className={styles.toastBanner}>
                    <CheckCircle2 size={16} color="#34D399" />
                    <span>{toastMessage}</span>
                </div>
            )}
        </div>
    );
}
