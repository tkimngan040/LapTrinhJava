// noinspection SpellCheckingInspection
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Download,
    Search,
    CheckCircle2,
    AlertCircle,
    RefreshCw,
    BarChart3,
    PieChart,
    Cpu,
    Sparkles,
    ShieldCheck,
    FileSpreadsheet,
    Globe,
    X,
    ChevronDown,
    Check,
} from "lucide-react";
import { useRouter } from "next/navigation";
import styles from "./reports.module.css";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import { getMachines, type MachineResponse } from "@/lib/machines-api";
import { getProducts, type ProductResponse } from "@/lib/products-api";
import {
    getInventoryBottles,
    getInventoryMovements,
    type InventoryBottle,
    type InventoryMovement,
} from "@/lib/inventory-api";
import {
    getReviewQueue,
    getRefunds,
    type ReviewQueueItem,
    type RefundRecord,
} from "@/lib/transactions-api";

export interface ReportRecord {
    id: string;
    dateStr: string;
    timestamp: string;
    kioskCode: string;
    location: string;
    brand: string;
    productName: string;
    slotNumber: number;
    volumeMl: number;
    spraysCount: number;
    amountVnd: number;
    paymentMethod: "VietQR" | "MoMo" | "VNPay" | "ZaloPay";
    status: "DISPENSED" | "PAID" | "PENDING" | "FAILED" | "UNCERTAIN" | "REFUNDED";
}

function toLocalYmd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDaysToYmd(ymd: string, deltaDays: number): string {
    const [y, m, d] = ymd.split("-").map(Number);
    return toLocalYmd(new Date(y, (m || 1) - 1, (d || 1) + deltaDays));
}

function formatShortDdMm(ymd: string): string {
    const p = ymd.split("-");
    return p.length === 3 ? `${p[2]}/${p[1]}` : ymd;
}

function extractYmd(iso?: string | null, fallback?: string): string {
    if (!iso) return fallback || toLocalYmd(new Date());
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
        return toLocalYmd(parsed);
    }
    if (iso.includes("T")) return iso.split("T")[0];
    return fallback || toLocalYmd(new Date());
}

function normalizePaymentMethod(raw?: string | null): ReportRecord["paymentMethod"] {
    const u = String(raw || "").toUpperCase();
    if (u.includes("MOMO")) return "MoMo";
    if (u.includes("VNPAY")) return "VNPay";
    if (u.includes("ZALO")) return "ZaloPay";
    return "VietQR";
}

const isExactMatch = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

const AUDIT_LOGS_STORAGE_KEY = "scentstation_audit_logs_v2";
const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

type ReportTab = "OVERVIEW" | "SALES" | "MACHINES" | "PRODUCTS" | "AUDIT";
type QuickDatePreset = "TODAY" | "THIS_WEEK" | "THIS_MONTH" | "LAST_30_DAYS";

