// noinspection SpellCheckingInspection
"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
    ShoppingBag,
    ArrowUpRight,
    Search,
    ChevronDown,
    AlertOctagon,
    Building2,
    MapPin,
    Eye,
    Sparkles,
    X,
    RefreshCw,
    Play,
    Pause,
    Zap,
    CheckCircle2,
    Globe,
    Droplets,
    Cpu,
} from "lucide-react";
import { useRouter } from "next/navigation";
import RealTimeChart from "./RealTimeChart";
import styles from "./dashboard.module.css";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import { getMachines, type MachineResponse } from "@/lib/machines-api";
import { getProducts, type ProductResponse } from "@/lib/products-api";
import { getAlerts, resolveAlert, type AlertResponse } from "@/lib/alerts-api";
import {
    getInventoryBottles,
    getInventoryMovements,
    type InventoryBottle,
    type InventoryMovement,
} from "@/lib/inventory-api";
import { getBrands, type BrandResponse } from "@/lib/brands-api";
import { getTickets, type TicketResponse } from "@/lib/maintenance-api";
import {
    getReviewQueue,
    getRefunds,
    type ReviewQueueItem,
    type RefundRecord,
} from "@/lib/transactions-api";

interface CatalogPerfumeItem {
    slotNumber: number;
    skuCode: string;
    brand: string;
    product: string;
    sprayPrice: number;
    retail10ml: number;
    fullBottlePrice: number;
    bottleCapacityMl: number;
    remainingVolumeMl: number;
    kioskId: string;
    physicalSlotLabel?: string;
    location: string;
    remainingStockPct: number;
    thresholdPct: number;
    status?: "ACTIVE" | "INACTIVE" | "DRAFT";
}

interface Transaction {
    id: string;
    kiosk: string;
    location: string;
    brand: string;
    product: string;
    slotNumber: number;
    amount: number;
    volumeDeductedMl: number;
    paymentMethod: string;
    timestamp: string;
    status: "DISPENSED" | "PAID" | "PENDING" | "FAILED" | "UNCERTAIN" | "REFUNDED" | "CANCELLED" | "EXPIRED";
    dateType: "TODAY" | "7D" | "30D";
}

interface MachineFleetUnit {
    id: string;
    numericId?: number;
    name: string;
    location: string;
    coords: string;
    status: "ONLINE" | "OFFLINE" | "MAINTENANCE";
    temp: string;
    slotsReady: string;
    lastSeen: string;
}

interface AlertIncidentItem {
    id: string;
    apiId?: number;
    kiosk: string;
    location: string;
    type: string;
    cause: string;
    recommendation: string;
    severity: "CRITICAL" | "HIGH" | "WARNING";
    time: string;
}

interface MaintenanceTicketItem {
    id: string;
    kiosk: string;
    issue: string;
    status: "OPEN" | "IN_PROGRESS" | "COMPLETED";
    technician: string;
    progress: number;
}

const KNOWN_COORDS: Record<string, string> = {
    "demo-device": "10.7801, 106.6983",
    "kiosk-sgn-01": "10.7731, 106.7012",
    "kiosk-sgn-02": "10.7780, 106.7018",
    "kiosk-sgn-03": "10.7289, 106.7180",
    "kiosk-hn-01": "21.0754, 105.8115",
    "kiosk-hn-02": "21.0245, 105.8535",
    "kiosk-dad-01": "16.0680, 108.2245",
    "kiosk-004": "10.8016, 106.6174",
};

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

function classifyDateRange(isoDate?: string | null): "TODAY" | "7D" | "30D" {
    if (!isoDate) return "TODAY";
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return "TODAY";
    const diffMs = Date.now() - parsed.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    if (diffDays <= 1) return "TODAY";
    if (diffDays <= 7) return "7D";
    return "30D";
}

function mapMachineStatus(m: MachineResponse): "ONLINE" | "OFFLINE" | "MAINTENANCE" {
    const conn = String(m.connectionStatus || "").toUpperCase();
    const oper = String(m.operatingStatus || "").toUpperCase();
    if (conn === "OFFLINE") return "OFFLINE";
    if (oper === "MAINTENANCE") return "MAINTENANCE";
    if (oper === "ACTIVE" || conn === "ONLINE") return "ONLINE";
    return "OFFLINE";
}

function mapTicketStatus(status: TicketResponse["status"]): MaintenanceTicketItem["status"] {
    if (status === "CLOSED") return "COMPLETED";
    if (status === "OPEN" || status === "ASSIGNED") return "OPEN";
    return "IN_PROGRESS";
}

function mapTicketProgress(status: TicketResponse["status"]): number {
    switch (status) {
        case "CLOSED":
            return 100;
        case "TESTING":
            return 85;
        case "REPAIRED":
            return 75;
        case "IN_PROGRESS":
            return 50;
        case "ASSIGNED":
            return 25;
        default:
            return 10;
    }
}

