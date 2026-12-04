// noinspection SpellCheckingInspection
"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import styles from "./inventory.module.css";
import {
    Search,
    AlertTriangle,
    RefreshCw,
    Plus,
    ArrowLeftRight,
    Droplets,
    Cpu,
    Warehouse,
    History,
    X,
    ArrowUpRight,
    CheckCircle2,
    Layers,
    Download,
    Globe,
    Package,
    FlaskConical,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import LuxurySelect from "@/components/ui/LuxurySelect";
import {
    BottleStatus,
    InventoryBatch,
    InventoryBottle,
    InventoryMovement,
    adjustInventoryBottle,
    beginSlotService,
    changeInventoryBottleStatus,
    getInventoryBatches,
    getInventoryBottles,
    getInventoryMovements,
    receiveInventoryBatch,
    refillInventoryBottle,
    registerInventoryBottle,
} from "@/lib/inventory-api";
import { ProductResponse, getProducts } from "@/lib/products-api";
import { MachineResponse, getMachines } from "@/lib/machines-api";

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";
const LOW_STOCK_THRESHOLD_ML = 15;

type InventoryTab = "ALL" | "MACHINE_STOCK" | "WAREHOUSE_STOCK" | "BATCHES" | "MOVEMENTS";
type SummaryFilter = "ALL" | "LOW_STOCK" | "IN_MACHINES" | "IN_WAREHOUSE";
type ManageActionType = "MANUAL_ADJUSTMENT" | "DAMAGE_DISPOSAL" | "MARK_EXPIRED" | "QUICK_REFILL";

interface EnrichedBottle {
    bottle: InventoryBottle;
    productName: string;
    brandName: string;
    imageUrl: string;
    batchNumber: string;
    machineLabel: string;
    locationLabel: string;
    slotLabel: string;
    pct: number;
    isLow: boolean;
}

const isExactMatch = (a: string, b: string): boolean =>
    a.trim().toLowerCase() === b.trim().toLowerCase();

function formatDate(value: string | null, lang: "en" | "vi"): string {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleDateString(lang === "en" ? "en-US" : "vi-VN");
}

function formatDateTime(value: string | null, lang: "en" | "vi"): string {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleString(lang === "en" ? "en-US" : "vi-VN");
}

export default function InventoryPage() {
    const router = useRouter();

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [bottles, setBottles] = useState<InventoryBottle[]>([]);
    const [batches, setBatches] = useState<InventoryBatch[]>([]);
    const [movements, setMovements] = useState<InventoryMovement[]>([]);
    const [products, setProducts] = useState<ProductResponse[]>([]);
    const [machines, setMachines] = useState<MachineResponse[]>([]);

    const [loading, setLoading] = useState<boolean>(true);
    const [saving, setSaving] = useState<boolean>(false);
    const [apiError, setApiError] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedBrand, setSelectedBrand] = useState<string>("ALL");
    const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
    const [activeTab, setActiveTab] = useState<InventoryTab>("ALL");
    const [summaryFilter, setSummaryFilter] = useState<SummaryFilter>("ALL");

    const [selectedBottleId, setSelectedBottleId] = useState<number | null>(null);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Modal 1: Receive Batch
    const [isReceiveBatchOpen, setIsReceiveBatchOpen] = useState<boolean>(false);
    const [batchProductId, setBatchProductId] = useState<string>("");
    const [batchNumber, setBatchNumber] = useState<string>("");
    const [batchQty, setBatchQty] = useState<number>(5);
    const [batchReceivedDate, setBatchReceivedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
    const [batchExpiryDate, setBatchExpiryDate] = useState<string>("");
    const [modalError, setModalError] = useState<string>("");

    // Modal 2: Register Bottle into Batch
    const [isRegisterBottleOpen, setIsRegisterBottleOpen] = useState<boolean>(false);
    const [regBatchId, setRegBatchId] = useState<string>("");
    const [regBottleCode, setRegBottleCode] = useState<string>("");
    const [regInitialMl, setRegInitialMl] = useState<number>(100);

    // Modal 3: Adjust / Status / Refill Bottle
    const [isManageStockOpen, setIsManageStockOpen] = useState<boolean>(false);
    const [manageType, setManageType] = useState<ManageActionType>("MANUAL_ADJUSTMENT");
    const [manageBottleId, setManageBottleId] = useState<string>("");
    const [manageVolumeMl, setManageVolumeMl] = useState<number>(50);
    const [manageReason, setManageReason] = useState<string>("");

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canManageInventory =
        roleConfig.canManageInventory ||
        currentRole === "PSA" ||
        currentRole === "BA" ||
        currentRole === "OM";
    const canAdjustStock =
        roleConfig.canAdjustStock ||
        currentRole === "PSA" ||
        currentRole === "BA" ||
        currentRole === "OM";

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

    const formatBottleStatus = (st: BottleStatus) => {
        const map: Record<BottleStatus, { en: string; vi: string }> = {
            INSTALLED: { en: "Installed", vi: "Đã lắp" },
            AVAILABLE: { en: "Available", vi: "Sẵn dùng" },
            NEARLY_EMPTY: { en: "Low Stock", vi: "Gần cạn" },
            EMPTY: { en: "Empty", vi: "Hết bình" },
            DAMAGED: { en: "Damaged", vi: "Hỏng" },
            EXPIRED: { en: "Expired", vi: "Hết hạn" },
        };
        return map[st]?.[lang] || st;
    };

    const loadSessionContext = useCallback(() => {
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
                if (resolvedRole === "BA" && scope) {
                    setLockedBrandScope(scope);
                    setSelectedBrand(scope);
                } else {
                    setLockedBrandScope(null);
                }
            }
        } catch {
            // Safe fallback
        }
    }, []);

    const fetchInventoryData = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setApiError(null);
        const [bottlesRes, batchesRes, movementsRes, productsRes, machinesRes] = await Promise.allSettled([
            getInventoryBottles(),
            getInventoryBatches(),
            getInventoryMovements(),
            getProducts(),
            getMachines(),
        ]);

        const errors: string[] = [];
        if (bottlesRes.status === "fulfilled") {
            setBottles(bottlesRes.value);
        } else {
            errors.push(bottlesRes.reason instanceof Error ? bottlesRes.reason.message : "Failed to load bottles");
        }
        if (batchesRes.status === "fulfilled") {
            setBatches(batchesRes.value);
        } else {
            errors.push(batchesRes.reason instanceof Error ? batchesRes.reason.message : "Failed to load batches");
        }
        if (movementsRes.status === "fulfilled") {
            setMovements(movementsRes.value);
        } else {
            errors.push(movementsRes.reason instanceof Error ? movementsRes.reason.message : "Failed to load movements");
        }
        if (productsRes.status === "fulfilled") {
            setProducts(productsRes.value);
        }
        if (machinesRes.status === "fulfilled") {
            setMachines(machinesRes.value);
        }

        if (errors.length > 0) {
            setApiError(errors[0]);
        }
        if (!silent) setLoading(false);
    }, []);

    useEffect(() => {
        loadSessionContext();
        void fetchInventoryData(false);
    }, [loadSessionContext, fetchInventoryData]);

    const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);
    const machineMap = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines]);
    const bottleMap = useMemo(() => new Map(bottles.map((b) => [b.id, b])), [bottles]);

    const enrichedBottles = useMemo<EnrichedBottle[]>(() => {
        return bottles.map((bottle) => {
            const product = productMap.get(bottle.productId);
            const batch = batchMap.get(bottle.batchId);
            const machine = bottle.machineId !== null ? machineMap.get(bottle.machineId) : undefined;
            const cap = Math.max(1, bottle.initialQuantityMl || 100);
            const pct = Math.max(0, Math.min(100, Math.round((bottle.remainingQuantityMl / cap) * 100)));
            const isLow =
                bottle.status === "NEARLY_EMPTY" ||
                bottle.status === "EMPTY" ||
                (bottle.status === "INSTALLED" && bottle.remainingQuantityMl <= LOW_STOCK_THRESHOLD_ML);

            return {
                bottle,
                productName: product?.name || `Product #${bottle.productId}`,
                brandName: product?.brandName || "ScentStation",
                imageUrl: product?.imageUrl || "/images/acqua-di-gio.jpg",
                batchNumber: batch?.batchNumber || `Batch #${bottle.batchId}`,
                machineLabel:
                    machine?.deviceIdentity ||
                    (bottle.machineId !== null ? `Machine #${bottle.machineId}` : lang === "en" ? "Warehouse" : "Kho dự trữ"),
                locationLabel: machine?.locationName || (bottle.machineId !== null ? "" : lang === "en" ? "Central Stock" : "Sẵn trong kho"),
                slotLabel: bottle.slotId !== null ? `Slot #${bottle.slotId}` : "—",
                pct,
                isLow,
            };
        });
    }, [bottles, productMap, batchMap, machineMap, lang]);

    const selectedItem = useMemo(
        () => enrichedBottles.find((item) => item.bottle.id === selectedBottleId) || null,
        [enrichedBottles, selectedBottleId]
    );

    const uniqueBrands = useMemo(
        () => Array.from(new Set(enrichedBottles.map((i) => i.brandName))).sort(),
        [enrichedBottles]
    );
    const effectiveBrand = lockedBrandScope || selectedBrand;

    const overviewMetrics = useMemo(() => {
        const inMachines = enrichedBottles.filter((i) => i.bottle.slotId !== null || i.bottle.status === "INSTALLED");
        const inWarehouse = enrichedBottles.filter((i) => i.bottle.status === "AVAILABLE" && i.bottle.slotId === null);
        const lowCount = enrichedBottles.filter((i) => i.isLow).length;
        const machineMl = +inMachines.reduce((s, i) => s + i.bottle.remainingQuantityMl, 0).toFixed(2);
        const whMl = +inWarehouse.reduce((s, i) => s + i.bottle.remainingQuantityMl, 0).toFixed(2);
        const totalVolumeMl = +enrichedBottles.reduce((s, i) => s + i.bottle.remainingQuantityMl, 0).toFixed(2);
        return {
            totalBottles: enrichedBottles.length,
            totalVolumeMl,
            lowCount,
            machineMl,
            whMl,
        };
    }, [enrichedBottles]);

    const filteredBottles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return enrichedBottles.filter((item) => {
            const matchSearch =
                !q ||
                item.productName.toLowerCase().includes(q) ||
                item.brandName.toLowerCase().includes(q) ||
                item.bottle.bottleCode.toLowerCase().includes(q) ||
                item.batchNumber.toLowerCase().includes(q) ||
                item.machineLabel.toLowerCase().includes(q);
            const matchBrand = effectiveBrand === "ALL" || isExactMatch(item.brandName, effectiveBrand);
            const matchStatus = selectedStatus === "ALL" || item.bottle.status === selectedStatus;
            const matchSummary =
                summaryFilter === "ALL" ||
                (summaryFilter === "LOW_STOCK" && item.isLow) ||
                (summaryFilter === "IN_MACHINES" && (item.bottle.slotId !== null || item.bottle.status === "INSTALLED")) ||
                (summaryFilter === "IN_WAREHOUSE" && item.bottle.status === "AVAILABLE" && item.bottle.slotId === null);
            const matchTab =
                activeTab === "MACHINE_STOCK"
                    ? item.bottle.slotId !== null || item.bottle.status === "INSTALLED"
                    : activeTab === "WAREHOUSE_STOCK"
                        ? item.bottle.status === "AVAILABLE" && item.bottle.slotId === null
                        : true;
            return matchSearch && matchBrand && matchStatus && matchSummary && matchTab;
        });
    }, [enrichedBottles, searchQuery, effectiveBrand, selectedStatus, summaryFilter, activeTab]);

    const filteredBatches = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return batches.filter((batch) => {
            const product = productMap.get(batch.productId);
            const brandName = product?.brandName || "";
            const productName = product?.name || `Product #${batch.productId}`;
            const matchBrand = effectiveBrand === "ALL" || isExactMatch(brandName, effectiveBrand);
            const matchSearch =
                !q ||
                batch.batchNumber.toLowerCase().includes(q) ||
                productName.toLowerCase().includes(q) ||
                brandName.toLowerCase().includes(q);
            return matchBrand && matchSearch;
        });
    }, [batches, productMap, effectiveBrand, searchQuery]);

    const filteredMovements = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return movements.filter((mv) => {
            const bottle = bottleMap.get(mv.bottleId);
            const product = bottle ? productMap.get(bottle.productId) : undefined;
            const matchSearch =
                !q ||
                mv.movementType.toLowerCase().includes(q) ||
                (mv.reason || "").toLowerCase().includes(q) ||
                String(mv.bottleId).includes(q) ||
                (bottle?.bottleCode || "").toLowerCase().includes(q) ||
                (product?.name || "").toLowerCase().includes(q);
            return matchSearch;
        });
    }, [movements, bottleMap, productMap, searchQuery]);

    const openReceiveBatchModal = () => {
        setModalError("");
        setBatchProductId(products[0] ? String(products[0].id) : "");
        setBatchNumber(`BATCH-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`);
        setBatchQty(5);
        setBatchReceivedDate(new Date().toISOString().slice(0, 10));
        setBatchExpiryDate("");
        setIsReceiveBatchOpen(true);
    };

    const openRegisterBottleModal = () => {
        setModalError("");
        setRegBatchId(batches[0] ? String(batches[0].id) : "");
        setRegBottleCode(`BTL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`);
        setRegInitialMl(100);
        setIsRegisterBottleOpen(true);
    };

    const openManageModal = (presetBottle?: EnrichedBottle, presetType: ManageActionType = "MANUAL_ADJUSTMENT") => {
        setModalError("");
        const target = presetBottle || enrichedBottles[0];
        setManageType(presetType);
        setManageBottleId(target ? String(target.bottle.id) : "");
        setManageVolumeMl(target ? target.bottle.remainingQuantityMl : 50);
        setManageReason("");
        setIsManageStockOpen(true);
    };

    const handleReceiveBatchSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canManageInventory) return;
        setModalError("");
        if (!batchProductId || batchQty <= 0 || !batchNumber.trim()) {
            setModalError(lang === "en" ? "Please complete all required fields." : "Vui lòng điền đầy đủ thông tin lô hàng.");
            return;
        }
        setSaving(true);
        try {
            await receiveInventoryBatch({
                productId: Number(batchProductId),
                batchNumber: batchNumber.trim().toUpperCase(),
                quantity: Number(batchQty),
                receivedDate: batchReceivedDate,
                expiryDate: batchExpiryDate.trim() || null,
            });
            setIsReceiveBatchOpen(false);
            showToast(lang === "en" ? `Batch ${batchNumber.trim()} received.` : `Đã nhập lô ${batchNumber.trim()} vào hệ thống.`);
            await fetchInventoryData(true);
        } catch (err) {
            setModalError(err instanceof Error ? err.message : lang === "en" ? "Failed to receive batch." : "Không thể nhập lô hàng.");
        } finally {
            setSaving(false);
        }
    };

    const handleRegisterBottleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canManageInventory) return;
        setModalError("");
        if (!regBatchId || !regBottleCode.trim() || regInitialMl <= 0) {
            setModalError(lang === "en" ? "Invalid batch, bottle code, or volume." : "Thông tin lô, mã chai hoặc dung tích không hợp lệ.");
            return;
        }
        setSaving(true);
        try {
            await registerInventoryBottle({
                batchId: Number(regBatchId),
                bottleCode: regBottleCode.trim().toUpperCase(),
                initialQuantityMl: Number(regInitialMl),
            });
            setIsRegisterBottleOpen(false);
            showToast(lang === "en" ? `Bottle ${regBottleCode.trim()} registered.` : `Đã đăng ký chai ${regBottleCode.trim()}.`);
            await fetchInventoryData(true);
        } catch (err) {
            setModalError(err instanceof Error ? err.message : lang === "en" ? "Failed to register bottle." : "Không thể đăng ký chai mới.");
        } finally {
            setSaving(false);
        }
    };

    const handleQuickRefill = async (item: EnrichedBottle, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!canManageInventory || item.bottle.slotId === null) {
            showToast(lang === "en" ? "Bottle is not installed in a machine slot." : "Chai này chưa lắp vào khoang máy.");
            return;
        }
        const missingMl = Math.max(1, Math.round(item.bottle.initialQuantityMl - item.bottle.remainingQuantityMl));
        setSaving(true);
        try {
            await beginSlotService(item.bottle.slotId);
            await refillInventoryBottle(item.bottle.slotId, {
                quantityMl: missingMl,
                reason: lang === "en" ? "Quick refill to 100% from Inventory" : "Nạp đầy nhanh 100% từ màn hình Kho",
            });
            showToast(
                lang === "en"
                    ? `Refilled ${item.bottle.bottleCode} (+${missingMl}ml).`
                    : `Đã nạp đầy ${item.bottle.bottleCode} (+${missingMl}ml).`
            );
            await fetchInventoryData(true);
        } catch (err) {
            showToast(err instanceof Error ? err.message : lang === "en" ? "Quick refill failed." : "Nạp nhanh thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleManageStockSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canAdjustStock) return;
        setModalError("");
        const target = enrichedBottles.find((i) => String(i.bottle.id) === manageBottleId);
        if (!target) {
            setModalError(lang === "en" ? "Select a bottle first." : "Vui lòng chọn chai cần thao tác.");
            return;
        }
        if (!manageReason.trim()) {
            setModalError(lang === "en" ? "Audit reason is required." : "Bắt buộc nhập lý do để ghi audit.");
            return;
        }

        setSaving(true);
        try {
            if (manageType === "MANUAL_ADJUSTMENT") {
                await adjustInventoryBottle(target.bottle.id, {
                    remainingQuantityMl: Number(manageVolumeMl),
                    reason: manageReason.trim(),
                });
                showToast(
                    lang === "en"
                        ? `Adjusted ${target.bottle.bottleCode} to ${manageVolumeMl}ml.`
                        : `Đã điều chỉnh ${target.bottle.bottleCode} thành ${manageVolumeMl}ml.`
                );
            } else if (manageType === "DAMAGE_DISPOSAL") {
                await changeInventoryBottleStatus(target.bottle.id, {
                    status: "DAMAGED",
                    reason: manageReason.trim(),
                });
                showToast(
                    lang === "en"
                        ? `Marked ${target.bottle.bottleCode} as DAMAGED.`
                        : `Đã báo hỏng chai ${target.bottle.bottleCode}.`
                );
            } else if (manageType === "MARK_EXPIRED") {
                await changeInventoryBottleStatus(target.bottle.id, {
                    status: "EXPIRED",
                    reason: manageReason.trim(),
                });
                showToast(
                    lang === "en"
                        ? `Marked ${target.bottle.bottleCode} as EXPIRED.`
                        : `Đã đánh dấu hết hạn chai ${target.bottle.bottleCode}.`
                );
            } else if (manageType === "QUICK_REFILL") {
                if (target.bottle.slotId === null) {
                    setModalError(lang === "en" ? "Selected bottle is not installed in a slot." : "Chai này chưa lắp trên khoang máy.");
                    setSaving(false);
                    return;
                }
                await beginSlotService(target.bottle.slotId);
                await refillInventoryBottle(target.bottle.slotId, {
                    quantityMl: Number(manageVolumeMl),
                    reason: manageReason.trim(),
                });
                showToast(
                    lang === "en"
                        ? `Refilled ${target.bottle.bottleCode} (+${manageVolumeMl}ml).`
                        : `Đã nạp thêm ${manageVolumeMl}ml cho ${target.bottle.bottleCode}.`
                );
            }

            setIsManageStockOpen(false);
            setManageReason("");
            await fetchInventoryData(true);
        } catch (err) {
            setModalError(err instanceof Error ? err.message : lang === "en" ? "Update failed." : "Cập nhật tồn kho thất bại.");
        } finally {
            setSaving(false);
        }
    };

    const handleExportCSV = () => {
        const header = "BottleCode;Product;Brand;Batch;Station;Slot;Remaining(ml);Initial(ml);Status\n";
        const rows = filteredBottles
            .map(
                (i) =>
                    `"${i.bottle.bottleCode}";"${i.productName}";"${i.brandName}";"${i.batchNumber}";"${i.machineLabel}";"${i.slotLabel}";"${i.bottle.remainingQuantityMl}";"${i.bottle.initialQuantityMl}";"${i.bottle.status}"`
            )
            .join("\n");
        const blob = new Blob(["\ufeff" + header + rows], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "ScentStation_Inventory.csv";
        link.click();
        showToast(lang === "en" ? "Exported CSV." : "Đã xuất file CSV.");
    };

    const renderStatusBadge = (st: BottleStatus) => {
        const isGood = st === "INSTALLED" || st === "AVAILABLE";
        const isWarn = st === "NEARLY_EMPTY";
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
                    background: isGood
                        ? "rgba(52,211,153,0.14)"
                        : isWarn
                            ? "rgba(251,191,36,0.14)"
                            : "rgba(248,113,113,0.14)",
                    color: isGood ? "#34D399" : isWarn ? "#FBBF24" : "#F87171",
                    border: `1px solid ${
                        isGood
                            ? "rgba(52,211,153,0.38)"
                            : isWarn
                                ? "rgba(251,191,36,0.38)"
                                : "rgba(248,113,113,0.38)"
                    }`,
                }}
            >
                {!isGood && <AlertTriangle size={11} />}
                <span>{formatBottleStatus(st)}</span>
            </span>
        );
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Inventory" : "Quản lý tồn kho"}</h1>
                        <div className={styles.scopeBadge}>
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                        </div>
                    </div>

                    <div className={styles.headerActions}>
                        <button
                            type="button"
                            onClick={() => void fetchInventoryData(false)}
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

                        {roleConfig.canExportReport && (
                            <button type="button" onClick={handleExportCSV} className={styles.secondaryGoldBtn}>
                                <Download size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "Export CSV" : "Xuất CSV"}</span>
                            </button>
                        )}

                        {canAdjustStock && (
                            <button
                                type="button"
                                onClick={() => openManageModal()}
                                disabled={bottles.length === 0}
                                className={styles.secondaryGoldBtn}
                            >
                                <ArrowLeftRight size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "Adjust / Status" : "Điều chỉnh / Báo hỏng"}</span>
                            </button>
                        )}

                        {canManageInventory && (
                            <button
                                type="button"
                                onClick={openRegisterBottleModal}
                                disabled={batches.length === 0}
                                className={styles.secondaryGoldBtn}
                            >
                                <FlaskConical size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "Register Bottle" : "Đăng ký chai"}</span>
                            </button>
                        )}

                        {canManageInventory && (
                            <button type="button" onClick={openReceiveBatchModal} className={styles.primaryGoldBtn}>
                                <Plus size={15} />
                                <span>{lang === "en" ? "Receive Batch" : "Nhập lô mới"}</span>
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

                {/* 5 KPI */}
                <div className={styles.kpiGrid5}>
                    <div
                        onClick={() => {
                            setSummaryFilter("ALL");
                            setActiveTab("ALL");
                        }}
                        className={`${styles.kpiCard} ${summaryFilter === "ALL" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Total Bottles" : "Tổng số chai"}
                        </div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, marginTop: "0.2rem" }}>
                            {overviewMetrics.totalBottles}
                        </div>
                    </div>

                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Total Volume" : "Tổng dung tích"}
                        </div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#F5E6AD", marginTop: "0.2rem" }}>
                            {overviewMetrics.totalVolumeMl} ml
                        </div>
                    </div>

                    <div
                        onClick={() => {
                            setSummaryFilter("LOW_STOCK");
                            setActiveTab("ALL");
                        }}
                        className={`${styles.kpiCard} ${summaryFilter === "LOW_STOCK" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "Low Stock" : "Sắp cạn (≤ 15ml)"}
                        </div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#F87171", marginTop: "0.2rem" }}>
                            {overviewMetrics.lowCount}
                        </div>
                    </div>

                    <div
                        onClick={() => {
                            setSummaryFilter("IN_MACHINES");
                            setActiveTab("MACHINE_STOCK");
                        }}
                        className={`${styles.kpiCard} ${summaryFilter === "IN_MACHINES" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "In Machines" : "Trong máy"}
                        </div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#34D399", marginTop: "0.2rem" }}>
                            {overviewMetrics.machineMl} ml
                        </div>
                    </div>

                    <div
                        onClick={() => {
                            setSummaryFilter("IN_WAREHOUSE");
                            setActiveTab("WAREHOUSE_STOCK");
                        }}
                        className={`${styles.kpiCard} ${summaryFilter === "IN_WAREHOUSE" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>
                            {lang === "en" ? "In Warehouse" : "Trong kho"}
                        </div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#38BDF8", marginTop: "0.2rem" }}>
                            {overviewMetrics.whMl} ml
                        </div>
                    </div>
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
                                ? "Search product, bottle code, batch, station..."
                                : "Tìm sản phẩm, mã chai, mã lô, trạm..."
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

                {!lockedBrandScope && (
                    <LuxurySelect
                        value={selectedBrand}
                        onChange={setSelectedBrand}
                        minWidth="185px"
                        options={[
                            { value: "ALL", label: lang === "en" ? "All Brands" : "Tất cả thương hiệu" },
                            ...uniqueBrands.map((b) => ({ value: b, label: b })),
                        ]}
                    />
                )}

                <LuxurySelect
                    value={selectedStatus}
                    onChange={setSelectedStatus}
                    minWidth="165px"
                    options={[
                        { value: "ALL", label: lang === "en" ? "All Status" : "Mọi trạng thái" },
                        ...(["INSTALLED", "AVAILABLE", "NEARLY_EMPTY", "EMPTY", "DAMAGED", "EXPIRED"] as const).map(
                            (st) => ({
                                value: st,
                                label: formatBottleStatus(st),
                            })
                        ),
                    ]}
                />

                {(searchQuery ||
                    (!lockedBrandScope && selectedBrand !== "ALL") ||
                    selectedStatus !== "ALL" ||
                    summaryFilter !== "ALL") && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery("");
                            if (!lockedBrandScope) setSelectedBrand("ALL");
                            setSelectedStatus("ALL");
                            setSummaryFilter("ALL");
                            setActiveTab("ALL");
                        }}
                        className={styles.secondaryGoldBtn}
                    >
                        <RefreshCw size={13} />
                        <span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                    </button>
                )}
            </div>

            {/* 5 TABS */}
            <div className={styles.tabsBar}>
                {(
                    [
                        { id: "ALL", label: lang === "en" ? `All Bottles (${bottles.length})` : `Tất cả chai (${bottles.length})`, icon: Layers },
                        { id: "MACHINE_STOCK", label: lang === "en" ? "In Machines" : "Trong máy", icon: Cpu },
                        { id: "WAREHOUSE_STOCK", label: lang === "en" ? "In Warehouse" : "Trong kho", icon: Warehouse },
                        { id: "BATCHES", label: lang === "en" ? `Batches (${batches.length})` : `Lô hàng (${batches.length})`, icon: Package },
                        { id: "MOVEMENTS", label: lang === "en" ? `Movements (${movements.length})` : `Biến động (${movements.length})`, icon: History },
                    ] as const
                ).map((t) => {
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTab(t.id)}
                            className={`${styles.tabBtn} ${activeTab === t.id ? styles.tabBtnActive : ""}`}
                        >
                            <Icon size={14} />
                            <span>{t.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* NỘI DUNG BẢNG */}
            {activeTab === "MOVEMENTS" ? (
                <div className={styles.tableCard}>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr>
                                    <th>{lang === "en" ? "ID & Time" : "Mã & Thời điểm"}</th>
                                    <th>{lang === "en" ? "Type" : "Loại"}</th>
                                    <th>{lang === "en" ? "Bottle & Product" : "Chai & Sản phẩm"}</th>
                                    <th>{lang === "en" ? "Before → After" : "Trước → Sau"}</th>
                                    <th>{lang === "en" ? "Slot & Reason" : "Khoang & Lý do"}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en" ? "Loading movements..." : "Đang tải lịch sử biến động..."}
                                        </td>
                                    </tr>
                                ) : filteredMovements.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en" ? "No stock movements recorded." : "Chưa có biến động tồn kho nào."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredMovements.map((mv) => {
                                        const bottle = bottleMap.get(mv.bottleId);
                                        const product = bottle ? productMap.get(bottle.productId) : undefined;
                                        const delta = +(mv.quantityAfterMl - mv.quantityBeforeMl).toFixed(2);
                                        return (
                                            <tr key={mv.id} className={styles.tableRow}>
                                                <td className={styles.tableCell}>
                                                    <strong style={{ color: "#F5E6AD" }}>MOV-#{mv.id}</strong>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                        {formatDateTime(mv.performedAt, lang)}
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong>{mv.movementType}</strong>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong>{product?.name || `Bottle #${mv.bottleId}`}</strong>
                                                    <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>
                                                        {bottle?.bottleCode || `#${mv.bottleId}`}
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    {mv.quantityBeforeMl}ml → <strong>{mv.quantityAfterMl}ml</strong>{" "}
                                                    <span
                                                        style={{
                                                            color: delta >= 0 ? "#34D399" : "#F87171",
                                                            fontWeight: 700,
                                                        }}
                                                    >
                                                        ({delta >= 0 ? `+${delta}` : delta}ml)
                                                    </span>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <div>{mv.slotId !== null ? `Slot #${mv.slotId}` : "Kho / Warehouse"}</div>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                        {mv.reason || "—"}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : activeTab === "BATCHES" ? (
                <div className={styles.tableCard}>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr>
                                    <th>{lang === "en" ? "Batch Number" : "Mã lô"}</th>
                                    <th>{lang === "en" ? "Product" : "Sản phẩm"}</th>
                                    <th>{lang === "en" ? "Quantity" : "Số lượng"}</th>
                                    <th>{lang === "en" ? "Received Date" : "Ngày nhập"}</th>
                                    <th>{lang === "en" ? "Expiry Date" : "Hạn sử dụng"}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en" ? "Loading batches..." : "Đang tải danh sách lô hàng..."}
                                        </td>
                                    </tr>
                                ) : filteredBatches.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className={styles.tableCell} style={{ textAlign: "center", color: "#94A3B8" }}>
                                            {lang === "en" ? "No inventory batches found." : "Chưa có lô hàng nào."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredBatches.map((batch) => {
                                        const product = productMap.get(batch.productId);
                                        return (
                                            <tr key={batch.id} className={styles.tableRow}>
                                                <td className={styles.tableCell}>
                                                    <strong style={{ color: "#F5E6AD" }}>{batch.batchNumber}</strong>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>ID #{batch.id}</div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong>{product?.name || `Product #${batch.productId}`}</strong>
                                                    <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>
                                                        {product?.brandName || `Brand #${batch.brandId}`}
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong style={{ color: "#38BDF8" }}>
                                                        {batch.quantity} {lang === "en" ? "bottles" : "chai"}
                                                    </strong>
                                                </td>
                                                <td className={styles.tableCell}>{formatDate(batch.receivedDate, lang)}</td>
                                                <td className={styles.tableCell}>{formatDate(batch.expiryDate, lang)}</td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className={styles.tableCard}>
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr>
                                    <th>{lang === "en" ? "Product & Bottle" : "Sản phẩm & Mã chai"}</th>
                                    <th>{lang === "en" ? "Station / Location" : "Trạm Kiosk / Vị trí"}</th>
                                    <th>{lang === "en" ? "Remaining Level" : "Mức nước hoa còn lại"}</th>
                                    <th>{lang === "en" ? "Batch & Expiry" : "Lô & Hạn dùng"}</th>
                                    <th style={{ textAlign: "center" }}>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                    {canManageInventory && (
                                        <th style={{ textAlign: "right" }}>{lang === "en" ? "Action" : "Thao tác"}</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={canManageInventory ? 6 : 5}
                                            className={styles.tableCell}
                                            style={{ textAlign: "center", color: "#94A3B8" }}
                                        >
                                            {lang === "en" ? "Loading inventory..." : "Đang tải dữ liệu tồn kho..."}
                                        </td>
                                    </tr>
                                ) : filteredBottles.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={canManageInventory ? 6 : 5}
                                            className={styles.tableCell}
                                            style={{ textAlign: "center", color: "#94A3B8" }}
                                        >
                                            {lang === "en"
                                                ? "No bottles match your current filters."
                                                : "Không có chai nước hoa nào phù hợp bộ lọc."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredBottles.map((item) => {
                                        const barColor =
                                            item.pct <= 15
                                                ? "#F87171"
                                                : item.pct <= 35
                                                    ? "#FBBF24"
                                                    : "#34D399";
                                        return (
                                            <tr
                                                key={item.bottle.id}
                                                onClick={() => setSelectedBottleId(item.bottle.id)}
                                                className={styles.tableRow}
                                            >
                                                <td className={styles.tableCell}>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                                                        <div className={styles.productThumb}>
                                                            <img
                                                                src={item.imageUrl}
                                                                alt={item.productName}
                                                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                                            />
                                                        </div>
                                                        <div>
                                                            <strong>{item.productName}</strong>
                                                            <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>
                                                                {item.brandName} • {item.bottle.bottleCode}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong>
                                                        {item.machineLabel}
                                                        {item.bottle.slotId !== null ? ` (${item.slotLabel})` : ""}
                                                    </strong>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                        {item.locationLabel || `#${item.bottle.id}`}
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong style={{ color: item.isLow ? "#F87171" : "#34D399" }}>
                                                        {item.bottle.remainingQuantityMl} / {item.bottle.initialQuantityMl} ml ({item.pct}%)
                                                    </strong>
                                                    <div
                                                        style={{
                                                            width: "130px",
                                                            height: "6px",
                                                            borderRadius: "99px",
                                                            background: "rgba(255,255,255,0.1)",
                                                            marginTop: "0.3rem",
                                                            overflow: "hidden",
                                                        }}
                                                    >
                                                        <div
                                                            style={{
                                                                width: `${item.pct}%`,
                                                                height: "100%",
                                                                background: barColor,
                                                                borderRadius: "99px",
                                                                transition: "width 0.3s ease",
                                                            }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell}>
                                                    <strong style={{ color: "#38BDF8" }}>{item.batchNumber}</strong>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                        EXP: {formatDate(item.bottle.expiryDate, lang)}
                                                    </div>
                                                </td>
                                                <td className={styles.tableCell} style={{ textAlign: "center" }}>
                                                    {renderStatusBadge(item.bottle.status)}
                                                </td>
                                                {canManageInventory && (
                                                    <td
                                                        className={styles.tableCell}
                                                        style={{ textAlign: "right" }}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        {item.bottle.slotId !== null ? (
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={(e) => void handleQuickRefill(item, e)}
                                                                className={styles.actionButton}
                                                                style={{ color: "#34D399", padding: "0.38rem 0.7rem", fontSize: "0.76rem" }}
                                                            >
                                                                <Droplets size={12} />
                                                                <span>{lang === "en" ? "Refill 100%" : "Nạp 100%"}</span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                disabled={saving}
                                                                onClick={() => openManageModal(item, "MANUAL_ADJUSTMENT")}
                                                                className={styles.actionButton}
                                                                style={{ color: "#F5E6AD", padding: "0.38rem 0.7rem", fontSize: "0.76rem" }}
                                                            >
                                                                <ArrowLeftRight size={12} />
                                                                <span>{lang === "en" ? "Adjust" : "Điều chỉnh"}</span>
                                                            </button>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* DRAWER CHI TIẾT CHAI TỒN KHO */}
            {selectedItem && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedBottleId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <div>
                                <div style={{ fontSize: "0.76rem", color: "#D4AF37", fontWeight: 700 }}>
                                    {selectedItem.brandName} • {selectedItem.bottle.bottleCode}
                                </div>
                                <h2 style={{ margin: "0.15rem 0 0 0", fontSize: "1.2rem" }}>{selectedItem.productName}</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedBottleId(null)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div className={styles.glassCard}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
                                <strong>
                                    {selectedItem.machineLabel}
                                    {selectedItem.bottle.slotId !== null ? ` (${selectedItem.slotLabel})` : ""}
                                </strong>
                                {selectedItem.bottle.machineId !== null && (
                                    <button
                                        type="button"
                                        onClick={() => router.push(`/machines/${selectedItem.bottle.machineId}`)}
                                        className={styles.secondaryGoldBtn}
                                        style={{ padding: "0.3rem 0.6rem", fontSize: "0.74rem" }}
                                    >
                                        <span>{lang === "en" ? "Open Station" : "Mở máy"}</span>
                                        <ArrowUpRight size={12} />
                                    </button>
                                )}
                            </div>

                            <div style={{ marginBottom: "0.75rem" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginBottom: "0.3rem" }}>
                                    <span style={{ color: "#94A3B8" }}>{lang === "en" ? "Liquid Level" : "Mức dung dịch"}</span>
                                    <strong style={{ color: selectedItem.isLow ? "#F87171" : "#34D399" }}>
                                        {selectedItem.bottle.remainingQuantityMl} / {selectedItem.bottle.initialQuantityMl} ml ({selectedItem.pct}%)
                                    </strong>
                                </div>
                                <div style={{ width: "100%", height: "8px", borderRadius: "99px", background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
                                    <div
                                        style={{
                                            width: `${selectedItem.pct}%`,
                                            height: "100%",
                                            background: selectedItem.pct <= 15 ? "#F87171" : selectedItem.pct <= 35 ? "#FBBF24" : "#34D399",
                                            borderRadius: "99px",
                                        }}
                                    />
                                </div>
                            </div>

                            <div style={{ fontSize: "0.84rem", color: "#CBD5E1", lineHeight: 1.7 }}>
                                <div>
                                    {lang === "en" ? "Status" : "Trạng thái"}: {renderStatusBadge(selectedItem.bottle.status)}
                                </div>
                                <div>
                                    {lang === "en" ? "Batch" : "Mã lô"}: <strong>{selectedItem.batchNumber}</strong> • EXP{" "}
                                    <strong>{formatDate(selectedItem.bottle.expiryDate, lang)}</strong>
                                </div>
                                <div>
                                    {lang === "en" ? "Installed At" : "Thời điểm lắp"}:{" "}
                                    <strong>{formatDateTime(selectedItem.bottle.installedAt, lang)}</strong>
                                </div>
                            </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                            {canManageInventory && selectedItem.bottle.slotId !== null && (
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleQuickRefill(selectedItem)}
                                    className={styles.primaryGoldBtn}
                                    style={{ width: "100%" }}
                                >
                                    <Droplets size={14} />
                                    <span>{lang === "en" ? "Refill Bottle to 100%" : "Nạp đầy bình lên 100%"}</span>
                                </button>
                            )}

                            {canAdjustStock && (
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => {
                                            setSelectedBottleId(null);
                                            openManageModal(selectedItem, "MANUAL_ADJUSTMENT");
                                        }}
                                        className={styles.secondaryGoldBtn}
                                        style={{ width: "100%" }}
                                    >
                                        <ArrowLeftRight size={13} color="#D4AF37" />
                                        <span>{lang === "en" ? "Adjust Volume" : "Điều chỉnh ml"}</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => {
                                            setSelectedBottleId(null);
                                            openManageModal(selectedItem, "DAMAGE_DISPOSAL");
                                        }}
                                        className={styles.secondaryGoldBtn}
                                        style={{ width: "100%", color: "#F87171" }}
                                    >
                                        <AlertTriangle size={13} />
                                        <span>{lang === "en" ? "Mark Damaged" : "Báo hỏng"}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL NHẬP LÔ MỚI */}
            {isReceiveBatchOpen && canManageInventory && (
                <div className={styles.modalOverlay} onClick={() => setIsReceiveBatchOpen(false)}>
                    <div className={styles.modalContent} style={{ overflow: "visible" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>{lang === "en" ? "Receive Stock Batch" : "Nhập lô hàng mới"}</h3>
                            <button
                                type="button"
                                onClick={() => setIsReceiveBatchOpen(false)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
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
                        <form onSubmit={(e) => void handleReceiveBatchSubmit(e)}>
                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                    {lang === "en" ? "Product *" : "Sản phẩm *"}
                                </label>
                                <LuxurySelect
                                    width="100%"
                                    value={batchProductId}
                                    onChange={setBatchProductId}
                                    placeholder={lang === "en" ? "Select product..." : "Chọn sản phẩm..."}
                                    options={products.map((p) => ({
                                        value: String(p.id),
                                        label: `${p.name} (${p.brandName})`,
                                    }))}
                                />
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Batch Number *" : "Mã lô *"}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={80}
                                        value={batchNumber}
                                        onChange={(e) => setBatchNumber(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Quantity (bottles) *" : "Số lượng (chai) *"}
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={batchQty}
                                        onChange={(e) => setBatchQty(Number(e.target.value))}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Received Date *" : "Ngày nhập *"}
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={batchReceivedDate}
                                        onChange={(e) => setBatchReceivedDate(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Expiry Date" : "Hạn sử dụng"}
                                    </label>
                                    <input
                                        type="date"
                                        value={batchExpiryDate}
                                        onChange={(e) => setBatchExpiryDate(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsReceiveBatchOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={saving || products.length === 0} className={styles.primaryGoldBtn}>
                                    {saving ? (lang === "en" ? "Saving..." : "Đang lưu...") : lang === "en" ? "Confirm Receipt" : "Xác nhận nhập"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL ĐĂNG KÝ CHAI VÀO LÔ */}
            {isRegisterBottleOpen && canManageInventory && (
                <div className={styles.modalOverlay} onClick={() => setIsRegisterBottleOpen(false)}>
                    <div className={styles.modalContent} style={{ overflow: "visible" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>{lang === "en" ? "Register Bottle into Batch" : "Đăng ký chai vào lô"}</h3>
                            <button
                                type="button"
                                onClick={() => setIsRegisterBottleOpen(false)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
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
                        <form onSubmit={(e) => void handleRegisterBottleSubmit(e)}>
                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                    {lang === "en" ? "Batch *" : "Lô hàng *"}
                                </label>
                                <LuxurySelect
                                    width="100%"
                                    value={regBatchId}
                                    onChange={setRegBatchId}
                                    placeholder={lang === "en" ? "Select batch..." : "Chọn lô hàng..."}
                                    options={batches.map((b) => {
                                        const prod = productMap.get(b.productId);
                                        return {
                                            value: String(b.id),
                                            label: `${b.batchNumber} • ${prod?.name || `Product #${b.productId}`}`,
                                        };
                                    })}
                                />
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Bottle Code *" : "Mã chai *"}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={80}
                                        value={regBottleCode}
                                        onChange={(e) => setRegBottleCode(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Initial Volume (ml) *" : "Dung tích ban đầu (ml) *"}
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={regInitialMl}
                                        onChange={(e) => setRegInitialMl(Number(e.target.value))}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsRegisterBottleOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={saving || batches.length === 0} className={styles.primaryGoldBtn}>
                                    {saving ? (lang === "en" ? "Saving..." : "Đang lưu...") : lang === "en" ? "Register Bottle" : "Lưu chai mới"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL ĐIỀU CHỈNH / BÁO HỎNG / HẾT HẠN */}
            {isManageStockOpen && canAdjustStock && (
                <div className={styles.modalOverlay} onClick={() => setIsManageStockOpen(false)}>
                    <div className={styles.modalContent} style={{ overflow: "visible" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0 }}>{lang === "en" ? "Adjust / Update Bottle Status" : "Điều chỉnh / Cập nhật trạng thái chai"}</h3>
                            <button
                                type="button"
                                onClick={() => setIsManageStockOpen(false)}
                                className={styles.secondaryGoldBtn}
                                style={{ padding: "0.35rem 0.5rem" }}
                            >
                                <X size={15} />
                            </button>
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
                        <form onSubmit={(e) => void handleManageStockSubmit(e)}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Action" : "Loại thao tác"}
                                    </label>
                                    <LuxurySelect
                                        width="100%"
                                        value={manageType}
                                        onChange={(v) => setManageType(v as ManageActionType)}
                                        options={[
                                            { value: "MANUAL_ADJUSTMENT", label: lang === "en" ? "Manual Volume Adjustment" : "Điều chỉnh dung tích" },
                                            { value: "QUICK_REFILL", label: lang === "en" ? "Refill Installed Bottle" : "Nạp thêm dung tích (đã lắp)" },
                                            { value: "DAMAGE_DISPOSAL", label: lang === "en" ? "Mark Damaged" : "Báo hỏng" },
                                            { value: "MARK_EXPIRED", label: lang === "en" ? "Mark Expired" : "Đánh dấu hết hạn" },
                                        ]}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {lang === "en" ? "Bottle" : "Chai nước hoa"}
                                    </label>
                                    <LuxurySelect
                                        width="100%"
                                        value={manageBottleId}
                                        onChange={(val) => {
                                            setManageBottleId(val);
                                            const found = enrichedBottles.find((i) => String(i.bottle.id) === val);
                                            if (found) setManageVolumeMl(found.bottle.remainingQuantityMl);
                                        }}
                                        options={enrichedBottles.map((i) => ({
                                            value: String(i.bottle.id),
                                            label: `${i.bottle.bottleCode} — ${i.productName} (${i.bottle.remainingQuantityMl}ml)`,
                                        }))}
                                    />
                                </div>
                            </div>
                            {(manageType === "MANUAL_ADJUSTMENT" || manageType === "QUICK_REFILL") && (
                                <div style={{ marginBottom: "0.85rem" }}>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", marginBottom: "0.3rem" }}>
                                        {manageType === "QUICK_REFILL"
                                            ? lang === "en"
                                                ? "Refill Amount (ml)"
                                                : "Lượng nạp thêm (ml)"
                                            : lang === "en"
                                                ? "Remaining Volume (ml)"
                                                : "Dung tích còn lại thực tế (ml)"}
                                    </label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        min={manageType === "QUICK_REFILL" ? 1 : 0}
                                        value={manageVolumeMl}
                                        onChange={(e) => setManageVolumeMl(Number(e.target.value))}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    />
                                </div>
                            )}
                            <div style={{ marginBottom: "1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#D4AF37", fontWeight: 700, marginBottom: "0.3rem" }}>
                                    {lang === "en" ? "Audit Reason *" : "Lý do bắt buộc *"}
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={manageReason}
                                    onChange={(e) => setManageReason(e.target.value)}
                                    className={styles.searchInput}
                                    style={{ padding: "0.56rem 0.85rem" }}
                                />
                            </div>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsManageStockOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={saving} className={styles.primaryGoldBtn}>
                                    {saving ? (lang === "en" ? "Saving..." : "Đang lưu...") : lang === "en" ? "Save & Log" : "Lưu & Ghi log"}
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