export default function ReportsPage() {
    const router = useRouter();
    const filterBarRef = useRef<HTMLDivElement | null>(null);
    const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
    const defaultStart30d = useMemo(() => addDaysToYmd(todayYmd, -29), [todayYmd]);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [reportRecords, setReportRecords] = useState<ReportRecord[]>([]);
    const [apiMachines, setApiMachines] = useState<MachineResponse[]>([]);
    const [apiProducts, setApiProducts] = useState<ProductResponse[]>([]);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

    const [startDate, setStartDate] = useState<string>(defaultStart30d);
    const [endDate, setEndDate] = useState<string>(todayYmd);
    const [quickPreset, setQuickPreset] = useState<QuickDatePreset>("LAST_30_DAYS");
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedBrand, setSelectedBrand] = useState<string>("ALL");
    const [selectedKiosk, setSelectedKiosk] = useState<string>("ALL");
    const [activeTab, setActiveTab] = useState<ReportTab>("OVERVIEW");
    const [openDropdown, setOpenDropdown] = useState<"BRAND" | "KIOSK" | null>(null);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Phân quyền chuẩn theo src/lib/rbac.ts
    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canExport = roleConfig.canExportReport;

    useEffect(() => {
        const handleOutside = (e: MouseEvent) => {
            if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) setOpenDropdown(null);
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

    const formatStatus = (st: string) => {
        const key = String(st || "").toUpperCase();
        const map: Record<string, { en: string; vi: string }> = {
            DISPENSED: { en: "Dispensed", vi: "Đã phun" },
            COMPLETED: { en: "Completed", vi: "Hoàn tất" },
            PAID: { en: "Paid", vi: "Đã trả" },
            PENDING: { en: "Pending", vi: "Đang chờ" },
            FAILED: { en: "Failed", vi: "Thất bại" },
            UNCERTAIN: { en: "Uncertain", vi: "Chờ đối soát" },
            REFUND_PENDING: { en: "Refund Pending", vi: "Chờ hoàn tiền" },
            REFUNDED: { en: "Refunded", vi: "Đã hoàn tiền" },
            CANCELLED: { en: "Cancelled", vi: "Đã hủy" },
            EXPIRED: { en: "Expired", vi: "Hết hạn" },
        };
        return map[key]?.[lang] || st;
    };

    const handleApplyPreset = useCallback((preset: QuickDatePreset) => {
        const now = new Date();
        const todayStr = toLocalYmd(now);
        setQuickPreset(preset);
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
        } else {
            setStartDate(addDaysToYmd(todayStr, -29));
            setEndDate(todayStr);
        }
    }, []);

    const loadReports = useCallback(async () => {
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
                bottlesRes,
                movementsRes,
                reviewQueueRes,
                refundsRes,
            ] = await Promise.allSettled([
                getMachines(),
                getProducts(),
                getInventoryBottles(),
                getInventoryMovements(),
                getReviewQueue(),
                getRefunds(),
            ]);

            const machines: MachineResponse[] = machinesRes.status === "fulfilled" ? machinesRes.value : [];
            const products: ProductResponse[] = productsRes.status === "fulfilled" ? productsRes.value : [];
            const bottles: InventoryBottle[] = bottlesRes.status === "fulfilled" ? bottlesRes.value : [];
            const movements: InventoryMovement[] = movementsRes.status === "fulfilled" ? movementsRes.value : [];
            const reviewQueue: ReviewQueueItem[] = reviewQueueRes.status === "fulfilled" ? reviewQueueRes.value : [];
            const refunds: RefundRecord[] = refundsRes.status === "fulfilled" ? refundsRes.value : [];

            setApiMachines(machines);
            setApiProducts(products);

            const machineById = new Map<number, MachineResponse>();
            const machineByDevice = new Map<string, MachineResponse>();
            machines.forEach((m) => {
                machineById.set(m.id, m);
                if (m.deviceIdentity) machineByDevice.set(m.deviceIdentity.toLowerCase(), m);
                if (m.serialNumber) machineByDevice.set(m.serialNumber.toLowerCase(), m);
            });

            const productById = new Map<number, ProductResponse>();
            const productByName = new Map<string, ProductResponse>();
            const brandById = new Map<number, string>();
            products.forEach((p) => {
                productById.set(p.id, p);
                productByName.set(p.name.trim().toLowerCase(), p);
                brandById.set(p.brandId, p.brandName);
            });
            machines.forEach((m) => {
                if (!brandById.has(m.brandId)) brandById.set(m.brandId, m.brandName);
            });

            const bottleById = new Map<number, InventoryBottle>();
            bottles.forEach((b) => bottleById.set(b.id, b));

            const records: ReportRecord[] = [];
            const seenIds = new Set<string>();

            // 1. Dispense / sale inventory movements
            movements
                .filter((mv) => {
                    const t = String(mv.movementType || "").toUpperCase();
                    return t.includes("DISPENSE") || t.includes("SALE") || t.includes("SPRAY") || mv.quantityAfterMl < mv.quantityBeforeMl;
                })
                .forEach((mv) => {
                    const id = `MOV-${mv.id}`;
                    if (seenIds.has(id)) return;
                    seenIds.add(id);
                    const bottle = bottleById.get(mv.bottleId);
                    const prod = bottle ? productById.get(bottle.productId) : undefined;
                    const machine = mv.machineId ? machineById.get(mv.machineId) : undefined;
                    const dateStr = extractYmd(mv.performedAt, todayYmd);
                    const deducted = Math.max(0.12, Number((mv.quantityBeforeMl - mv.quantityAfterMl).toFixed(2)));
                    records.push({
                        id,
                        dateStr,
                        timestamp: new Date(mv.performedAt).toLocaleString("vi-VN"),
                        kioskCode: machine?.deviceIdentity || machine?.serialNumber || (mv.machineId ? `Machine #${mv.machineId}` : "Kiosk"),
                        location: machine?.locationName || machine?.brandName || "—",
                        brand: prod?.brandName || machine?.brandName || "ScentStation",
                        productName: prod?.name || `Bottle #${mv.bottleId}`,
                        slotNumber: mv.slotId ?? 1,
                        volumeMl: deducted,
                        spraysCount: 1,
                        amountVnd: Number(prod?.pricePerSpray ?? 15000),
                        paymentMethod: "VietQR",
                        status: "DISPENSED",
                    });
                });

            // 2. Review queue orders (UNCERTAIN / FAILED)
            reviewQueue.forEach((item) => {
                const id = `ORD-${item.orderId}`;
                if (seenIds.has(id)) return;
                seenIds.add(id);
                const machine = machineByDevice.get(item.deviceId.toLowerCase());
                const prod = productByName.get(item.productName.trim().toLowerCase());
                const dateStr = extractYmd(item.createdAt, todayYmd);
                records.push({
                    id,
                    dateStr,
                    timestamp: new Date(item.createdAt).toLocaleString("vi-VN"),
                    kioskCode: item.deviceId,
                    location: machine?.locationName || machine?.brandName || "—",
                    brand: prod?.brandName || machine?.brandName || "ScentStation",
                    productName: item.productName,
                    slotNumber: item.slotNumber,
                    volumeMl: 0,
                    spraysCount: 0,
                    amountVnd: 0,
                    paymentMethod: "VietQR",
                    status: item.status,
                });
            });

            // 3. Refund records
            refunds.forEach((ref) => {
                const id = ref.refundReference || `REF-${ref.id}`;
                if (seenIds.has(id)) return;
                seenIds.add(id);
                const dateStr = extractYmd(ref.createdAt, todayYmd);
                const brandName = brandById.get(ref.brandId) || `Brand #${ref.brandId}`;
                records.push({
                    id,
                    dateStr,
                    timestamp: new Date(ref.createdAt).toLocaleString("vi-VN"),
                    kioskCode: `Order #${ref.orderId}`,
                    location: brandName,
                    brand: brandName,
                    productName: ref.reason || `Refund #${ref.id}`,
                    slotNumber: 0,
                    volumeMl: 0,
                    spraysCount: 0,
                    amountVnd: 0,
                    paymentMethod: normalizePaymentMethod(ref.provider),
                    status: ref.status === "COMPLETED" ? "REFUNDED" : "FAILED",
                });
            });

            setReportRecords(records);

            const rawAudit = localStorage.getItem(AUDIT_LOGS_STORAGE_KEY);
            if (rawAudit) {
                const parsedAudit = JSON.parse(rawAudit);
                if (Array.isArray(parsedAudit)) setAuditLogs(parsedAudit);
            }
        } catch {
            // Safe fallback
        } finally {
            setIsRefreshing(false);
        }
    }, [todayYmd]);

    useEffect(() => {
        void loadReports();
        const handleSync = () => void loadReports();
        window.addEventListener("storage", handleSync);
        window.addEventListener("focus", handleSync);
        window.addEventListener("scentstation-sync", handleSync);
        return () => {
            window.removeEventListener("storage", handleSync);
            window.removeEventListener("focus", handleSync);
            window.removeEventListener("scentstation-sync", handleSync);
        };
    }, [loadReports]);

    const uniqueBrands = useMemo(() => {
        const set = new Set<string>();
        reportRecords.forEach((r) => set.add(r.brand));
        apiProducts.forEach((p) => set.add(p.brandName));
        apiMachines.forEach((m) => set.add(m.brandName));
        return Array.from(set).sort();
    }, [reportRecords, apiProducts, apiMachines]);

    const uniqueKiosks = useMemo(() => {
        const set = new Set<string>();
        reportRecords.forEach((r) => set.add(r.kioskCode));
        apiMachines.forEach((m) => set.add(m.deviceIdentity || m.serialNumber));
        return Array.from(set).sort();
    }, [reportRecords, apiMachines]);

    const effectiveBrand = lockedBrandScope || selectedBrand;

    const filteredReports = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return reportRecords.filter((r) => {
            const matchDate = r.dateStr >= startDate && r.dateStr <= endDate;
            const matchBrand = effectiveBrand === "ALL" || isExactMatch(r.brand, effectiveBrand);
            const matchKiosk = selectedKiosk === "ALL" || isExactMatch(r.kioskCode, selectedKiosk);
            const matchQ = !q || r.id.toLowerCase().includes(q) || r.productName.toLowerCase().includes(q) || r.brand.toLowerCase().includes(q) || r.kioskCode.toLowerCase().includes(q);
            return matchDate && matchBrand && matchKiosk && matchQ;
        });
    }, [reportRecords, startDate, endDate, effectiveBrand, selectedKiosk, searchQuery]);

    const kpiMetrics = useMemo(() => {
        const ok = filteredReports.filter((r) => r.status === "DISPENSED" || r.status === "PAID");
        const activeStationsCount =
            filteredReports.length > 0
                ? new Set(filteredReports.map((r) => r.kioskCode)).size
                : apiMachines.length;
        const activeBrandsCount =
            filteredReports.length > 0
                ? new Set(filteredReports.map((r) => r.brand)).size
                : new Set([...apiProducts.map((p) => p.brandName), ...apiMachines.map((m) => m.brandName)]).size;
        return {
            revenue: ok.reduce((s, r) => s + r.amountVnd, 0),
            orders: filteredReports.length,
            sprays: ok.reduce((s, r) => s + r.spraysCount, 0),
            stations: activeStationsCount,
            brands: activeBrandsCount,
        };
    }, [filteredReports, apiMachines, apiProducts]);

    const trendBars = useMemo(() => {
        const ok = filteredReports.filter((r) => r.status === "DISPENSED" || r.status === "PAID");
        const arr: { label: string; rev: number; sp: number }[] = [];
        for (let i = 6; i >= 0; i--) {
            const d = addDaysToYmd(endDate, -i);
            const rows = ok.filter((r) => r.dateStr === d);
            arr.push({ label: formatShortDdMm(d), rev: rows.reduce((s, r) => s + r.amountVnd, 0), sp: rows.reduce((s, r) => s + r.spraysCount, 0) });
        }
        const maxRev = Math.max(...arr.map((a) => a.rev), 15000);
        return arr.map((a) => ({ ...a, pct: a.rev === 0 ? 8 : Math.max(18, Math.round((a.rev / maxRev) * 92)) }));
    }, [filteredReports, endDate]);

    const brandBreakdown = useMemo(() => {
        const map = new Map<string, { brand: string; rev: number; sp: number }>();
        filteredReports.filter((r) => r.status === "DISPENSED" || r.status === "PAID").forEach((r) => {
            const cur = map.get(r.brand) || { brand: r.brand, rev: 0, sp: 0 };
            cur.rev += r.amountVnd;
            cur.sp += r.spraysCount;
            map.set(r.brand, cur);
        });
        return Array.from(map.values()).sort((a, b) => b.rev - a.rev);
    }, [filteredReports]);

    const handleExportCSV = () => {
        if (!canExport) return;
        const header = "Order ID;Timestamp;Station;Brand;Product;Sprays;Amount (VND);Status\n";
        const rows = filteredReports.map((r) => `"${r.id}";"${r.timestamp}";"${r.kioskCode}";"${r.brand}";"${r.productName}";"${r.spraysCount}";"${r.amountVnd}";"${r.status}"`).join("\n");
        const blob = new Blob(["\ufeff" + header + rows], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "ScentStation_Reports.csv";
        link.click();
        showToast(lang === "en" ? `Exported ${filteredReports.length} rows.` : `Đã xuất ${filteredReports.length} dòng báo cáo ra CSV.`);
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no" onClick={() => setOpenDropdown(null)}>
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Reports" : "Báo cáo & Thống kê"}</h1>
                        <div className={styles.scopeBadge}>
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                        </div>
                    </div>

                    <div style={{ display: "flex", gap: "0.55rem", alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => void loadReports()}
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

                        {canExport && (
                            <button type="button" onClick={handleExportCSV} className={styles.exportButton}>
                                <Download size={14} />
                                <span>{lang === "en" ? "Export CSV" : "Xuất CSV"}</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* 5 KPI */}
                <div className={styles.kpiGrid5}>
                    <div className={styles.kpiCard} onClick={() => setActiveTab("SALES")}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Recognized Revenue" : "Doanh thu ghi nhận"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#F5E6AD", marginTop: "0.2rem" }}>{kpiMetrics.revenue.toLocaleString("vi-VN")} VND</div>
                    </div>
                    <div className={styles.kpiCard} onClick={() => setActiveTab("OVERVIEW")}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Total Orders" : "Tổng đơn hàng"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, marginTop: "0.2rem" }}>{kpiMetrics.orders}</div>
                    </div>
                    <div className={styles.kpiCard} onClick={() => setActiveTab("PRODUCTS")}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Verified Sprays" : "Lượt xịt xác thực"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#34D399", marginTop: "0.2rem" }}>{kpiMetrics.sprays}</div>
                    </div>
                    <div className={styles.kpiCard} onClick={() => setActiveTab("MACHINES")}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Active Stations" : "Trạm phát sinh"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#38BDF8", marginTop: "0.2rem" }}>{kpiMetrics.stations}</div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Active Brands" : "Thương hiệu"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, marginTop: "0.2rem" }}>{kpiMetrics.brands}</div>
                    </div>
                </div>
            </div>

            {/* BỘ LỌC */}
            <div className={styles.filterBar} ref={filterBarRef} onClick={(e) => e.stopPropagation()}>
                <div className={styles.searchWrapper}>
                    <Search className={styles.searchIcon} />
                    <input
                        type="text"
                        placeholder={lang === "en" ? "Search order ID, product, station..." : "Tìm mã đơn, sản phẩm, trạm..."}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className={styles.searchInput}
                    />
                    {searchQuery && <button type="button" onClick={() => setSearchQuery("")} style={{ position: "absolute", right: "0.6rem", background: "none", border: "none", color: "#94A3B8", cursor: "pointer" }}><X size={14} /></button>}
                </div>

                <div style={{ display: "inline-flex", gap: "0.2rem", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "9px", padding: "0.2rem" }}>
                    {(
                        [
                            { id: "TODAY", label: lang === "en" ? "Today" : "Hôm nay" },
                            { id: "THIS_WEEK", label: lang === "en" ? "Week" : "Tuần này" },
                            { id: "THIS_MONTH", label: lang === "en" ? "Month" : "Tháng này" },
                            { id: "LAST_30_DAYS", label: lang === "en" ? "30d" : "30 ngày" },
                        ] as const
                    ).map((p) => (
                        <button key={p.id} type="button" onClick={() => handleApplyPreset(p.id)} style={{ padding: "0.34rem 0.6rem", borderRadius: "7px", border: "none", fontSize: "0.76rem", fontWeight: 600, cursor: "pointer", background: quickPreset === p.id ? "#D4AF37" : "transparent", color: quickPreset === p.id ? "#090A0F" : "#CBD5E1" }}>
                            {p.label}
                        </button>
                    ))}
                </div>

                {!lockedBrandScope && (
                    <div className={styles.customDropdownWrap}>
                        <button type="button" onClick={() => setOpenDropdown(openDropdown === "BRAND" ? null : "BRAND")} className={styles.customDropdownTrigger}>
                            <span>{selectedBrand === "ALL" ? (lang === "en" ? "All Brands" : "Tất cả thương hiệu") : selectedBrand}</span>
                            <ChevronDown size={13} color="#D4AF37" />
                        </button>
                        {openDropdown === "BRAND" && (
                            <div className={styles.customDropdownMenu}>
                                <button type="button" onClick={() => { setSelectedBrand("ALL"); setOpenDropdown(null); }} className={styles.customDropdownItem}>{lang === "en" ? "All Brands" : "Tất cả thương hiệu"}</button>
                                {uniqueBrands.map((b) => <button key={b} type="button" onClick={() => { setSelectedBrand(b); setOpenDropdown(null); }} className={styles.customDropdownItem}>{b}</button>)}
                            </div>
                        )}
                    </div>
                )}

                <div className={styles.customDropdownWrap}>
                    <button type="button" onClick={() => setOpenDropdown(openDropdown === "KIOSK" ? null : "KIOSK")} className={styles.customDropdownTrigger}>
                        <span>{selectedKiosk === "ALL" ? (lang === "en" ? "All Stations" : "Tất cả trạm") : selectedKiosk}</span>
                        <ChevronDown size={13} color="#D4AF37" />
                    </button>
                    {openDropdown === "KIOSK" && (
                        <div className={styles.customDropdownMenu}>
                            <button type="button" onClick={() => { setSelectedKiosk("ALL"); setOpenDropdown(null); }} className={styles.customDropdownItem}>{lang === "en" ? "All Stations" : "Tất cả trạm"}</button>
                            {uniqueKiosks.map((k) => (
                                <button key={k} type="button" onClick={() => { setSelectedKiosk(k); setOpenDropdown(null); }} className={`${styles.customDropdownItem} ${selectedKiosk === k ? styles.customDropdownItemActive : ""}`}>
                                    <span>{k}</span>
                                    {selectedKiosk === k && <Check size={13} color="#D4AF37" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {(searchQuery || (!lockedBrandScope && selectedBrand !== "ALL") || selectedKiosk !== "ALL") && (
                    <button type="button" onClick={() => { setSearchQuery(""); if (!lockedBrandScope) setSelectedBrand("ALL"); setSelectedKiosk("ALL"); handleApplyPreset("LAST_30_DAYS"); }} className={styles.secondaryGoldBtn}>
                        <RefreshCw size={13} /><span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                    </button>
                )}
            </div>

            {/* TABS */}
            <div className={styles.categoryTabsBar}>
                {[
                    { id: "OVERVIEW", label: lang === "en" ? "Overview" : "Tổng quan", icon: BarChart3 },
                    { id: "SALES", label: lang === "en" ? "Sales" : "Doanh thu", icon: Sparkles },
                    { id: "MACHINES", label: lang === "en" ? "Stations" : "Đội máy", icon: Cpu },
                    { id: "PRODUCTS", label: lang === "en" ? "Products" : "Sản phẩm", icon: PieChart },
                    ...(currentRole === "PSA" ? [{ id: "AUDIT", label: lang === "en" ? "Audit Trail" : "Nhật ký", icon: ShieldCheck }] : []),
                ].map((t) => {
                    const Icon = t.icon;
                    return (
                        <button key={t.id} type="button" onClick={() => setActiveTab(t.id as ReportTab)} className={`${styles.categoryTabBtn} ${activeTab === t.id ? styles.categoryTabBtnActive : ""}`}>
                            <Icon size={14} /><span>{t.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* BIỂU ĐỒ XU HƯỚNG & THƯƠNG HIỆU */}
            {activeTab !== "AUDIT" && (
                <div className={styles.analyticsGrid2}>
                    <div className={styles.analyticsCard}>
                        <h3 className={styles.cardTitle} style={{ marginBottom: "0.75rem" }}>{lang === "en" ? "7-Day Revenue Trend" : "Xu hướng doanh thu 7 ngày"}</h3>
                        <div style={{ height: "165px", display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "0.55rem", alignItems: "end", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingTop: "1rem" }}>
                            {trendBars.map((b) => (
                                <div key={b.label} style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center" }}>
                                    <span style={{ fontSize: "0.7rem", color: "#F5E6AD", marginBottom: "4px" }}>{(b.rev / 1000).toFixed(0)}k</span>
                                    <div style={{ width: "100%", height: `${b.pct}%`, background: "#D4AF37", borderRadius: "6px 6px 2px 2px" }} />
                                    <span style={{ fontSize: "0.7rem", color: "#94A3B8", marginTop: "5px" }}>{b.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className={styles.analyticsCard}>
                        <h3 className={styles.cardTitle} style={{ marginBottom: "0.75rem" }}>{lang === "en" ? "Revenue by Brand" : "Doanh thu theo thương hiệu"}</h3>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: "175px", overflowY: "auto" }}>
                            {brandBreakdown.map((item) => (
                                <div key={item.brand} style={{ display: "flex", justifyContent: "space-between", padding: "0.5rem 0.7rem", borderRadius: "8px", background: "#0B0D14", fontSize: "0.82rem" }}>
                                    <strong>{item.brand}</strong>
                                    <strong style={{ color: "#F5E6AD" }}>{item.rev.toLocaleString("vi-VN")} VND ({item.sp})</strong>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* BẢNG NHẬT KÝ (CHỈ PSA) HOẶC SỔ CÁI GIAO DỊCH */}
            {activeTab === "AUDIT" && currentRole === "PSA" ? (
                <div className={styles.tableCard}>
                    <h3 className={styles.cardTitle} style={{ marginBottom: "0.75rem" }}>{lang === "en" ? "System Audit Trail" : "Nhật ký kiểm toán hệ thống"}</h3>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                            <tr>
                                <th>ID</th>
                                <th>{lang === "en" ? "Time" : "Thời điểm"}</th>
                                <th>{lang === "en" ? "Actor" : "Người thực hiện"}</th>
                                <th>{lang === "en" ? "Action" : "Hành động"}</th>
                                <th>{lang === "en" ? "Target" : "Đối tượng"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {auditLogs.slice(0, 25).map((log, i) => (
                                <tr key={log.id || i}>
                                    <td className={styles.tableCell} style={{ color: "#F5E6AD", fontWeight: 700 }}>{log.id}</td>
                                    <td className={styles.tableCell} style={{ color: "#94A3B8" }}>{String(log.timestamp || "").replace("T", " ").slice(0, 19)}</td>
                                    <td className={styles.tableCell}><strong>{log.actor}</strong></td>
                                    <td className={styles.tableCell} style={{ color: "#34D399", fontWeight: 700 }}>{log.action}</td>
                                    <td className={styles.tableCell}>{log.entityId || log.target}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className={styles.tableCard}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                        <h3 className={styles.cardTitle}>
                            <FileSpreadsheet size={16} color="#D4AF37" style={{ display: "inline", marginRight: "6px" }} />
                            {lang === "en" ? `Report Ledger (${filteredReports.length})` : `Chi tiết báo cáo (${filteredReports.length})`}
                        </h3>
                        <button type="button" onClick={() => router.push("/transactions")} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.7rem", fontSize: "0.76rem" }}>
                            {lang === "en" ? "Open Transactions" : "Mở sổ giao dịch"}
                        </button>
                    </div>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                            <tr>
                                <th>{lang === "en" ? "Order ID" : "Mã đơn"}</th>
                                <th>{lang === "en" ? "Time" : "Thời điểm"}</th>
                                <th>{lang === "en" ? "Station" : "Trạm"}</th>
                                <th>{lang === "en" ? "Brand" : "Thương hiệu"}</th>
                                <th>{lang === "en" ? "Product" : "Sản phẩm"}</th>
                                <th style={{ textAlign: "right" }}>{lang === "en" ? "Revenue" : "Doanh thu"}</th>
                                <th style={{ textAlign: "center" }}>{lang === "en" ? "Status" : "Trạng thái"}</th>
                            </tr>
                            </thead>
                            <tbody>
                            {filteredReports.map((row) => (
                                <tr key={row.id}>
                                    <td className={styles.tableCell} style={{ color: "#F5E6AD", fontWeight: 700 }}>{row.id}</td>
                                    <td className={styles.tableCell} style={{ color: "#94A3B8" }}>{row.timestamp}</td>
                                    <td className={styles.tableCell}><strong>{row.kioskCode}</strong></td>
                                    <td className={styles.tableCell}>{row.brand}</td>
                                    <td className={styles.tableCell}><strong>{row.productName}</strong></td>
                                    <td className={styles.tableCell} style={{ textAlign: "right", fontWeight: 700, color: row.amountVnd > 0 ? "#F5E6AD" : "#F87171" }}>{row.amountVnd.toLocaleString("vi-VN")} VND</td>
                                    <td className={styles.tableCell} style={{ textAlign: "center" }}>
                                            <span className={row.status === "DISPENSED" || row.status === "PAID" ? styles.badgeSuccess : row.status === "REFUNDED" || row.status === "UNCERTAIN" ? styles.badgeWarning : styles.badgeFailed}>
                                                {row.status === "DISPENSED" || row.status === "PAID" ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                                                <span>{formatStatus(row.status)}</span>
                                            </span>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {toastMessage && (
                <div style={{ position: "fixed", bottom: "1.5rem", right: "1.5rem", background: "#181D2C", border: "1px solid #D4AF37", borderRadius: "12px", padding: "0.85rem 1.15rem", color: "#F5E6AD", fontWeight: 600, fontSize: "0.84rem", display: "flex", alignItems: "center", gap: "0.55rem", zIndex: 99999 }}>
                    <CheckCircle2 size={16} color="#34D399" />
                    <span>{toastMessage}</span>
                </div>
            )}
        </div>
    );
}