export default function DashboardPage() {
    const router = useRouter();
    const nextSequenceRef = useRef<number>(9250);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [selectedBrand, setSelectedBrand] = useState("ALL");
    const [brandOpen, setBrandOpen] = useState(false);

    const [selectedDateRange, setSelectedDateRange] = useState<"TODAY" | "7D" | "30D">("30D");
    const [dateOpen, setDateOpen] = useState(false);

    const [machineFilter, setMachineFilter] = useState<"ALL" | "ONLINE" | "OFFLINE" | "MAINTENANCE">("ALL");
    const [maintenanceFilter, setMaintenanceFilter] = useState<"ALL" | "OPEN" | "IN_PROGRESS" | "COMPLETED">("ALL");

    const [catalogStock, setCatalogStock] = useState<CatalogPerfumeItem[]>([]);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [machines, setMachines] = useState<MachineFleetUnit[]>([]);
    const [alerts, setAlerts] = useState<AlertIncidentItem[]>([]);
    const [maintenanceTickets, setMaintenanceTickets] = useState<MaintenanceTicketItem[]>([]);
    const [apiBrands, setApiBrands] = useState<BrandResponse[]>([]);
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

    const [isLiveStreamActive, setIsLiveStreamActive] = useState<boolean>(false);
    const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>("");
    const [toastBanner, setToastBanner] = useState<string | null>(null);

    const [selectedTxDetail, setSelectedTxDetail] = useState<Transaction | null>(null);
    const [selectedAlertDetail, setSelectedAlertDetail] = useState<AlertIncidentItem | null>(null);
    const [selectedMapMachineId, setSelectedMapMachineId] = useState<string>("");

    const [isSprayModalOpen, setIsSprayModalOpen] = useState<boolean>(false);
    const [sprayModalKioskId, setSprayModalKioskId] = useState<string>("ALL_ONLINE");
    const [sprayModalSlotNum, setSprayModalSlotNum] = useState<number>(1);
    const [sprayModalGateway] = useState<"VIETQR" | "MOMO" | "VNPAY">("VIETQR");
    const [isSprayPerfumeMenuOpen, setIsSprayPerfumeMenuOpen] = useState<boolean>(false);

    // Quyền theo 6 vai trò nội bộ (khớp src/lib/rbac.ts)
    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canOperateAlerts = currentRole === "OM";
    const canReplenishStock = currentRole === "IS";
    const canSimulateSpray = currentRole === "OM" || currentRole === "TE";

    const showToast = useCallback((msg: string) => {
        setToastBanner(msg);
        setTimeout(() => setToastBanner(null), 4000);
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

    const formatMachineStatus = (st: "ONLINE" | "OFFLINE" | "MAINTENANCE") => {
        if (lang === "en") return st === "ONLINE" ? "Online" : st === "MAINTENANCE" ? "Maintenance" : "Offline";
        return st === "ONLINE" ? "Sẵn sàng" : st === "MAINTENANCE" ? "Bảo trì" : "Mất kết nối";
    };

    const formatTxStatus = (st: Transaction["status"]) => {
        const map: Record<Transaction["status"], { en: string; vi: string }> = {
            DISPENSED: { en: "Dispensed", vi: "Đã phun" },
            PAID: { en: "Paid", vi: "Đã trả" },
            PENDING: { en: "Pending", vi: "Đang chờ" },
            FAILED: { en: "Failed", vi: "Thất bại" },
            UNCERTAIN: { en: "Uncertain", vi: "Chờ đối soát" },
            REFUNDED: { en: "Refunded", vi: "Đã hoàn" },
            CANCELLED: { en: "Cancelled", vi: "Đã hủy" },
            EXPIRED: { en: "Expired", vi: "Hết hạn" },
        };
        return map[st][lang];
    };

    const formatTicketStatus = (st: MaintenanceTicketItem["status"]) => {
        if (lang === "en") return st === "COMPLETED" ? "Done" : st === "IN_PROGRESS" ? "In Progress" : "Open";
        return st === "COMPLETED" ? "Hoàn tất" : st === "IN_PROGRESS" ? "Đang xử lý" : "Mới mở";
    };

    const loadDashboardFromApi = useCallback(async () => {
        setIsRefreshing(true);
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
                    setSelectedBrand(scope);
                } else {
                    setLockedBrandScope(null);
                }
            }

            const [
                machinesRes,
                productsRes,
                alertsRes,
                bottlesRes,
                movementsRes,
                brandsRes,
                ticketsRes,
                reviewQueueRes,
                refundsRes,
            ] = await Promise.allSettled([
                getMachines(),
                getProducts(),
                getAlerts(true),
                getInventoryBottles(),
                getInventoryMovements(),
                getBrands(),
                getTickets(),
                getReviewQueue(),
                getRefunds(),
            ]);

            const rawMachines: MachineResponse[] = machinesRes.status === "fulfilled" ? machinesRes.value : [];
            const rawProducts: ProductResponse[] = productsRes.status === "fulfilled" ? productsRes.value : [];
            const rawAlerts: AlertResponse[] = alertsRes.status === "fulfilled" ? alertsRes.value : [];
            const rawBottles: InventoryBottle[] = bottlesRes.status === "fulfilled" ? bottlesRes.value : [];
            const rawMovements: InventoryMovement[] = movementsRes.status === "fulfilled" ? movementsRes.value : [];
            const rawBrands: BrandResponse[] = brandsRes.status === "fulfilled" ? brandsRes.value : [];
            const rawTickets: TicketResponse[] = ticketsRes.status === "fulfilled" ? ticketsRes.value : [];
            const rawReviewQueue: ReviewQueueItem[] = reviewQueueRes.status === "fulfilled" ? reviewQueueRes.value : [];
            const rawRefunds: RefundRecord[] = refundsRes.status === "fulfilled" ? refundsRes.value : [];

            setApiBrands(rawBrands);

            const machineById = new Map<number, MachineResponse>();
            const machineByDevice = new Map<string, MachineResponse>();
            rawMachines.forEach((m) => {
                machineById.set(m.id, m);
                if (m.deviceIdentity) machineByDevice.set(m.deviceIdentity.toLowerCase(), m);
                if (m.serialNumber) machineByDevice.set(m.serialNumber.toLowerCase(), m);
            });

            const productById = new Map<number, ProductResponse>();
            const productByName = new Map<string, ProductResponse>();
            rawProducts.forEach((p) => {
                productById.set(p.id, p);
                productByName.set(p.name.trim().toLowerCase(), p);
            });

            const bottleById = new Map<number, InventoryBottle>();
            const bottlesByMachineId = new Map<number, InventoryBottle[]>();
            const bottlesByProductId = new Map<number, InventoryBottle[]>();
            rawBottles.forEach((b) => {
                bottleById.set(b.id, b);
                if (b.machineId !== null) {
                    const list = bottlesByMachineId.get(b.machineId) ?? [];
                    list.push(b);
                    bottlesByMachineId.set(b.machineId, list);
                }
                const pList = bottlesByProductId.get(b.productId) ?? [];
                pList.push(b);
                bottlesByProductId.set(b.productId, pList);
            });

            // 1. Machines fleet
            const nextMachines: MachineFleetUnit[] = rawMachines.map((m) => {
                const code = m.deviceIdentity || m.serialNumber || `MACHINE-${m.id}`;
                const status = mapMachineStatus(m);
                const installed = (bottlesByMachineId.get(m.id) ?? []).filter(
                    (b) => b.status === "INSTALLED" || b.status === "NEARLY_EMPTY" || b.status === "EMPTY"
                );
                const readyCount =
                    status !== "ONLINE"
                        ? 0
                        : installed.length > 0
                            ? installed.filter((b) => b.remainingQuantityMl >= 0.12).length
                            : 4;
                const totalSlots = installed.length > 0 ? Math.max(4, installed.length) : 4;
                return {
                    id: code,
                    numericId: m.id,
                    name: m.locationName || m.brandName || m.serialNumber,
                    location: m.locationName ? `${m.locationName} (${m.brandName})` : m.brandName,
                    coords: KNOWN_COORDS[code.toLowerCase()] || "10.7801, 106.6983",
                    status,
                    temp: "21.5°C",
                    slotsReady: `${readyCount}/${totalSlots}`,
                    lastSeen: m.connectionStatus === "ONLINE" ? "Live" : "Offline",
                };
            });

            // 2. Catalog & Stock (products enriched with real inventory bottles)
            const nextCatalog: CatalogPerfumeItem[] = rawProducts.map((p) => {
                const productBottles = bottlesByProductId.get(p.id) ?? [];
                const activeBottles = productBottles.filter(
                    (b) => b.status === "INSTALLED" || b.status === "NEARLY_EMPTY" || b.status === "EMPTY"
                );
                const chosenBottle =
                    activeBottles.sort((a, b) => a.remainingQuantityMl - b.remainingQuantityMl)[0] ??
                    productBottles[0];
                const capacityMl = chosenBottle?.initialQuantityMl || 100;
                const remainingMl = chosenBottle ? Number(Math.max(0, chosenBottle.remainingQuantityMl).toFixed(2)) : 100;
                const remainingPct = capacityMl > 0 ? Math.max(0, Math.round((remainingMl / capacityMl) * 100)) : 0;
                const machine = chosenBottle?.machineId ? machineById.get(chosenBottle.machineId) : undefined;
                const kioskId = machine
                    ? machine.deviceIdentity || machine.serialNumber
                    : rawMachines[0]?.deviceIdentity || rawMachines[0]?.serialNumber || "UNASSIGNED";
                return {
                    slotNumber: chosenBottle?.slotId ?? p.id,
                    skuCode: `PRD-${String(p.id).padStart(3, "0")}`,
                    brand: p.brandName,
                    product: p.name,
                    sprayPrice: Number(p.pricePerSpray) || 15000,
                    retail10ml: (Number(p.pricePerSpray) || 15000) * 30,
                    fullBottlePrice: (Number(p.pricePerSpray) || 15000) * 250,
                    bottleCapacityMl: capacityMl,
                    remainingVolumeMl: remainingMl,
                    kioskId,
                    physicalSlotLabel: chosenBottle?.slotId ? `Slot ${String(chosenBottle.slotId).padStart(2, "0")}` : undefined,
                    location: machine?.locationName || p.brandName,
                    remainingStockPct: remainingPct,
                    thresholdPct: 15,
                    status: p.status,
                };
            });

            // 3. Active alerts
            const nextAlerts: AlertIncidentItem[] = rawAlerts.map((a) => {
                const machine = machineById.get(a.machineId);
                const kiosk = machine?.deviceIdentity || machine?.serialNumber || `Machine #${a.machineId}`;
                const recommendation =
                    a.remainingQuantityMl !== null && a.thresholdMl !== null
                        ? `Remaining ${a.remainingQuantityMl}ml (threshold ${a.thresholdMl}ml). Schedule bottle refill.`
                        : "Inspect station telemetry in Alerts or Maintenance.";
                return {
                    id: `ALT-${a.id}`,
                    apiId: a.id,
                    kiosk,
                    location: machine?.locationName || machine?.brandName || "—",
                    type: a.alertType,
                    cause: a.message,
                    recommendation,
                    severity: a.severity === "CRITICAL" ? "CRITICAL" : a.severity === "WARNING" ? "WARNING" : "HIGH",
                    time: new Date(a.createdAt).toLocaleString("vi-VN"),
                };
            });

            // 4. Maintenance tickets
            const nextTickets: MaintenanceTicketItem[] = rawTickets.map((t) => {
                const machine = machineById.get(t.machineId);
                return {
                    id: `MNT-${t.id}`,
                    kiosk: machine?.deviceIdentity || machine?.serialNumber || `Machine #${t.machineId}`,
                    issue: t.title,
                    status: mapTicketStatus(t.status),
                    technician: t.assignedTo ? `Tech #${t.assignedTo}` : "Unassigned",
                    progress: mapTicketProgress(t.status),
                };
            });

            // 5. Transactions from review queue, refunds, and dispense inventory movements
            const txList: Transaction[] = [];
            const seenOrderIds = new Set<string>();

            rawReviewQueue.forEach((item) => {
                const orderKey = `ORD-${item.orderId}`;
                seenOrderIds.add(orderKey);
                const machine = machineByDevice.get(item.deviceId.toLowerCase());
                const prod = productByName.get(item.productName.trim().toLowerCase());
                txList.push({
                    id: orderKey,
                    kiosk: item.deviceId,
                    location: machine?.locationName || machine?.brandName || "—",
                    brand: prod?.brandName || machine?.brandName || "ScentStation",
                    product: item.productName,
                    slotNumber: item.slotNumber,
                    amount: Number(item.amount) || 0,
                    volumeDeductedMl: 0,
                    paymentMethod: "VIETQR",
                    timestamp: new Date(item.createdAt).toLocaleString("vi-VN"),
                    status: item.status,
                    dateType: classifyDateRange(item.createdAt),
                });
            });

            rawRefunds.forEach((ref) => {
                const orderKey = `ORD-${ref.orderId}`;
                if (seenOrderIds.has(orderKey)) return;
                seenOrderIds.add(orderKey);
                const brandName = rawBrands.find((b) => b.id === ref.brandId)?.name || `Brand #${ref.brandId}`;
                txList.push({
                    id: ref.refundReference || `REF-${ref.id}`,
                    kiosk: `Order #${ref.orderId}`,
                    location: brandName,
                    brand: brandName,
                    product: ref.reason || `Refund #${ref.id}`,
                    slotNumber: 0,
                    amount: Number(ref.amount) || 0,
                    volumeDeductedMl: 0,
                    paymentMethod: ref.provider || "VIETQR",
                    timestamp: new Date(ref.createdAt).toLocaleString("vi-VN"),
                    status: ref.status === "COMPLETED" ? "REFUNDED" : "FAILED",
                    dateType: classifyDateRange(ref.createdAt),
                });
            });

            rawMovements
                .filter((mv) => {
                    const typeUpper = String(mv.movementType || "").toUpperCase();
                    return (
                        typeUpper.includes("DISPENSE") ||
                        typeUpper.includes("SALE") ||
                        typeUpper.includes("SPRAY") ||
                        mv.quantityAfterMl < mv.quantityBeforeMl
                    );
                })
                .slice(0, 40)
                .forEach((mv) => {
                    const bottle = bottleById.get(mv.bottleId);
                    const prod = bottle ? productById.get(bottle.productId) : undefined;
                    const machine = mv.machineId ? machineById.get(mv.machineId) : undefined;
                    const deducted = Math.max(0, Number((mv.quantityBeforeMl - mv.quantityAfterMl).toFixed(2)));
                    txList.push({
                        id: `MOV-${mv.id}`,
                        kiosk: machine?.deviceIdentity || machine?.serialNumber || (mv.machineId ? `Machine #${mv.machineId}` : "Kiosk"),
                        location: machine?.locationName || machine?.brandName || "—",
                        brand: prod?.brandName || machine?.brandName || "ScentStation",
                        product: prod?.name || `Bottle #${mv.bottleId}`,
                        slotNumber: mv.slotId ?? 1,
                        amount: Number(prod?.pricePerSpray ?? 15000),
                        volumeDeductedMl: deducted || 0.12,
                        paymentMethod: "VIETQR",
                        timestamp: new Date(mv.performedAt).toLocaleString("vi-VN"),
                        status: "DISPENSED",
                        dateType: classifyDateRange(mv.performedAt),
                    });
                });

            setCatalogStock(nextCatalog);
            setMachines(nextMachines);
            setAlerts(nextAlerts);
            setMaintenanceTickets(nextTickets);
            setTransactions(txList);
            if (nextMachines.length > 0) {
                setSelectedMapMachineId((prev) => prev || nextMachines[0].id);
            }
            setLastUpdatedLabel(new Date().toLocaleTimeString("vi-VN", { hour12: false }));
        } catch {
            // Keep existing state safely
        } finally {
            setIsRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void loadDashboardFromApi();
        const handleCrossSync = () => void loadDashboardFromApi();
        window.addEventListener("storage", handleCrossSync);
        window.addEventListener("focus", handleCrossSync);
        window.addEventListener("scentstation-sync", handleCrossSync);
        return () => {
            window.removeEventListener("storage", handleCrossSync);
            window.removeEventListener("focus", handleCrossSync);
            window.removeEventListener("scentstation-sync", handleCrossSync);
        };
    }, [loadDashboardFromApi]);

    const executeTargetedSprayOrder = useCallback(
        (targetSlotNumber?: number, preferredGateway: "VIETQR" | "MOMO" | "VNPAY" = "VIETQR", showFeedbackToast: boolean = true) => {
            if (!canSimulateSpray) return;
            const onlineSet = new Set(machines.filter((m) => m.status === "ONLINE").map((m) => m.id.toLowerCase()));
            const chosen =
                typeof targetSlotNumber === "number"
                    ? catalogStock.find((item) => item.slotNumber === targetSlotNumber)
                    : catalogStock.find((item) => onlineSet.has(item.kioskId.toLowerCase()) && item.remainingVolumeMl >= 0.12);
            if (!chosen || !onlineSet.has(chosen.kioskId.toLowerCase()) || chosen.remainingVolumeMl < 0.12) return;

            const txnId = `ORD-TEST-${nextSequenceRef.current++}`;
            const nextRemainingMl = Number(Math.max(0, chosen.remainingVolumeMl - 0.12).toFixed(2));
            const nextPct = Math.max(0, Math.round((nextRemainingMl / chosen.bottleCapacityMl) * 100));

            const newTx: Transaction = {
                id: txnId,
                kiosk: chosen.kioskId,
                location: chosen.location,
                brand: chosen.brand,
                product: chosen.product,
                slotNumber: chosen.slotNumber,
                amount: chosen.sprayPrice,
                volumeDeductedMl: 0.12,
                paymentMethod: preferredGateway,
                timestamp: new Date().toLocaleTimeString("vi-VN", { hour12: false }),
                status: "DISPENSED",
                dateType: "TODAY",
            };

            const nextCatalog = catalogStock.map((item) =>
                item.slotNumber === chosen.slotNumber ? { ...item, remainingVolumeMl: nextRemainingMl, remainingStockPct: nextPct } : item
            );
            setTransactions((prev) => [newTx, ...prev]);
            setCatalogStock(nextCatalog);

            if (showFeedbackToast) {
                showToast(
                    lang === "en"
                        ? `Dispensed -0.12ml (${chosen.product} on ${chosen.kioskId}).`
                        : `Đã xịt -0.12ml (${chosen.product} tại ${chosen.kioskId}).`
                );
            }
        },
        [canSimulateSpray, catalogStock, lang, machines, showToast]
    );

    useEffect(() => {
        if (!isLiveStreamActive || !canSimulateSpray) return;
        const interval = setInterval(() => executeTargetedSprayOrder(undefined, "VIETQR", false), 5000);
        return () => clearInterval(interval);
    }, [isLiveStreamActive, canSimulateSpray, executeTargetedSprayOrder]);

    const handleResolveAlertAndReboot = async (alertItem: AlertIncidentItem) => {
        if (!canOperateAlerts) return;
        try {
            if (alertItem.apiId !== undefined) {
                await resolveAlert(alertItem.apiId, "Resolved from operations dashboard");
            }
            setAlerts((prev) => prev.filter((a) => a.id !== alertItem.id));
            setSelectedAlertDetail(null);
            showToast(lang === "en" ? `Resolved ${alertItem.id}.` : `Đã xử lý ${alertItem.id}.`);
            void loadDashboardFromApi();
        } catch (err) {
            showToast(err instanceof Error ? err.message : (lang === "en" ? "Failed to resolve alert." : "Không thể xử lý cảnh báo."));
        }
    };

    const handleQuickReplenishSlot = (slotNum: number, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!canReplenishStock) return;
        router.push("/refill");
    };

    const uniqueBrands = useMemo(() => {
        const set = new Set<string>();
        apiBrands.forEach((b) => set.add(b.name));
        catalogStock.forEach((i) => set.add(i.brand));
        transactions.forEach((t) => set.add(t.brand));
        return Array.from(set).sort();
    }, [apiBrands, catalogStock, transactions]);
    const effectiveBrandFilter = lockedBrandScope || selectedBrand;

    const rangeTransactions = useMemo(() => {
        return transactions.filter((tx) => {
            if (selectedDateRange === "TODAY") return tx.dateType === "TODAY";
            if (selectedDateRange === "7D") return tx.dateType === "TODAY" || tx.dateType === "7D";
            return true;
        });
    }, [transactions, selectedDateRange]);

    const finalFilteredTransactions = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return rangeTransactions.filter((tx) => {
            const matchesSearch = !q || tx.id.toLowerCase().includes(q) || tx.product.toLowerCase().includes(q) || tx.kiosk.toLowerCase().includes(q) || tx.brand.toLowerCase().includes(q);
            const matchesBrand = effectiveBrandFilter === "ALL" || tx.brand === effectiveBrandFilter;
            return matchesSearch && matchesBrand;
        });
    }, [rangeTransactions, searchQuery, effectiveBrandFilter]);

    const verifiedDispensedTransactions = useMemo(
        () => finalFilteredTransactions.filter((tx) => tx.status === "DISPENSED" || tx.status === "PAID"),
        [finalFilteredTransactions]
    );

    const totalRevenueNum = useMemo(() => verifiedDispensedTransactions.reduce((sum, tx) => sum + tx.amount, 0), [verifiedDispensedTransactions]);
    const totalOrdersCount = verifiedDispensedTransactions.length;

    const topPerformingBrands = useMemo(() => {
        const map = new Map<string, { brand: string; revenue: number; sprays: number }>();
        verifiedDispensedTransactions.forEach((tx) => {
            const cur = map.get(tx.brand) || { brand: tx.brand, revenue: 0, sprays: 0 };
            cur.revenue += tx.amount;
            cur.sprays += 1;
            map.set(tx.brand, cur);
        });
        return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    }, [verifiedDispensedTransactions]);

    const lowStockItems = useMemo(() => {
        return catalogStock.filter((item) => {
            const matchesBrand = effectiveBrandFilter === "ALL" || item.brand === effectiveBrandFilter;
            return matchesBrand && (item.remainingVolumeMl <= 15 || item.remainingStockPct <= item.thresholdPct);
        });
    }, [catalogStock, effectiveBrandFilter]);

    const filteredMachines = useMemo(() => machines.filter((m) => machineFilter === "ALL" || m.status === machineFilter), [machines, machineFilter]);
    const selectedMapMachine = useMemo(() => machines.find((m) => m.id.toLowerCase() === selectedMapMachineId.toLowerCase()) || machines[0], [machines, selectedMapMachineId]);
    const onlineMachinesList = useMemo(() => machines.filter((m) => m.status === "ONLINE"), [machines]);

    const sprayModalFilteredCatalog = useMemo(() => {
        const onlineSet = new Set(onlineMachinesList.map((m) => m.id.toLowerCase()));
        return catalogStock.filter((item) => {
            if (item.remainingVolumeMl < 0.12) return false;
            if (sprayModalKioskId === "ALL_ONLINE") return onlineSet.has(item.kioskId.toLowerCase());
            return item.kioskId.toLowerCase() === sprayModalKioskId.toLowerCase();
        });
    }, [catalogStock, onlineMachinesList, sprayModalKioskId]);

    const selectedSprayModalProduct = useMemo(
        () => sprayModalFilteredCatalog.find((item) => item.slotNumber === sprayModalSlotNum) || sprayModalFilteredCatalog[0] || catalogStock[0],
        [catalogStock, sprayModalFilteredCatalog, sprayModalSlotNum]
    );

    const dateOptions = [
        { label: lang === "en" ? "Today" : "Hôm nay", value: "TODAY" },
        { label: lang === "en" ? "Last 7 Days" : "7 ngày qua", value: "7D" },
        { label: lang === "en" ? "Last 30 Days" : "30 ngày qua", value: "30D" },
    ];

    const googleSatelliteEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(selectedMapMachine?.coords || "10.7801, 106.6983")}&t=h&z=16&ie=UTF8&iwloc=&output=embed`;

    return (
        <div
            className={`${styles.container} notranslate`}
            translate="no"
            onClick={() => {
                setBrandOpen(false);
                setDateOpen(false);
            }}
        >
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Dashboard" : "Tổng quan hệ thống"}</h1>
                        <div className={styles.scopeBadge}>
                            <span>{roleConfig.label}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                            {lastUpdatedLabel && (
                                <span style={{ color: "#94A3B8", fontWeight: 500 }}>
                                    • {lang === "en" ? "Updated" : "Cập nhật"}: {lastUpdatedLabel}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className={styles.headerActionGroup}>
                        <button
                            type="button"
                            onClick={() => void loadDashboardFromApi()}
                            disabled={isRefreshing}
                            className={styles.secondaryGoldBtn}
                        >
                            <RefreshCw size={14} color="#D4AF37" className={isRefreshing ? "animate-spin" : ""} />
                            <span>{lang === "en" ? "Refresh" : "Làm mới"}</span>
                        </button>

                        <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>

                        {canSimulateSpray && (
                            <>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsSprayPerfumeMenuOpen(false);
                                        setIsSprayModalOpen(true);
                                    }}
                                    className={styles.primaryGoldBtn}
                                    title={lang === "en" ? "Simulate 1 calibrated spray (-0.12ml)" : "Mô phỏng 1 lần xịt định lượng (-0.12ml)"}
                                >
                                    <Zap size={14} />
                                    <span>{lang === "en" ? "Test Spray" : "Mô phỏng xịt"}</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setIsLiveStreamActive(!isLiveStreamActive);
                                    }}
                                    className={styles.secondaryGoldBtn}
                                    style={{ color: isLiveStreamActive ? "#34D399" : "#FBBF24" }}
                                >
                                    {isLiveStreamActive ? <Pause size={13} /> : <Play size={13} />}
                                    <span>
                                        {isLiveStreamActive
                                            ? lang === "en" ? "Auto: ON" : "Tự động: Bật"
                                            : lang === "en" ? "Auto: OFF" : "Tự động: Tắt"}
                                    </span>
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* 4 KPI CHÍNH */}
                <div className={styles.statsGrid}>
                    <div className={styles.statCard} onClick={() => router.push("/reports")}>
                        <div>
                            <p className={styles.statLabel}>
                                {lang === "en" ? `Recognized Revenue (${selectedDateRange})` : `Doanh thu ghi nhận (${selectedDateRange})`}
                            </p>
                            <p className={styles.statValue}>{totalRevenueNum.toLocaleString("vi-VN")} VND</p>
                            <span className={styles.statTrend}>
                                <ArrowUpRight size={14} />
                                <span>{lang === "en" ? `${totalOrdersCount} verified sprays` : `${totalOrdersCount} lượt xịt xác nhận`}</span>
                            </span>
                        </div>
                        <div className={styles.statIconBox} style={{ color: "#D4AF37", background: "rgba(212, 175, 55, 0.12)" }}>
                            <Sparkles size={18} />
                        </div>
                    </div>

                    <div className={styles.statCard} onClick={() => router.push("/transactions")}>
                        <div>
                            <p className={styles.statLabel}>{lang === "en" ? "Dispensed Orders" : "Đơn đã phun"}</p>
                            <p className={styles.statValue}>{totalOrdersCount.toLocaleString("vi-VN")}</p>
                            <span className={styles.statTrend}>
                                <span>{lang === "en" ? "Excludes failed/refunded" : "Không tính đơn lỗi/hoàn"}</span>
                            </span>
                        </div>
                        <div className={styles.statIconBox} style={{ color: "#34D399", background: "rgba(52, 211, 153, 0.12)" }}>
                            <ShoppingBag size={18} />
                        </div>
                    </div>

                    <div className={styles.statCard} onClick={() => router.push("/products")}>
                        <div>
                            <p className={styles.statLabel}>{lang === "en" ? "Catalog & Low Stock" : "Danh mục & Tồn thấp"}</p>
                            <p className={styles.statValue}>{catalogStock.length} SKUs</p>
                            <span className={styles.statTrend} style={{ color: lowStockItems.length > 0 ? "#FBBF24" : "#34D399" }}>
                                <span>{lowStockItems.length} {lang === "en" ? "low stock (≤ 15ml)" : "bình sắp cạn (≤ 15ml)"}</span>
                            </span>
                        </div>
                        <div className={styles.statIconBox} style={{ color: "#F5E6AD", background: "rgba(245, 230, 173, 0.12)" }}>
                            <Building2 size={18} />
                        </div>
                    </div>

                    <div className={styles.statCard} onClick={() => router.push("/machines")}>
                        <div>
                            <p className={styles.statLabel}>{lang === "en" ? "Stations & Alerts" : "Trạm & Cảnh báo"}</p>
                            <p className={styles.statValue}>
                                {onlineMachinesList.length}/{machines.length} {lang === "en" ? "Online" : "Sẵn sàng"}
                            </p>
                            <span className={styles.statTrend} style={{ color: alerts.length > 0 ? "#F87171" : "#34D399" }}>
                                <span>{alerts.length} {lang === "en" ? "open alerts" : "cảnh báo đang mở"}</span>
                            </span>
                        </div>
                        <div className={styles.statIconBox} style={{ color: "#F87171", background: "rgba(248, 113, 113, 0.12)" }}>
                            <AlertOctagon size={18} />
                        </div>
                    </div>
                </div>
            </div>

            {/* BỘ LỌC */}
            <div className={styles.filterBar} onClick={(e) => e.stopPropagation()}>
                <div className={styles.searchWrapper}>
                    <Search className={styles.searchIcon} />
                    <input
                        type="text"
                        placeholder={lang === "en" ? "Search order ID, station, fragrance, brand..." : "Tìm mã đơn, trạm, nước hoa, thương hiệu..."}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={styles.searchInput}
                    />
                </div>

                <div className={styles.customSelectWrapper}>
                    <div className={styles.customSelectHeader} onClick={() => { setDateOpen(!dateOpen); setBrandOpen(false); }}>
                        <span>{dateOptions.find((o) => o.value === selectedDateRange)?.label}</span>
                        <ChevronDown size={14} color="#D4AF37" />
                    </div>
                    {dateOpen && (
                        <div className={styles.customDropdownList}>
                            {dateOptions.map((opt) => (
                                <div
                                    key={opt.value}
                                    className={`${styles.customDropdownItem} ${selectedDateRange === opt.value ? styles.customDropdownItemSelected : ""}`}
                                    onClick={() => { setSelectedDateRange(opt.value as any); setDateOpen(false); }}
                                >
                                    {opt.label}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Chỉ hiện bộ lọc thương hiệu nếu tài khoản KHÔNG bị khóa theo 1 brand (BA không thấy "Tất cả thương hiệu") */}
                {!lockedBrandScope && (
                    <div className={styles.customSelectWrapper}>
                        <div className={styles.customSelectHeader} onClick={() => { setBrandOpen(!brandOpen); setDateOpen(false); }}>
                            <span>
                                {selectedBrand === "ALL"
                                    ? lang === "en" ? `All Brands (${uniqueBrands.length})` : `Tất cả thương hiệu (${uniqueBrands.length})`
                                    : selectedBrand}
                            </span>
                            <ChevronDown size={14} color="#D4AF37" />
                        </div>
                        {brandOpen && (
                            <div className={styles.customDropdownList} style={{ maxHeight: "260px", overflowY: "auto" }}>
                                <div
                                    className={`${styles.customDropdownItem} ${selectedBrand === "ALL" ? styles.customDropdownItemSelected : ""}`}
                                    onClick={() => { setSelectedBrand("ALL"); setBrandOpen(false); }}
                                >
                                    {lang === "en" ? `All Brands (${uniqueBrands.length})` : `Tất cả thương hiệu (${uniqueBrands.length})`}
                                </div>
                                {uniqueBrands.map((b) => (
                                    <div
                                        key={b}
                                        className={`${styles.customDropdownItem} ${selectedBrand === b ? styles.customDropdownItemSelected : ""}`}
                                        onClick={() => { setSelectedBrand(b); setBrandOpen(false); }}
                                    >
                                        {b}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {(searchQuery || (!lockedBrandScope && selectedBrand !== "ALL")) && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery("");
                            if (!lockedBrandScope) setSelectedBrand("ALL");
                        }}
                        className={styles.secondaryGoldBtn}
                    >
                        <RefreshCw size={13} />
                        <span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                    </button>
                )}
            </div>

            {/* BIỂU ĐỒ XU HƯỚNG */}
            <div className={styles.chartCard}>
                <div className={styles.chartHeader}>
                    <h2 className={styles.chartTitle}>
                        {lang === "en" ? `Revenue & Dispense Trend (${selectedDateRange})` : `Xu hướng doanh thu & lượt xịt (${selectedDateRange})`}
                    </h2>
                    <span className={styles.chartSub}>
                        {effectiveBrandFilter === "ALL" ? (lang === "en" ? "All Brands" : "Tất cả thương hiệu") : effectiveBrandFilter} • {totalOrdersCount} {lang === "en" ? "orders" : "đơn"}
                    </span>
                </div>
                <RealTimeChart
                    selectedDateRange={selectedDateRange}
                    selectedBrand={effectiveBrandFilter}
                    latestOrderAmount={verifiedDispensedTransactions[0]?.amount || 15000}
                    totalOrdersCount={totalOrdersCount}
                    lang={lang}
                />
            </div>

            {/* GIAO DỊCH GẦN ĐÂY + THƯƠNG HIỆU HÀNG ĐẦU */}
            <div className={styles.gridTwoCols}>
                <div className={styles.sectionCard}>
                    <div className={styles.chartHeader}>
                        <h3 className={styles.chartTitle}>
                            {lang === "en" ? `Recent Transactions (${finalFilteredTransactions.length})` : `Giao dịch gần đây (${finalFilteredTransactions.length})`}
                        </h3>
                        <button type="button" onClick={() => router.push("/transactions")} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.75rem", fontSize: "0.78rem" }}>
                            {lang === "en" ? "View All" : "Xem tất cả"}
                        </button>
                    </div>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead>
                            <tr>
                                <th>{lang === "en" ? "Order" : "Mã đơn"}</th>
                                <th>{lang === "en" ? "Station" : "Trạm"}</th>
                                <th>{lang === "en" ? "Fragrance" : "Sản phẩm"}</th>
                                <th>{lang === "en" ? "Amount" : "Số tiền"}</th>
                                <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {finalFilteredTransactions.map((tx, idx) => (
                                <tr key={`${tx.id}-${idx}`} style={{ cursor: "pointer" }} onClick={() => setSelectedTxDetail(tx)}>
                                    <td style={{ color: "#F5E6AD", fontWeight: 700 }}>{tx.id}</td>
                                    <td>
                                        <div style={{ fontWeight: 700 }}>{tx.kiosk}</div>
                                        <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{tx.timestamp}</div>
                                    </td>
                                    <td>
                                        <strong>{tx.product}</strong>
                                        <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>{tx.brand}</div>
                                    </td>
                                    <td style={{ fontWeight: 700 }}>{tx.amount.toLocaleString("vi-VN")} VND</td>
                                    <td>
                                            <span className={tx.status === "FAILED" || tx.status === "CANCELLED" ? styles.badgeDanger : tx.status === "DISPENSED" || tx.status === "PAID" ? styles.badgeSuccess : styles.badgeWarning}>
                                                {formatTxStatus(tx.status)}
                                            </span>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className={styles.sectionCard}>
                    <div className={styles.chartHeader}>
                        <h3 className={styles.chartTitle}>{lang === "en" ? "Top Brands" : "Thương hiệu nổi bật"}</h3>
                        {!lockedBrandScope && (
                            <button type="button" onClick={() => router.push("/brands")} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.75rem", fontSize: "0.78rem" }}>
                                {lang === "en" ? "All Brands" : "Xem tất cả"}
                            </button>
                        )}
                    </div>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead>
                            <tr>
                                <th>{lang === "en" ? "Brand" : "Thương hiệu"}</th>
                                <th>{lang === "en" ? "Sprays" : "Lượt xịt"}</th>
                                <th>{lang === "en" ? "Revenue" : "Doanh thu"}</th>
                                <th>{lang === "en" ? "Filter" : "Lọc"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {topPerformingBrands.map((b) => (
                                <tr
                                    key={b.brand}
                                    style={{ cursor: lockedBrandScope ? "default" : "pointer" }}
                                    onClick={() => {
                                        if (lockedBrandScope) return;
                                        setSelectedBrand(selectedBrand === b.brand ? "ALL" : b.brand);
                                    }}
                                >
                                    <td style={{ fontWeight: 700 }}>{b.brand}</td>
                                    <td>{b.sprays}</td>
                                    <td style={{ color: "#F5E6AD", fontWeight: 700 }}>{b.revenue.toLocaleString("vi-VN")} VND</td>
                                    <td>
                                            <span className={styles.badgeSuccess}>
                                                <Eye size={12} />
                                                <span>{lang === "en" ? "View" : "Xem"}</span>
                                            </span>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* CẢNH BÁO + TỒN KHO THẤP */}
            <div className={styles.gridTwoCols}>
                <div className={styles.sectionCard}>
                    <div className={styles.chartHeader}>
                        <h3 className={styles.chartTitle}>
                            {lang === "en" ? `Active Alerts (${alerts.length})` : `Cảnh báo đang mở (${alerts.length})`}
                        </h3>
                        <button type="button" onClick={() => router.push("/alerts")} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.75rem", fontSize: "0.78rem" }}>
                            {lang === "en" ? "Open Alerts" : "Mở cảnh báo"}
                        </button>
                    </div>
                    <div className={styles.tableScrollContainer} style={{ maxHeight: "250px" }}>
                        <table className={styles.table}>
                            <thead>
                            <tr>
                                <th>{lang === "en" ? "ID" : "Mã"}</th>
                                <th>{lang === "en" ? "Station" : "Trạm"}</th>
                                <th>{lang === "en" ? "Type" : "Loại"}</th>
                                <th>{lang === "en" ? "Severity" : "Mức độ"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {alerts.map((al) => (
                                <tr key={al.id} style={{ cursor: "pointer" }} onClick={() => setSelectedAlertDetail(al)}>
                                    <td style={{ color: "#F87171", fontWeight: 700 }}>{al.id}</td>
                                    <td>
                                        <strong>{al.kiosk}</strong>
                                        <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{al.location}</div>
                                    </td>
                                    <td>{al.type}</td>
                                    <td>
                                            <span className={al.severity === "CRITICAL" ? styles.badgeDanger : styles.badgeWarning}>
                                                {al.severity}
                                            </span>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className={styles.sectionCard}>
                    <div className={styles.chartHeader}>
                        <h3 className={styles.chartTitle}>
                            {lang === "en" ? `Low Stock (${lowStockItems.length})` : `Tồn kho thấp (${lowStockItems.length})`}
                        </h3>
                        <button type="button" onClick={() => router.push("/inventory")} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.75rem", fontSize: "0.78rem" }}>
                            {lang === "en" ? "Inventory" : "Mở kho"}
                        </button>
                    </div>
                    <div className={styles.tableScrollContainer} style={{ maxHeight: "250px" }}>
                        <table className={styles.table}>
                            <thead>
                            <tr>
                                <th>{lang === "en" ? "Station" : "Trạm"}</th>
                                <th>{lang === "en" ? "Fragrance" : "Sản phẩm"}</th>
                                <th>{lang === "en" ? "Remaining" : "Còn lại"}</th>
                                {canReplenishStock && <th>{lang === "en" ? "Action" : "Thao tác"}</th>}
                            </tr>
                            </thead>
                            <tbody>
                            {lowStockItems.map((item) => (
                                <tr key={`${item.kioskId}-${item.slotNumber}`}>
                                    <td style={{ color: "#F5E6AD", fontWeight: 700 }}>{item.kioskId}</td>
                                    <td>
                                        <strong>{item.product}</strong>
                                        <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>{item.brand}</div>
                                    </td>
                                    <td style={{ color: "#F87171", fontWeight: 700 }}>
                                        {item.remainingVolumeMl}ml / {item.bottleCapacityMl}ml ({item.remainingStockPct}%)
                                    </td>
                                    {canReplenishStock && (
                                        <td>
                                            <button
                                                type="button"
                                                onClick={(e) => handleQuickReplenishSlot(item.slotNumber, e)}
                                                className={styles.badgeWarning}
                                                style={{ cursor: "pointer" }}
                                            >
                                                <Droplets size={11} />
                                                <span>{lang === "en" ? "Refill 100%" : "Nạp 100%"}</span>
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* TRẠNG THÁI MÁY & BẢO TRÌ */}
            <div className={styles.gridTwoCols}>
                <div className={styles.sectionCard}>
                    <div className={styles.chartHeader}>
                        <h3 className={styles.chartTitle}>{lang === "en" ? "Stations & Map" : "Đội máy & Bản đồ"}</h3>
                        <div style={{ display: "flex", gap: "0.35rem" }}>
                            {(["ALL", "ONLINE", "OFFLINE", "MAINTENANCE"] as const).map((st) => (
                                <button
                                    key={st}
                                    type="button"
                                    onClick={() => setMachineFilter(st)}
                                    className={styles.secondaryGoldBtn}
                                    style={{
                                        padding: "0.3rem 0.6rem",
                                        fontSize: "0.74rem",
                                        borderColor: machineFilter === st ? "#D4AF37" : undefined,
                                        color: machineFilter === st ? "#F5E6AD" : undefined,
                                    }}
                                >
                                    {st === "ALL" ? (lang === "en" ? "All" : "Tất cả") : formatMachineStatus(st)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {selectedMapMachine && (
                        <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid rgba(255,255,255,0.12)", marginBottom: "0.85rem" }}>
                            <div style={{ height: "155px", width: "100%" }}>
                                <iframe
                                    key={selectedMapMachine.id}
                                    title={selectedMapMachine.id}
                                    src={googleSatelliteEmbedUrl}
                                    width="100%"
                                    height="100%"
                                    style={{ border: 0, display: "block" }}
                                    loading="lazy"
                                />
                            </div>
                            <div style={{ padding: "0.6rem 0.85rem", background: "#0B0D14", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.8rem" }}>
                                <span>
                                    <MapPin size={13} color="#D4AF37" style={{ display: "inline", marginRight: "4px" }} />
                                    <strong>{selectedMapMachine.id}</strong> — {selectedMapMachine.name} ({selectedMapMachine.temp})
                                </span>
                                <button type="button" onClick={() => router.push(`/machines/${encodeURIComponent(selectedMapMachine.id)}`)} className={styles.secondaryGoldBtn} style={{ padding: "0.28rem 0.6rem", fontSize: "0.74rem" }}>
                                    {lang === "en" ? "Details" : "Chi tiết"}
                                </button>
                            </div>
                        </div>
                    )}

                    <div className={styles.tableScrollContainer} style={{ maxHeight: "190px" }}>
                        <table className={styles.table}>
                            <thead>
                            <tr>
                                <th>{lang === "en" ? "Station" : "Mã trạm"}</th>
                                <th>{lang === "en" ? "Location" : "Địa điểm"}</th>
                                <th>{lang === "en" ? "Slots" : "Khoang"}</th>
                                <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {filteredMachines.map((m) => (
                                <tr key={m.id} style={{ cursor: "pointer" }} onClick={() => setSelectedMapMachineId(m.id)}>
                                    <td style={{ color: "#F5E6AD", fontWeight: 700 }}>{m.id}</td>
                                    <td>{m.name}</td>
                                    <td>{m.slotsReady}</td>
                                    <td>
                                            <span className={m.status === "ONLINE" ? styles.badgeSuccess : m.status === "MAINTENANCE" ? styles.badgeWarning : styles.badgeDanger}>
                                                {formatMachineStatus(m.status)}
                                            </span>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className={styles.sectionCard}>
                    <div className={styles.chartHeader}>
                        <h3 className={styles.chartTitle}>{lang === "en" ? "Maintenance Tickets" : "Phiếu bảo trì"}</h3>
                        <button type="button" onClick={() => router.push("/maintenance")} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.75rem", fontSize: "0.78rem" }}>
                            {lang === "en" ? "View All" : "Xem tất cả"}
                        </button>
                    </div>

                    <div style={{ display: "flex", gap: "0.4rem", marginBottom: "0.75rem" }}>
                        {(["ALL", "OPEN", "IN_PROGRESS", "COMPLETED"] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setMaintenanceFilter(st)}
                                className={styles.secondaryGoldBtn}
                                style={{
                                    padding: "0.3rem 0.6rem",
                                    fontSize: "0.74rem",
                                    borderColor: maintenanceFilter === st ? "#D4AF37" : undefined,
                                    color: maintenanceFilter === st ? "#F5E6AD" : undefined,
                                }}
                            >
                                {st === "ALL" ? (lang === "en" ? "All" : "Tất cả") : formatTicketStatus(st)}
                            </button>
                        ))}
                    </div>

                    <table className={styles.table}>
                        <thead>
                        <tr>
                            <th>{lang === "en" ? "Ticket" : "Mã phiếu"}</th>
                            <th>{lang === "en" ? "Station & Issue" : "Trạm & Lỗi"}</th>
                            <th>{lang === "en" ? "Technician" : "Kỹ thuật viên"}</th>
                            <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                        </tr>
                        </thead>
                        <tbody>
                        {maintenanceTickets
                            .filter((t) => maintenanceFilter === "ALL" || t.status === maintenanceFilter)
                            .map((tk) => (
                                <tr key={tk.id} style={{ cursor: "pointer" }} onClick={() => router.push("/maintenance")}>
                                    <td style={{ color: "#F5E6AD", fontWeight: 700 }}>{tk.id}</td>
                                    <td>
                                        <strong>{tk.kiosk}</strong>
                                        <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{tk.issue}</div>
                                    </td>
                                    <td>{tk.technician}</td>
                                    <td>
                                            <span className={tk.status === "COMPLETED" ? styles.badgeSuccess : tk.status === "IN_PROGRESS" ? styles.badgeWarning : styles.badgeDanger}>
                                                {formatTicketStatus(tk.status)} ({tk.progress}%)
                                            </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* MODAL MÔ PHỎNG XỊT (CHỈ DÀNH CHO OM / TE) */}
            {isSprayModalOpen && canSimulateSpray && (
                <div className={styles.modalOverlay} onClick={() => setIsSprayModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0, fontSize: "1.12rem", fontWeight: 700 }}>
                                {lang === "en" ? "Test Spray (-0.12ml)" : "Mô phỏng xịt (-0.12ml)"}
                            </h3>
                            <button type="button" onClick={() => setIsSprayModalOpen(false)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}>
                                <X size={15} />
                            </button>
                        </div>

                        <div style={{ marginBottom: "0.85rem" }}>
                            <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.4rem" }}>
                                {lang === "en" ? "Online Station" : "Trạm đang hoạt động"}
                            </label>
                            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                                <button
                                    type="button"
                                    onClick={() => setSprayModalKioskId("ALL_ONLINE")}
                                    className={sprayModalKioskId === "ALL_ONLINE" ? styles.primaryGoldBtn : styles.secondaryGoldBtn}
                                    style={{ padding: "0.38rem 0.7rem", fontSize: "0.76rem" }}
                                >
                                    {lang === "en" ? "All" : "Tất cả"}
                                </button>
                                {onlineMachinesList.map((m) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setSprayModalKioskId(m.id)}
                                        className={sprayModalKioskId === m.id ? styles.primaryGoldBtn : styles.secondaryGoldBtn}
                                        style={{ padding: "0.38rem 0.7rem", fontSize: "0.76rem" }}
                                    >
                                        <Cpu size={12} />
                                        <span>{m.id}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div style={{ marginBottom: "1rem", position: "relative" }}>
                            <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.4rem" }}>
                                {lang === "en" ? "Fragrance" : "Mùi hương"}
                            </label>
                            <div className={styles.customSelectHeader} onClick={() => setIsSprayPerfumeMenuOpen(!isSprayPerfumeMenuOpen)}>
                                <span>
                                    {selectedSprayModalProduct
                                        ? `${selectedSprayModalProduct.kioskId} — ${selectedSprayModalProduct.product} (${selectedSprayModalProduct.remainingVolumeMl}ml)`
                                        : "—"}
                                </span>
                                <ChevronDown size={14} color="#D4AF37" />
                            </div>
                            {isSprayPerfumeMenuOpen && (
                                <div className={styles.customDropdownList} style={{ maxHeight: "200px", overflowY: "auto" }}>
                                    {sprayModalFilteredCatalog.map((item) => (
                                        <div
                                            key={`${item.kioskId}-${item.slotNumber}`}
                                            className={`${styles.customDropdownItem} ${selectedSprayModalProduct?.slotNumber === item.slotNumber ? styles.customDropdownItemSelected : ""}`}
                                            onClick={() => { setSprayModalSlotNum(item.slotNumber); setIsSprayPerfumeMenuOpen(false); }}
                                        >
                                            [{item.kioskId}] {item.product} ({item.remainingVolumeMl}ml)
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div style={{ display: "flex", gap: "0.6rem" }}>
                            <button type="button" onClick={() => setIsSprayModalOpen(false)} className={styles.secondaryGoldBtn} style={{ flex: 1 }}>
                                {lang === "en" ? "Cancel" : "Hủy"}
                            </button>
                            <button
                                type="button"
                                disabled={!selectedSprayModalProduct}
                                onClick={() => {
                                    if (!selectedSprayModalProduct) return;
                                    executeTargetedSprayOrder(selectedSprayModalProduct.slotNumber, sprayModalGateway, true);
                                    setIsSprayModalOpen(false);
                                }}
                                className={styles.primaryGoldBtn}
                                style={{ flex: 1.5 }}
                            >
                                <Zap size={14} />
                                <span>{lang === "en" ? "Confirm Spray" : "Xác nhận xịt"}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL CHI TIẾT GIAO DỊCH */}
            {selectedTxDetail && (
                <div className={styles.modalOverlay} onClick={() => setSelectedTxDetail(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>{selectedTxDetail.id}</h3>
                            <button type="button" onClick={() => setSelectedTxDetail(null)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}>
                                <X size={15} />
                            </button>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", fontSize: "0.86rem", marginBottom: "1.2rem" }}>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Product" : "Sản phẩm"}:</span>
                                <strong>{selectedTxDetail.brand} — {selectedTxDetail.product}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Station" : "Trạm"}:</span>
                                <strong>{selectedTxDetail.kiosk}</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Payment" : "Thanh toán"}:</span>
                                <strong>{selectedTxDetail.paymentMethod} • {selectedTxDetail.amount.toLocaleString("vi-VN")} VND</strong>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Status" : "Trạng thái"}:</span>
                                <strong>{formatTxStatus(selectedTxDetail.status)}</strong>
                            </div>
                        </div>
                        <button type="button" onClick={() => setSelectedTxDetail(null)} className={styles.primaryGoldBtn} style={{ width: "100%" }}>
                            {lang === "en" ? "Close" : "Đóng"}
                        </button>
                    </div>
                </div>
            )}

            {/* MODAL CHI TIẾT CẢNH BÁO */}
            {selectedAlertDetail && (
                <div className={styles.modalOverlay} onClick={() => setSelectedAlertDetail(null)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
                            <h3 style={{ margin: 0, color: "#F87171" }}>{selectedAlertDetail.id} — {selectedAlertDetail.type}</h3>
                            <button type="button" onClick={() => setSelectedAlertDetail(null)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}>
                                <X size={15} />
                            </button>
                        </div>
                        <p style={{ fontSize: "0.86rem", color: "#CBD5E1", lineHeight: 1.6, margin: "0 0 1.1rem 0" }}>
                            <strong>{lang === "en" ? "Station" : "Trạm"}:</strong> {selectedAlertDetail.kiosk} ({selectedAlertDetail.location})<br />
                            <strong>{lang === "en" ? "Cause" : "Nguyên nhân"}:</strong> {selectedAlertDetail.cause}<br />
                            <strong>{lang === "en" ? "Action" : "Khuyến nghị"}:</strong> <span style={{ color: "#F5E6AD" }}>{selectedAlertDetail.recommendation}</span>
                        </p>
                        {canOperateAlerts && (
                            <button type="button" onClick={() => handleResolveAlertAndReboot(selectedAlertDetail)} className={styles.primaryGoldBtn} style={{ width: "100%", marginBottom: "0.6rem" }}>
                                <CheckCircle2 size={15} />
                                <span>{lang === "en" ? "Resolve Alert" : "Xác nhận đã xử lý"}</span>
                            </button>
                        )}
                        <button type="button" onClick={() => setSelectedAlertDetail(null)} className={styles.secondaryGoldBtn} style={{ width: "100%" }}>
                            {lang === "en" ? "Close" : "Đóng"}
                        </button>
                    </div>
                </div>
            )}

            {toastBanner && (
                <div style={{ position: "fixed", bottom: "1.5rem", right: "1.5rem", background: "#181D2C", border: "1px solid #D4AF37", padding: "0.85rem 1.15rem", borderRadius: "12px", color: "#F5E6AD", zIndex: 100002, fontWeight: 600, fontSize: "0.84rem", display: "flex", alignItems: "center", gap: "0.55rem" }}>
                    <CheckCircle2 size={16} color="#34D399" />
                    <span>{toastBanner}</span>
                </div>
            )}
        </div>
    );
}