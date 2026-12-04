// noinspection SpellCheckingInspection
"use client";

import React, { useMemo, useState, useEffect, useCallback } from "react";
import styles from "./refill.module.css";
import {
    Search,
    Plus,
    RefreshCw,
    CheckCircle2,
    AlertTriangle,
    Wrench,
    PackageCheck,
    History,
    UserCheck,
    X,
    Play,
    ShieldAlert,
    Globe,
    Cpu,
    ArrowUpRight,
    Droplets,
    Trash2,
    ArrowLeftRight,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import LuxurySelect from "@/components/ui/LuxurySelect";
import {
    BottleStatus,
    InventoryBottle,
    InventoryMovement,
    beginSlotService,
    getInventoryBottles,
    getInventoryMovements,
    installInventoryBottle,
    refillInventoryBottle,
    removeInventoryBottle,
    replaceInventoryBottle,
} from "@/lib/inventory-api";
import {
    MachineResponse,
    MachineSlotResponse,
    getMachineSlots,
    getMachines,
} from "@/lib/machines-api";
import { ProductResponse, getProducts } from "@/lib/products-api";

type DrawerTabType = "overview" | "operations" | "history";
type SlotHealthFilter = "ALL" | "LOW" | "INSTALLED" | "NO_BOTTLE";

interface SlotWorkbenchRow {
    slotId: number;
    slotNumber: number | null;
    machineId: number | null;
    machineCode: string;
    locationName: string;
    productId: number | null;
    productName: string;
    brandName: string;
    slotStatus: string;
    lowStockThreshold: number;
    bottle: InventoryBottle | null;
    pct: number;
    isLow: boolean;
}

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";
const MACHINE_LOOKUP_ROLES: InternalRole[] = ["PSA", "BA", "OM"];

function formatDateTime(value: string | null, lang: "en" | "vi"): string {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleString(lang === "en" ? "en-US" : "vi-VN");
}

export default function RefillReplacementPage(): React.ReactElement {
    const router = useRouter();

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [machines, setMachines] = useState<MachineResponse[]>([]);
    const [slots, setSlots] = useState<MachineSlotResponse[]>([]);
    const [bottles, setBottles] = useState<InventoryBottle[]>([]);
    const [movements, setMovements] = useState<InventoryMovement[]>([]);
    const [products, setProducts] = useState<ProductResponse[]>([]);

    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [apiError, setApiError] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState<string>("");
    const [machineFilter, setMachineFilter] = useState<string>("ALL");
    const [statusFilter, setStatusFilter] = useState<SlotHealthFilter>("ALL");

    const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
    const [drawerTab, setDrawerTab] = useState<DrawerTabType>("overview");
    const [preparedSlotId, setPreparedSlotId] = useState<number | null>(null);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Operation form states inside Drawer
    const [refillQtyMl, setRefillQtyMl] = useState<number>(50);
    const [refillReason, setRefillReason] = useState<string>("");
    const [selectedIncomingBottleId, setSelectedIncomingBottleId] = useState<string>("");
    const [incomingInitialMl, setIncomingInitialMl] = useState<number>(100);
    const [drawerError, setDrawerError] = useState<string>("");

    // Direct Slot Service Modal (for IS manual slot ID or quick machine/slot jump)
    const [isDirectModalOpen, setIsDirectModalOpen] = useState<boolean>(false);
    const [manualSlotInput, setManualSlotInput] = useState<string>("");

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canLookupMachines = MACHINE_LOOKUP_ROLES.includes(currentRole);
    const canOperateService =
        currentRole === "IS" ||
        currentRole === "OM" ||
        currentRole === "PSA" ||
        currentRole === "BA";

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

    const fetchRefillData = useCallback(async (activeRole: InternalRole, silent = false) => {
        if (!silent) setLoading(true);
        setApiError(null);

        const canFetchMachines = MACHINE_LOOKUP_ROLES.includes(activeRole);
        const [bottlesRes, movementsRes, productsRes, machinesRes] = await Promise.allSettled([
            getInventoryBottles(),
            getInventoryMovements(),
            getProducts(),
            canFetchMachines ? getMachines() : Promise.resolve<MachineResponse[]>([]),
        ]);

        const errors: string[] = [];
        if (bottlesRes.status === "fulfilled") {
            setBottles(bottlesRes.value);
        } else {
            errors.push(bottlesRes.reason instanceof Error ? bottlesRes.reason.message : "Failed to load bottles");
        }
        if (movementsRes.status === "fulfilled") {
            setMovements(movementsRes.value);
        }
        if (productsRes.status === "fulfilled") {
            setProducts(productsRes.value);
        }

        if (machinesRes.status === "fulfilled") {
            const loadedMachines = machinesRes.value;
            setMachines(loadedMachines);
            if (loadedMachines.length > 0) {
                const slotResults = await Promise.allSettled(
                    loadedMachines.map((m) => getMachineSlots(m.id))
                );
                const allSlots: MachineSlotResponse[] = [];
                slotResults.forEach((res) => {
                    if (res.status === "fulfilled") {
                        allSlots.push(...res.value);
                    }
                });
                setSlots(allSlots);
            } else {
                setSlots([]);
            }
        } else {
            setMachines([]);
            setSlots([]);
        }

        if (errors.length > 0) {
            setApiError(errors[0]);
        }
        if (!silent) setLoading(false);
    }, []);

    useEffect(() => {
        const activeRole = loadSessionContext();
        void fetchRefillData(activeRole, false);
    }, [loadSessionContext, fetchRefillData]);

    const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const machineMap = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines]);

    const bottleBySlotId = useMemo(() => {
        const map = new Map<number, InventoryBottle>();
        bottles.forEach((b) => {
            if (b.slotId !== null) {
                map.set(b.slotId, b);
            }
        });
        return map;
    }, [bottles]);

    // Build unified workbench rows: from real machine slots if available, plus any installed bottles whose slot isn't in slots[]
    const workbenchRows = useMemo<SlotWorkbenchRow[]>(() => {
        const rows: SlotWorkbenchRow[] = [];
        const coveredSlotIds = new Set<number>();

        slots.forEach((slot) => {
            coveredSlotIds.add(slot.id);
            const machine = machineMap.get(slot.machineId);
            const bottle = bottleBySlotId.get(slot.id) || null;
            const product =
                (slot.productId !== null ? productMap.get(slot.productId) : undefined) ||
                (bottle ? productMap.get(bottle.productId) : undefined);
            const cap = Math.max(1, bottle?.initialQuantityMl || 100);
            const rem = bottle?.remainingQuantityMl ?? 0;
            const pct = bottle ? Math.max(0, Math.min(100, Math.round((rem / cap) * 100))) : 0;
            const threshold = slot.lowStockThreshold || 15;
            const isLow =
                !bottle ||
                bottle.status === "NEARLY_EMPTY" ||
                bottle.status === "EMPTY" ||
                rem <= threshold;

            rows.push({
                slotId: slot.id,
                slotNumber: slot.slotNumber,
                machineId: slot.machineId,
                machineCode: machine?.deviceIdentity || `Machine #${slot.machineId}`,
                locationName: machine?.locationName || "—",
                productId: slot.productId ?? bottle?.productId ?? null,
                productName: slot.productName || product?.name || (lang === "en" ? "Unassigned Slot" : "Chưa gán sản phẩm"),
                brandName: product?.brandName || machine?.brandName || "ScentStation",
                slotStatus: slot.status,
                lowStockThreshold: threshold,
                bottle,
                pct,
                isLow,
            });
        });

        // Fallback rows for IS role (when /api/machines is not accessible) or any installed bottle
        bottles.forEach((bottle) => {
            if (bottle.slotId !== null && !coveredSlotIds.has(bottle.slotId)) {
                coveredSlotIds.add(bottle.slotId);
                const product = productMap.get(bottle.productId);
                const cap = Math.max(1, bottle.initialQuantityMl || 100);
                const pct = Math.max(0, Math.min(100, Math.round((bottle.remainingQuantityMl / cap) * 100)));
                const isLow =
                    bottle.status === "NEARLY_EMPTY" ||
                    bottle.status === "EMPTY" ||
                    bottle.remainingQuantityMl <= 15;

                rows.push({
                    slotId: bottle.slotId,
                    slotNumber: null,
                    machineId: bottle.machineId,
                    machineCode: bottle.machineId !== null ? `Machine #${bottle.machineId}` : "Kiosk",
                    locationName: `Slot ID #${bottle.slotId}`,
                    productId: bottle.productId,
                    productName: product?.name || `Product #${bottle.productId}`,
                    brandName: product?.brandName || "ScentStation",
                    slotStatus: bottle.status,
                    lowStockThreshold: 15,
                    bottle,
                    pct,
                    isLow,
                });
            }
        });

        return rows;
    }, [slots, bottles, machineMap, bottleBySlotId, productMap, lang]);

    // Selected row (or synthetic row if opened via manual Slot ID)
    const selectedRow = useMemo<SlotWorkbenchRow | null>(() => {
        if (selectedSlotId === null) return null;
        const found = workbenchRows.find((r) => r.slotId === selectedSlotId);
        if (found) return found;
        const bottle = bottleBySlotId.get(selectedSlotId) || null;
        const product = bottle ? productMap.get(bottle.productId) : undefined;
        const cap = Math.max(1, bottle?.initialQuantityMl || 100);
        const pct = bottle ? Math.max(0, Math.min(100, Math.round((bottle.remainingQuantityMl / cap) * 100))) : 0;
        return {
            slotId: selectedSlotId,
            slotNumber: null,
            machineId: bottle?.machineId ?? null,
            machineCode: bottle?.machineId ? `Machine #${bottle.machineId}` : `Slot #${selectedSlotId}`,
            locationName: "Manual Slot Lookup",
            productId: bottle?.productId ?? null,
            productName: product?.name || (lang === "en" ? "Direct Slot" : "Khoang máy trực tiếp"),
            brandName: product?.brandName || "ScentStation",
            slotStatus: bottle?.status || "AVAILABLE",
            lowStockThreshold: 15,
            bottle,
            pct,
            isLow: !bottle || bottle.remainingQuantityMl <= 15,
        };
    }, [selectedSlotId, workbenchRows, bottleBySlotId, productMap, lang]);

    const availableWarehouseBottles = useMemo(() => {
        return bottles.filter(
            (b) =>
                b.status === "AVAILABLE" &&
                b.slotId === null &&
                (!selectedRow?.productId || b.productId === selectedRow.productId)
        );
    }, [bottles, selectedRow]);

    const allAvailableBottlesCount = useMemo(
        () => bottles.filter((b) => b.status === "AVAILABLE" && b.slotId === null).length,
        [bottles]
    );

    const selectedRowMovements = useMemo(() => {
        if (!selectedRow) return [];
        return movements.filter(
            (m) =>
                m.slotId === selectedRow.slotId ||
                (selectedRow.bottle !== null && m.bottleId === selectedRow.bottle.id)
        );
    }, [movements, selectedRow]);

    const filteredRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return workbenchRows.filter((row) => {
            const matchSearch =
                !q ||
                String(row.slotId).includes(q) ||
                row.machineCode.toLowerCase().includes(q) ||
                row.locationName.toLowerCase().includes(q) ||
                row.productName.toLowerCase().includes(q) ||
                row.brandName.toLowerCase().includes(q) ||
                (row.bottle?.bottleCode || "").toLowerCase().includes(q);
            const matchMachine = machineFilter === "ALL" || String(row.machineId) === machineFilter;
            const matchStatus =
                statusFilter === "ALL" ||
                (statusFilter === "LOW" && row.isLow) ||
                (statusFilter === "INSTALLED" && row.bottle !== null && !row.isLow) ||
                (statusFilter === "NO_BOTTLE" && row.bottle === null);
            return matchSearch && matchMachine && matchStatus;
        });
    }, [workbenchRows, searchQuery, machineFilter, statusFilter]);

    const overviewCounts = useMemo(
        () => ({
            totalSlots: workbenchRows.length,
            lowSlots: workbenchRows.filter((r) => r.isLow).length,
            healthySlots: workbenchRows.filter((r) => r.bottle !== null && !r.isLow).length,
            warehouseAvailable: allAvailableBottlesCount,
            recentMovements: movements.length,
        }),
        [workbenchRows, allAvailableBottlesCount, movements.length]
    );

    const openSlotDrawer = (slotId: number) => {
        setSelectedSlotId(slotId);
        setDrawerTab("overview");
        setDrawerError("");
        setRefillReason("");
        setSelectedIncomingBottleId("");
        const current = bottleBySlotId.get(slotId);
        if (current) {
            const missing = Math.max(1, Math.round(current.initialQuantityMl - current.remainingQuantityMl));
            setRefillQtyMl(missing);
        } else {
            setRefillQtyMl(50);
        }
    };

    const runServiceAction = async (
        action: () => Promise<unknown>,
        successMsg: string,
        keepPrepared = false
    ) => {
        setSaving(true);
        setDrawerError("");
        try {
            await action();
            if (!keepPrepared) {
                setPreparedSlotId(null);
            }
            showToast(successMsg);
            await fetchRefillData(currentRole, true);
        } catch (err) {
            setDrawerError(err instanceof Error ? err.message : lang === "en" ? "Operation failed." : "Thao tác thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleBeginService = (slotId: number) => {
        void runServiceAction(
            async () => {
                await beginSlotService(slotId);
                setPreparedSlotId(slotId);
            },
            lang === "en"
                ? `Slot #${slotId} entered service mode.`
                : `Khoang #${slotId} đã bật chế độ bảo trì.`,
            true
        );
    };

    const handleRefillSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRow) return;
        if (preparedSlotId !== selectedRow.slotId) {
            setDrawerError(lang === "en" ? "Begin service mode for this slot first." : "Vui lòng bật chế độ bảo trì khoang trước.");
            return;
        }
        if (refillQtyMl <= 0) {
            setDrawerError(lang === "en" ? "Refill quantity must be > 0." : "Lượng nạp phải lớn hơn 0 ml.");
            return;
        }
        void runServiceAction(
            () =>
                refillInventoryBottle(selectedRow.slotId, {
                    quantityMl: Number(refillQtyMl),
                    reason: refillReason.trim() || (lang === "en" ? "Slot refill operation" : "Nạp bổ sung nước hoa"),
                }),
            lang === "en"
                ? `Refilled slot #${selectedRow.slotId} (+${refillQtyMl}ml).`
                : `Đã nạp thêm ${refillQtyMl}ml vào khoang #${selectedRow.slotId}.`
        );
    };

    const handleInstallOrReplaceSubmit = (e: React.FormEvent, isReplace: boolean) => {
        e.preventDefault();
        if (!selectedRow) return;
        if (preparedSlotId !== selectedRow.slotId) {
            setDrawerError(lang === "en" ? "Begin service mode for this slot first." : "Vui lòng bật chế độ bảo trì khoang trước.");
            return;
        }
        const incoming = availableWarehouseBottles.find((b) => String(b.id) === selectedIncomingBottleId);
        if (!incoming) {
            setDrawerError(lang === "en" ? "Select an available bottle from warehouse." : "Vui lòng chọn chai sẵn có trong kho.");
            return;
        }
        const req = {
            bottleId: incoming.id,
            initialQuantityMl: Number(incomingInitialMl),
        };
        void runServiceAction(
            () =>
                isReplace
                    ? replaceInventoryBottle(selectedRow.slotId, req)
                    : installInventoryBottle(selectedRow.slotId, req),
            isReplace
                ? lang === "en"
                    ? `Replaced bottle in slot #${selectedRow.slotId} with ${incoming.bottleCode}.`
                    : `Đã thay chai ${incoming.bottleCode} vào khoang #${selectedRow.slotId}.`
                : lang === "en"
                    ? `Installed bottle ${incoming.bottleCode} into slot #${selectedRow.slotId}.`
                    : `Đã lắp chai ${incoming.bottleCode} vào khoang #${selectedRow.slotId}.`
        );
    };

    const handleRemoveBottle = () => {
        if (!selectedRow) return;
        if (preparedSlotId !== selectedRow.slotId) {
            setDrawerError(lang === "en" ? "Begin service mode for this slot first." : "Vui lòng bật chế độ bảo trì khoang trước.");
            return;
        }
        void runServiceAction(
            () => removeInventoryBottle(selectedRow.slotId),
            lang === "en"
                ? `Removed bottle from slot #${selectedRow.slotId}.`
                : `Đã tháo chai khỏi khoang #${selectedRow.slotId}.`
        );
    };

    const handleOpenManualSlot = (e: React.FormEvent) => {
        e.preventDefault();
        const idNum = Number(manualSlotInput);
        if (!Number.isSafeInteger(idNum) || idNum <= 0) return;
        setIsDirectModalOpen(false);
        openSlotDrawer(idNum);
    };

    const renderBottleBadge = (bottle: InventoryBottle | null) => {
        if (!bottle) {
            return (
                <span
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "0.22rem 0.6rem",
                        borderRadius: "99px",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        color: "#94A3B8",
                        border: "1px solid rgba(148,163,184,0.35)",
                        background: "rgba(148,163,184,0.12)",
                    }}
                >
                    {lang === "en" ? "No Bottle" : "Chưa lắp chai"}
                </span>
            );
        }
        const st: BottleStatus = bottle.status;
        const color =
            st === "INSTALLED" || st === "AVAILABLE"
                ? "#34D399"
                : st === "NEARLY_EMPTY"
                    ? "#FACC15"
                    : "#F87171";
        const labelMap: Record<BottleStatus, { en: string; vi: string }> = {
            INSTALLED: { en: "Installed", vi: "Đang lắp" },
            AVAILABLE: { en: "Available", vi: "Sẵn dùng" },
            NEARLY_EMPTY: { en: "Low Stock", vi: "Gần cạn" },
            EMPTY: { en: "Empty", vi: "Hết bình" },
            DAMAGED: { en: "Damaged", vi: "Hỏng" },
            EXPIRED: { en: "Expired", vi: "Hết hạn" },
        };
        return (
            <span
                style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "0.22rem 0.6rem",
                    borderRadius: "99px",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color,
                    border: `1px solid ${color}66`,
                    background: `${color}22`,
                    whiteSpace: "nowrap",
                }}
            >
                {(st === "EMPTY" || st === "DAMAGED" || st === "EXPIRED") && <AlertTriangle size={11} />}
                {st === "INSTALLED" && <CheckCircle2 size={11} />}
                {labelMap[st]?.[lang] || st}
            </span>
        );
    };

    const isSlotPrepared = selectedRow !== null && preparedSlotId === selectedRow.slotId;

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Refill & Replace" : "Nạp & Thay bình"}</h1>
                        <div className={styles.scopeBadge}>
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                        </div>
                    </div>

                    <div className={styles.headerActions}>
                        <button
                            type="button"
                            onClick={() => void fetchRefillData(currentRole, false)}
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

                        {canOperateService && (
                            <button
                                type="button"
                                onClick={() => {
                                    setManualSlotInput("");
                                    setIsDirectModalOpen(true);
                                }}
                                className={styles.primaryGoldBtn}
                            >
                                <Plus size={15} />
                                <span>{lang === "en" ? "Service Slot ID" : "Bảo trì theo mã khoang"}</span>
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

                {!canLookupMachines && currentRole === "IS" && (
                    <div
                        style={{
                            marginBottom: "0.9rem",
                            padding: "0.65rem 0.9rem",
                            borderRadius: "10px",
                            background: "rgba(212,175,55,0.1)",
                            border: "1px solid rgba(212,175,55,0.3)",
                            color: "#F5E6AD",
                            fontSize: "0.8rem",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                        }}
                    >
                        <ShieldAlert size={15} color="#D4AF37" />
                        <span>
                            {lang === "en"
                                ? "Showing installed bottles from inventory. Use 'Service Slot ID' to install into an empty slot."
                                : "Đang hiển thị các chai đã lắp từ kho. Dùng nút 'Bảo trì theo mã khoang' để lắp chai vào khoang trống."}
                        </span>
                    </div>
                )}

                {/* 5 KPI */}
                <div className={styles.kpiGrid5}>
                    {[
                        {
                            key: "ALL" as const,
                            label: lang === "en" ? "Active Slots" : "Tổng khoang máy",
                            val: overviewCounts.totalSlots,
                            color: "#FFFFFF",
                            clickable: true,
                        },
                        {
                            key: "LOW" as const,
                            label: lang === "en" ? "Needs Refill / Empty" : "Cần nạp / Trống",
                            val: overviewCounts.lowSlots,
                            color: "#F87171",
                            clickable: true,
                        },
                        {
                            key: "INSTALLED" as const,
                            label: lang === "en" ? "Healthy Installed" : "Đã lắp ổn định",
                            val: overviewCounts.healthySlots,
                            color: "#34D399",
                            clickable: true,
                        },
                        {
                            key: "NO_BOTTLE" as const,
                            label: lang === "en" ? "Available in WH" : "Chai sẵn trong kho",
                            val: overviewCounts.warehouseAvailable,
                            color: "#38BDF8",
                            clickable: false,
                        },
                        {
                            key: "ALL" as const,
                            label: lang === "en" ? "Movements Logged" : "Lịch sử biến động",
                            val: overviewCounts.recentMovements,
                            color: "#F5E6AD",
                            clickable: false,
                        },
                    ].map((c, idx) => (
                        <div
                            key={`${c.key}-${idx}`}
                            onClick={() => c.clickable && setStatusFilter(c.key)}
                            className={`${styles.kpiCard} ${c.clickable && statusFilter === c.key ? styles.kpiCardActive : ""}`}
                            style={{ cursor: c.clickable ? "pointer" : "default" }}
                        >
                            <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{c.label}</div>
                            <div style={{ fontSize: "1.45rem", fontWeight: 800, color: c.color, marginTop: "0.2rem" }}>
                                {c.val}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* BỘ LỌC */}
            <div className={styles.filterBar}>
                <div className={styles.searchWrapper}>
                    <Search className={styles.searchIcon} />
                    <input
                        type="text"
                        placeholder={
                            lang === "en"
                                ? "Search slot ID, station, product, bottle code..."
                                : "Tìm mã khoang, trạm, sản phẩm, mã chai..."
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

                {machines.length > 0 && (
                    <LuxurySelect
                        value={machineFilter}
                        onChange={setMachineFilter}
                        minWidth="200px"
                        options={[
                            { value: "ALL", label: lang === "en" ? "All Stations" : "Tất cả trạm máy" },
                            ...machines.map((m) => ({
                                value: String(m.id),
                                label: `${m.deviceIdentity}${m.locationName ? ` • ${m.locationName}` : ""}`,
                            })),
                        ]}
                    />
                )}

                <LuxurySelect
                    value={statusFilter}
                    onChange={(v) => setStatusFilter(v as SlotHealthFilter)}
                    minWidth="175px"
                    options={[
                        { value: "ALL", label: lang === "en" ? "All Slots" : "Mọi trạng thái" },
                        { value: "LOW", label: lang === "en" ? "Needs Refill / Empty" : "Cần nạp / Gần cạn" },
                        { value: "INSTALLED", label: lang === "en" ? "Healthy Installed" : "Đang hoạt động tốt" },
                        { value: "NO_BOTTLE", label: lang === "en" ? "Empty Slot (No Bottle)" : "Khoang chưa lắp chai" },
                    ]}
                />

                {(searchQuery || machineFilter !== "ALL" || statusFilter !== "ALL") && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery("");
                            setMachineFilter("ALL");
                            setStatusFilter("ALL");
                        }}
                        className={styles.secondaryGoldBtn}
                    >
                        <RefreshCw size={13} />
                        <span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                    </button>
                )}
            </div>

            {/* BẢNG KHOANG MÁY & CHAI */}
            <div className={styles.tableCard}>
                <div className={styles.tableScrollContainer}>
                    <table className={styles.table}>
                        <thead className={styles.tableHead}>
                            <tr>
                                <th>{lang === "en" ? "Slot" : "Khoang"}</th>
                                <th>{lang === "en" ? "Station" : "Trạm Kiosk"}</th>
                                <th>{lang === "en" ? "Product" : "Sản phẩm"}</th>
                                <th>{lang === "en" ? "Installed Bottle" : "Chai đang lắp"}</th>
                                <th>{lang === "en" ? "Level" : "Mức nước hoa"}</th>
                                <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                <th style={{ textAlign: "right" }}>{lang === "en" ? "Action" : "Thao tác"}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                        {lang === "en" ? "Loading slots & bottles..." : "Đang tải danh sách khoang máy & chai..."}
                                    </td>
                                </tr>
                            ) : filteredRows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                        {lang === "en"
                                            ? "No machine slots found. Use 'Service Slot ID' to service a slot directly."
                                            : "Chưa có khoang máy nào phù hợp. Dùng 'Bảo trì theo mã khoang' để thao tác trực tiếp."}
                                    </td>
                                </tr>
                            ) : (
                                filteredRows.map((row) => {
                                    const barColor =
                                        row.pct <= 15 ? "#F87171" : row.pct <= 35 ? "#FBBF24" : "#34D399";
                                    return (
                                        <tr
                                            key={row.slotId}
                                            onClick={() => openSlotDrawer(row.slotId)}
                                            className={`${styles.tableRow} ${selectedRow?.slotId === row.slotId ? styles.tableRowSelected : ""}`}
                                        >
                                            <td className={styles.tableCell} style={{ color: "#F5E6AD", fontWeight: 700 }}>
                                                {row.slotNumber !== null ? `Slot 0${row.slotNumber}` : `Slot #${row.slotId}`}
                                                <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>ID #{row.slotId}</div>
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>{row.machineCode}</strong>
                                                <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{row.locationName}</div>
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>{row.productName}</strong>
                                                <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>{row.brandName}</div>
                                            </td>
                                            <td className={styles.tableCell}>
                                                {row.bottle ? (
                                                    <>
                                                        <strong>{row.bottle.bottleCode}</strong>
                                                        <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
                                                            #{row.bottle.id}
                                                        </div>
                                                    </>
                                                ) : (
                                                    <span style={{ color: "#64748B" }}>—</span>
                                                )}
                                            </td>
                                            <td className={styles.tableCell}>
                                                {row.bottle ? (
                                                    <div>
                                                        <strong style={{ color: row.isLow ? "#F87171" : "#34D399" }}>
                                                            {row.bottle.remainingQuantityMl} / {row.bottle.initialQuantityMl} ml ({row.pct}%)
                                                        </strong>
                                                        <div
                                                            style={{
                                                                width: "110px",
                                                                height: "5px",
                                                                borderRadius: "99px",
                                                                background: "rgba(255,255,255,0.1)",
                                                                marginTop: "0.25rem",
                                                                overflow: "hidden",
                                                            }}
                                                        >
                                                            <div
                                                                style={{
                                                                    width: `${row.pct}%`,
                                                                    height: "100%",
                                                                    background: barColor,
                                                                    borderRadius: "99px",
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span style={{ color: "#94A3B8", fontSize: "0.8rem" }}>0 ml</span>
                                                )}
                                            </td>
                                            <td className={styles.tableCell}>{renderBottleBadge(row.bottle)}</td>
                                            <td
                                                className={styles.tableCell}
                                                style={{ textAlign: "right" }}
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => openSlotDrawer(row.slotId)}
                                                    className={styles.actionButton}
                                                    style={{ color: "#F5E6AD", padding: "0.38rem 0.7rem", fontSize: "0.76rem" }}
                                                >
                                                    <Wrench size={12} />
                                                    <span>{lang === "en" ? "Service" : "Nạp / Thay"}</span>
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* DRAWER BẢO TRÌ / NẠP / THAY BÌNH */}
            {selectedRow && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedSlotId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeader}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                                <div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                                        <strong style={{ color: "#D4AF37" }}>
                                            {selectedRow.slotNumber !== null
                                                ? `Slot 0${selectedRow.slotNumber} (ID #${selectedRow.slotId})`
                                                : `Slot #${selectedRow.slotId}`}
                                        </strong>
                                        {renderBottleBadge(selectedRow.bottle)}
                                        {isSlotPrepared && (
                                            <span
                                                style={{
                                                    padding: "0.18rem 0.55rem",
                                                    borderRadius: "99px",
                                                    fontSize: "0.7rem",
                                                    fontWeight: 700,
                                                    background: "rgba(56,189,248,0.16)",
                                                    color: "#38BDF8",
                                                    border: "1px solid rgba(56,189,248,0.4)",
                                                }}
                                            >
                                                {lang === "en" ? "Service Mode Active" : "Đang ở chế độ bảo trì"}
                                            </span>
                                        )}
                                    </div>
                                    <h2 style={{ margin: "0.15rem 0 0 0", fontSize: "1.2rem" }}>
                                        {selectedRow.brandName} — {selectedRow.productName}
                                    </h2>
                                    <div style={{ fontSize: "0.78rem", color: "#94A3B8" }}>
                                        {selectedRow.machineCode} • {selectedRow.locationName}
                                    </div>
                                </div>
                                <div style={{ display: "flex", gap: "0.45rem" }}>
                                    {canOperateService && !isSlotPrepared && (
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => handleBeginService(selectedRow.slotId)}
                                            className={styles.primaryGoldBtn}
                                        >
                                            <Play size={13} />
                                            <span>{lang === "en" ? "Begin Service" : "Bắt đầu bảo trì"}</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setSelectedSlotId(null)}
                                        className={styles.secondaryGoldBtn}
                                        style={{ padding: "0.45rem 0.6rem" }}
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className={styles.drawerTabsBar}>
                            {(
                                [
                                    { id: "overview", label: lang === "en" ? "Overview" : "Tổng quan", icon: UserCheck },
                                    { id: "operations", label: lang === "en" ? "Install / Refill / Replace" : "Nạp / Thay / Tháo chai", icon: Wrench },
                                    {
                                        id: "history",
                                        label: `${lang === "en" ? "Movements" : "Lịch sử"} (${selectedRowMovements.length})`,
                                        icon: History,
                                    },
                                ] as const
                            ).map((t) => {
                                const Icon = t.icon;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setDrawerTab(t.id)}
                                        className={`${styles.drawerTabBtn} ${drawerTab === t.id ? styles.drawerTabBtnActive : ""}`}
                                    >
                                        <Icon size={13} />
                                        <span>{t.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className={styles.drawerBody}>
                            {drawerError && (
                                <div
                                    style={{
                                        marginBottom: "0.85rem",
                                        padding: "0.7rem",
                                        borderRadius: "9px",
                                        background: "rgba(248,113,113,0.14)",
                                        border: "1px solid rgba(248,113,113,0.35)",
                                        color: "#FCA5A5",
                                        fontSize: "0.82rem",
                                    }}
                                >
                                    {drawerError}
                                </div>
                            )}

                            {drawerTab === "overview" && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    <div className={styles.glassCard}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                                            <strong style={{ color: "#D4AF37", fontSize: "0.84rem" }}>
                                                {lang === "en" ? "Slot & Bottle Status" : "Trạng thái khoang & chai hiện tại"}
                                            </strong>
                                            {selectedRow.machineId !== null && (
                                                <button
                                                    type="button"
                                                    onClick={() => router.push(`/machines/${selectedRow.machineId}`)}
                                                    className={styles.secondaryGoldBtn}
                                                    style={{ padding: "0.3rem 0.6rem", fontSize: "0.74rem" }}
                                                >
                                                    <Cpu size={12} color="#D4AF37" />
                                                    <span>{selectedRow.machineCode}</span>
                                                    <ArrowUpRight size={12} />
                                                </button>
                                            )}
                                        </div>

                                        {selectedRow.bottle ? (
                                            <div>
                                                <div style={{ fontSize: "0.86rem", color: "#E2E8F0", marginBottom: "0.5rem" }}>
                                                    <strong>{selectedRow.bottle.bottleCode}</strong> (#{selectedRow.bottle.id}) —{" "}
                                                    <strong style={{ color: selectedRow.isLow ? "#F87171" : "#34D399" }}>
                                                        {selectedRow.bottle.remainingQuantityMl} / {selectedRow.bottle.initialQuantityMl} ml ({selectedRow.pct}%)
                                                    </strong>
                                                </div>
                                                <div style={{ width: "100%", height: "8px", borderRadius: "99px", background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
                                                    <div
                                                        style={{
                                                            width: `${selectedRow.pct}%`,
                                                            height: "100%",
                                                            background: selectedRow.pct <= 15 ? "#F87171" : selectedRow.pct <= 35 ? "#FBBF24" : "#34D399",
                                                            borderRadius: "99px",
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ) : (
                                            <p style={{ margin: 0, fontSize: "0.84rem", color: "#94A3B8" }}>
                                                {lang === "en"
                                                    ? "No bottle is currently installed in this slot. Switch to the Operations tab to install an available bottle."
                                                    : "Khoang này hiện chưa lắp chai nước hoa. Chuyển sang tab 'Nạp / Thay / Tháo chai' để lắp chai mới từ kho."}
                                            </p>
                                        )}
                                    </div>

                                    <div className={styles.glassCard}>
                                        <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#F5E6AD", marginBottom: "0.45rem" }}>
                                            {lang === "en" ? "Step 1: Prepare Slot Service Mode" : "Bước 1: Kích hoạt chế độ bảo trì khoang"}
                                        </div>
                                        <p style={{ margin: "0 0 0.75rem 0", fontSize: "0.8rem", color: "#CBD5E1", lineHeight: 1.5 }}>
                                            {isSlotPrepared
                                                ? lang === "en"
                                                    ? `Slot #${selectedRow.slotId} is locked for service. You can now install, refill, replace, or remove the bottle.`
                                                    : `Khoang #${selectedRow.slotId} đã sẵn sàng bảo trì. Bạn có thể thực hiện nạp thêm, thay chai hoặc tháo chai.`
                                                : lang === "en"
                                                    ? "The backend requires entering service mode on the slot before executing any physical bottle operation."
                                                    : "Hệ thống yêu cầu bật chế độ bảo trì cho khoang máy trước khi thực hiện lắp, nạp, thay hoặc tháo chai."}
                                        </p>
                                        <div style={{ display: "flex", gap: "0.6rem" }}>
                                            <button
                                                type="button"
                                                disabled={saving || !canOperateService}
                                                onClick={() => handleBeginService(selectedRow.slotId)}
                                                className={styles.primaryGoldBtn}
                                            >
                                                <Play size={14} />
                                                <span>
                                                    {isSlotPrepared
                                                        ? lang === "en"
                                                            ? "✓ Service Mode Active"
                                                            : "✓ Đã bật chế độ bảo trì"
                                                        : lang === "en"
                                                            ? "Begin Service Mode"
                                                            : "Bật chế độ bảo trì"}
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDrawerTab("operations")}
                                                className={styles.secondaryGoldBtn}
                                            >
                                                <Wrench size={13} color="#D4AF37" />
                                                <span>{lang === "en" ? "Go to Operations" : "Tới thao tác chai"}</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {drawerTab === "operations" && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    {!isSlotPrepared && (
                                        <div
                                            style={{
                                                padding: "0.75rem",
                                                borderRadius: "10px",
                                                background: "rgba(251,191,36,0.12)",
                                                border: "1px solid rgba(251,191,36,0.4)",
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                gap: "0.75rem",
                                            }}
                                        >
                                            <span style={{ fontSize: "0.8rem", color: "#FBBF24" }}>
                                                {lang === "en"
                                                    ? "Prepare service mode before running physical actions."
                                                    : "Cần bật chế độ bảo trì khoang trước khi thao tác."}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={saving || !canOperateService}
                                                onClick={() => handleBeginService(selectedRow.slotId)}
                                                className={styles.primaryGoldBtn}
                                                style={{ padding: "0.38rem 0.75rem", fontSize: "0.76rem" }}
                                            >
                                                <Play size={12} />
                                                <span>{lang === "en" ? "Begin Service" : "Bật bảo trì"}</span>
                                            </button>
                                        </div>
                                    )}

                                    {selectedRow.bottle ? (
                                        <>
                                            {/* REFILL FORM */}
                                            <form onSubmit={handleRefillSubmit} className={styles.glassCard}>
                                                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#34D399", marginBottom: "0.6rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                                    <Droplets size={14} />
                                                    <span>{lang === "en" ? "Refill Installed Bottle" : "Nạp bổ sung dung dịch"}</span>
                                                </div>
                                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: "0.65rem", marginBottom: "0.75rem" }}>
                                                    <div>
                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#94A3B8", marginBottom: "0.25rem" }}>
                                                            {lang === "en" ? "Quantity (ml) *" : "Lượng nạp (ml) *"}
                                                        </label>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            required
                                                            value={refillQtyMl}
                                                            onChange={(e) => setRefillQtyMl(Number(e.target.value))}
                                                            className={styles.searchInput}
                                                            style={{ padding: "0.5rem 0.75rem" }}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#94A3B8", marginBottom: "0.25rem" }}>
                                                            {lang === "en" ? "Reason" : "Ghi chú / Lý do"}
                                                        </label>
                                                        <input
                                                            type="text"
                                                            maxLength={300}
                                                            value={refillReason}
                                                            onChange={(e) => setRefillReason(e.target.value)}
                                                            placeholder={lang === "en" ? "Routine refill..." : "Nạp bổ sung định kỳ..."}
                                                            className={styles.searchInput}
                                                            style={{ padding: "0.5rem 0.75rem" }}
                                                        />
                                                    </div>
                                                </div>
                                                <button
                                                    type="submit"
                                                    disabled={saving || !isSlotPrepared || !canOperateService}
                                                    className={styles.primaryGoldBtn}
                                                >
                                                    <Droplets size={14} />
                                                    <span>{lang === "en" ? "Confirm Refill" : "Xác nhận nạp thêm"}</span>
                                                </button>
                                            </form>

                                            {/* REPLACE FORM */}
                                            <form onSubmit={(e) => handleInstallOrReplaceSubmit(e, true)} className={styles.glassCard}>
                                                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#D4AF37", marginBottom: "0.6rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                                    <ArrowLeftRight size={14} />
                                                    <span>{lang === "en" ? "Replace with Available Bottle" : "Thay bằng chai mới từ kho"}</span>
                                                </div>
                                                <div style={{ display: "grid", gridTemplateColumns: "1.6fr 0.8fr", gap: "0.65rem", marginBottom: "0.75rem" }}>
                                                    <div>
                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#94A3B8", marginBottom: "0.25rem" }}>
                                                            {lang === "en" ? "Replacement Bottle *" : "Chai thay thế *"}
                                                        </label>
                                                        <LuxurySelect
                                                            width="100%"
                                                            value={selectedIncomingBottleId}
                                                            onChange={(val) => {
                                                                setSelectedIncomingBottleId(val);
                                                                const b = availableWarehouseBottles.find((x) => String(x.id) === val);
                                                                if (b) setIncomingInitialMl(b.remainingQuantityMl);
                                                            }}
                                                            placeholder={
                                                                availableWarehouseBottles.length === 0
                                                                    ? lang === "en"
                                                                        ? "No matching bottles in WH"
                                                                        : "Không có chai phù hợp trong kho"
                                                                    : lang === "en"
                                                                        ? "Select available bottle..."
                                                                        : "Chọn chai từ kho..."
                                                            }
                                                            options={availableWarehouseBottles.map((b) => ({
                                                                value: String(b.id),
                                                                label: `${b.bottleCode} • ${productMap.get(b.productId)?.name || `Product #${b.productId}`} (${b.remainingQuantityMl}ml)`,
                                                            }))}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label style={{ display: "block", fontSize: "0.75rem", color: "#94A3B8", marginBottom: "0.25rem" }}>
                                                            {lang === "en" ? "Initial (ml) *" : "Dung tích (ml) *"}
                                                        </label>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            required
                                                            value={incomingInitialMl}
                                                            onChange={(e) => setIncomingInitialMl(Number(e.target.value))}
                                                            className={styles.searchInput}
                                                            style={{ padding: "0.5rem 0.75rem" }}
                                                        />
                                                    </div>
                                                </div>
                                                <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                                                    <button
                                                        type="submit"
                                                        disabled={saving || !isSlotPrepared || !canOperateService || availableWarehouseBottles.length === 0}
                                                        className={styles.primaryGoldBtn}
                                                    >
                                                        <PackageCheck size={14} />
                                                        <span>{lang === "en" ? "Replace Bottle" : "Thay chai mới"}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={saving || !isSlotPrepared || !canOperateService}
                                                        onClick={handleRemoveBottle}
                                                        className={styles.secondaryGoldBtn}
                                                        style={{ color: "#F87171" }}
                                                    >
                                                        <Trash2 size={14} />
                                                        <span>{lang === "en" ? "Remove Bottle" : "Tháo chai khỏi khoang"}</span>
                                                    </button>
                                                </div>
                                            </form>
                                        </>
                                    ) : (
                                        /* INSTALL FORM (EMPTY SLOT) */
                                        <form onSubmit={(e) => handleInstallOrReplaceSubmit(e, false)} className={styles.glassCard}>
                                            <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#34D399", marginBottom: "0.6rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                                <PackageCheck size={14} />
                                                <span>{lang === "en" ? "Install Available Bottle" : "Lắp chai mới vào khoang trống"}</span>
                                            </div>
                                            <div style={{ display: "grid", gridTemplateColumns: "1.6fr 0.8fr", gap: "0.65rem", marginBottom: "0.75rem" }}>
                                                <div>
                                                    <label style={{ display: "block", fontSize: "0.75rem", color: "#94A3B8", marginBottom: "0.25rem" }}>
                                                        {lang === "en" ? "Available Bottle *" : "Chai sẵn trong kho *"}
                                                    </label>
                                                    <LuxurySelect
                                                        width="100%"
                                                        value={selectedIncomingBottleId}
                                                        onChange={(val) => {
                                                            setSelectedIncomingBottleId(val);
                                                            const b = availableWarehouseBottles.find((x) => String(x.id) === val);
                                                            if (b) setIncomingInitialMl(b.remainingQuantityMl);
                                                        }}
                                                        placeholder={
                                                            availableWarehouseBottles.length === 0
                                                                ? lang === "en"
                                                                    ? "No matching bottles in WH"
                                                                    : "Không có chai phù hợp trong kho"
                                                                : lang === "en"
                                                                    ? "Select available bottle..."
                                                                    : "Chọn chai từ kho..."
                                                        }
                                                        options={availableWarehouseBottles.map((b) => ({
                                                            value: String(b.id),
                                                            label: `${b.bottleCode} • ${productMap.get(b.productId)?.name || `Product #${b.productId}`} (${b.remainingQuantityMl}ml)`,
                                                        }))}
                                                    />
                                                </div>
                                                <div>
                                                    <label style={{ display: "block", fontSize: "0.75rem", color: "#94A3B8", marginBottom: "0.25rem" }}>
                                                        {lang === "en" ? "Initial (ml) *" : "Dung tích (ml) *"}
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        required
                                                        value={incomingInitialMl}
                                                        onChange={(e) => setIncomingInitialMl(Number(e.target.value))}
                                                        className={styles.searchInput}
                                                        style={{ padding: "0.5rem 0.75rem" }}
                                                    />
                                                </div>
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={saving || !isSlotPrepared || !canOperateService || availableWarehouseBottles.length === 0}
                                                className={styles.primaryGoldBtn}
                                            >
                                                <PackageCheck size={14} />
                                                <span>{lang === "en" ? "Install Bottle" : "Lắp chai vào khoang"}</span>
                                            </button>
                                        </form>
                                    )}
                                </div>
                            )}

                            {drawerTab === "history" && (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                                    {selectedRowMovements.length === 0 ? (
                                        <div className={styles.glassCard} style={{ color: "#94A3B8", fontSize: "0.84rem" }}>
                                            {lang === "en"
                                                ? "No movement history recorded for this slot/bottle."
                                                : "Chưa có lịch sử biến động cho khoang/chai này."}
                                        </div>
                                    ) : (
                                        selectedRowMovements.map((mv) => (
                                            <div key={mv.id} className={styles.glassCard} style={{ borderLeft: "3px solid #D4AF37" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
                                                    <strong>{mv.movementType}</strong>
                                                    <span style={{ color: "#F5E6AD" }}>{formatDateTime(mv.performedAt, lang)}</span>
                                                </div>
                                                <div style={{ fontSize: "0.8rem", color: "#CBD5E1", marginTop: "0.25rem" }}>
                                                    {mv.quantityBeforeMl}ml → <strong>{mv.quantityAfterMl}ml</strong> ({mv.quantityMl}ml)
                                                </div>
                                                {mv.reason && (
                                                    <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.78rem", color: "#94A3B8" }}>
                                                        {mv.reason}
                                                    </p>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>

                        <div className={styles.drawerFooter}>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Slot ID" : "Mã khoang"}</span>
                                <strong>#{selectedRow.slotId}</strong>
                            </div>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Level" : "Mức tồn"}</span>
                                <strong style={{ color: selectedRow.isLow ? "#F87171" : "#34D399" }}>
                                    {selectedRow.bottle ? `${selectedRow.bottle.remainingQuantityMl}ml` : "0ml"}
                                </strong>
                            </div>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Bottle" : "Mã chai"}</span>
                                <strong style={{ color: "#F5E6AD" }}>{selectedRow.bottle?.bottleCode || "—"}</strong>
                            </div>
                            <div className={styles.footerMetricBox}>
                                <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{lang === "en" ? "Service" : "Bảo trì"}</span>
                                <strong style={{ color: isSlotPrepared ? "#38BDF8" : "#94A3B8" }}>
                                    {isSlotPrepared ? (lang === "en" ? "Active" : "Đang mở") : lang === "en" ? "Standby" : "Chờ"}
                                </strong>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL MỞ KHOANG TRỰC TIẾP THEO SLOT ID */}
            {isDirectModalOpen && (
                <div className={styles.modalOverlay} onClick={() => setIsDirectModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>
                                {lang === "en" ? "Service Machine Slot by ID" : "Mở bảo trì khoang theo mã Slot ID"}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsDirectModalOpen(false)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
                        </div>
                        <form onSubmit={handleOpenManualSlot}>
                            <div style={{ marginBottom: "1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.35rem" }}>
                                    {lang === "en" ? "Slot ID *" : "Nhập mã Slot ID *"}
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    required
                                    value={manualSlotInput}
                                    onChange={(e) => setManualSlotInput(e.target.value)}
                                    placeholder="e.g. 1"
                                    className={styles.searchInput}
                                    style={{ padding: "0.56rem 0.85rem" }}
                                />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button
                                    type="button"
                                    onClick={() => setIsDirectModalOpen(false)}
                                    className={styles.secondaryGoldBtn}
                                >
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" className={styles.primaryGoldBtn}>
                                    {lang === "en" ? "Open Slot Workbench" : "Mở bảng thao tác"}
                                </button>
                            </div>
                        </form>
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
