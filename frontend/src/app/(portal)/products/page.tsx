// noinspection SpellCheckingInspection
"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
    Search,
    Plus,
    RefreshCw,
    Eye,
    EyeOff,
    CheckCircle2,
    AlertCircle,
    Edit3,
    X,
    Sparkles,
    Cpu,
    Smartphone,
    LayoutGrid,
    List as ListIcon,
    Upload,
    Trash2,
    Globe,
    SlidersHorizontal,
    Check,
    ChevronDown,
} from "lucide-react";
import { useRouter } from "next/navigation";
import styles from "./products.module.css";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import {
    createProduct,
    getProducts,
    updateProduct,
    updateProductStatus,
} from "@/lib/products-api";
import type { ProductResponse, ProductStatus } from "@/lib/products-api";
import { getBrands, type BrandResponse } from "@/lib/brands-api";

interface AssignedMachineSlot {
    kioskCode: string;
    location: string;
    slotNumber: number;
    physicalSlotLabel: string;
    machineStatus: "ONLINE" | "MAINTENANCE" | "OFFLINE";
    bottleCode: string;
    remainingVolumeMl: number;
    thresholdPct: number;
    lastRefilled: string;
}

interface PerfumeProductItem {
    id: string;
    brandId?: number;
    skuCode: string;
    slotNumber: number;
    name: string;
    brand: string;
    category: "Men" | "Women" | "Unisex" | "Niche" | "";
    family: string;
    notes: string;
    description: string;
    bottleVolumeMl: number;
    pricePerSpray: number;
    retail10ml: number;
    fullBottlePrice: number;
    status: ProductStatus;
    image: string;
    assignedMachines: AssignedMachineSlot[];
}

const FLEET_KIOSK_OPTIONS = [
    { code: "demo-device", location: "Diamond Plaza Atrium, TP.HCM", status: "ONLINE" as const },
    { code: "KIOSK-SGN-01", location: "Saigon Centre Takashimaya, TP.HCM", status: "ONLINE" as const },
    { code: "KIOSK-SGN-02", location: "Vincom Đồng Khởi, TP.HCM", status: "ONLINE" as const },
    { code: "KIOSK-SGN-03", location: "Crescent Mall, TP.HCM", status: "ONLINE" as const },
    { code: "KIOSK-HN-01", location: "Lotte West Lake, Hà Nội", status: "ONLINE" as const },
    { code: "KIOSK-HN-02", location: "Tràng Tiền Plaza, Hà Nội", status: "MAINTENANCE" as const },
    { code: "KIOSK-DAD-01", location: "IndoChina Riverside, Đà Nẵng", status: "ONLINE" as const },
    { code: "KIOSK-004", location: "Aeon Mall Tân Phú, TP.HCM", status: "OFFLINE" as const },
];

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

type SummaryFilterMode = "ALL" | "ACTIVE" | "AVAILABLE_MACHINES";
type DrawerTab = "overview" | "machines";

const isExactName = (a: string, b: string): boolean =>
    a.trim().toLowerCase() === b.trim().toLowerCase();

export default function ProductsPage(): React.ReactElement {
    const router = useRouter();
    const imageFileInputRef = useRef<HTMLInputElement | null>(null);
    const brandMenuRef = useRef<HTMLDivElement | null>(null);
    const assignKioskMenuRef = useRef<HTMLDivElement | null>(null);

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);

    const [products, setProducts] = useState<PerfumeProductItem[]>([]);
    const [brands, setBrands] = useState<BrandResponse[]>([]);
    const [isLoadingProducts, setIsLoadingProducts] = useState(true);
    const [productsApiError, setProductsApiError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedBrand, setSelectedBrand] = useState<string>("ALL");
    const [isBrandDropdownOpen, setIsBrandDropdownOpen] = useState<boolean>(false);
    const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
    const [summaryFilter, setSummaryFilter] = useState<SummaryFilterMode>("ALL");
    const [viewMode, setViewMode] = useState<"table" | "grid">("table");

    const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
    const [drawerTab, setDrawerTab] = useState<DrawerTab>("overview");
    const [assignKioskCode, setAssignKioskCode] = useState<string>("demo-device");
    const [isAssignKioskOpen, setIsAssignKioskOpen] = useState<boolean>(false);
    const [assignSlotNum, setAssignSlotNum] = useState<number>(4);

    const [previewProduct, setPreviewProduct] = useState<PerfumeProductItem | null>(null);
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [isSaving, setIsSaving] = useState<boolean>(false);
    const [editingProduct, setEditingProduct] = useState<PerfumeProductItem | null>(null);
    const [formError, setFormError] = useState<string>("");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const [name, setName] = useState<string>("");
    const [brand, setBrand] = useState<string>("");
    const [bottleVolumeMl, setBottleVolumeMl] = useState<number>(100);
    const [family, setFamily] = useState<string>("");
    const [notes, setNotes] = useState<string>("");
    const [description, setDescription] = useState<string>("");
    const [pricePerSpray, setPricePerSpray] = useState<number>(15000);
    const [status, setStatus] = useState<ProductStatus>("ACTIVE");
    const [image, setImage] = useState<string>("/images/bleu-de-chanel.png");

    // Quyền chuẩn theo src/lib/rbac.ts (BA & PSA có thể quản lý danh mục sản phẩm)
    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const canManageCatalog = roleConfig.canManageProducts || currentRole === "PSA";

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (brandMenuRef.current && !brandMenuRef.current.contains(e.target as Node)) setIsBrandDropdownOpen(false);
            if (assignKioskMenuRef.current && !assignKioskMenuRef.current.contains(e.target as Node)) setIsAssignKioskOpen(false);
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const selectedProduct = useMemo(() => products.find((p) => p.id === selectedProductId) || null, [products, selectedProductId]);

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

    const formatCategory = (cat: string) => {
        if (lang === "en") return cat === "ALL" ? "All" : cat || "—";
        if (cat === "ALL") return "Tất cả";
        if (cat === "Men") return "Nam";
        if (cat === "Women") return "Nữ";
        if (cat === "Unisex") return "Nam & Nữ";
        if (cat === "Niche") return "Cao cấp";
        return "—";
    };

    const formatStatus = (st: ProductStatus) => {
        if (lang === "en") return st === "ACTIVE" ? "Active" : st === "DRAFT" ? "Draft" : "Inactive";
        return st === "ACTIVE" ? "Đang bán" : st === "DRAFT" ? "Nháp" : "Tạm ẩn";
    };

    const mapProductResponse = useCallback((product: ProductResponse): PerfumeProductItem => ({
        id: String(product.id),
        brandId: product.brandId,
        skuCode: `SKU-${product.id}`,
        slotNumber: 0,
        name: product.name,
        brand: product.brandName,
        category: "",
        family: "",
        notes: product.fragranceNotes ?? "",
        description: product.description ?? "",
        bottleVolumeMl: 100,
        pricePerSpray: product.pricePerSpray,
        retail10ml: product.pricePerSpray * 30,
        fullBottlePrice: 0,
        status: product.status,
        image: product.imageUrl ?? "",
        assignedMachines: [],
    }), []);

    const loadAndReconcileProducts = useCallback(async () => {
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

            setIsLoadingProducts(true);
            setProductsApiError(null);

            const [apiProducts, apiBrands] = await Promise.all([
                getProducts(),
                getBrands().catch(() => [] as BrandResponse[]),
            ]);

            setProducts(apiProducts.map(mapProductResponse));
            if (apiBrands.length > 0) {
                setBrands(apiBrands);
            }
        } catch (error) {
            setProductsApiError(error instanceof Error ? error.message : "Unable to load products.");
        } finally {
            setIsLoadingProducts(false);
        }
    }, [mapProductResponse]);

    useEffect(() => {
        void loadAndReconcileProducts();
        const handleSync = () => void loadAndReconcileProducts();
        window.addEventListener("storage", handleSync);
        window.addEventListener("focus", handleSync);
        window.addEventListener("scentstation-sync", handleSync);
        return () => {
            window.removeEventListener("storage", handleSync);
            window.removeEventListener("focus", handleSync);
            window.removeEventListener("scentstation-sync", handleSync);
        };
    }, [loadAndReconcileProducts]);

    const uniqueBrands = useMemo(() => {
        const set = new Set<string>();
        products.forEach((p) => { if (p.brand) set.add(p.brand); });
        brands.forEach((b) => { if (b.name) set.add(b.name); });
        return Array.from(set).sort();
    }, [products, brands]);

    const scopedProducts = useMemo(() => {
        if (!lockedBrandScope) return products;
        return products.filter((p) => isExactName(p.brand, lockedBrandScope));
    }, [products, lockedBrandScope]);

    const summaryMetrics = useMemo(() => ({
        total: scopedProducts.length,
        active: scopedProducts.filter((p) => p.status === "ACTIVE").length,
        availableForMachines: scopedProducts.filter((p) => p.status === "ACTIVE" && p.assignedMachines.length > 0).length,
    }), [scopedProducts]);

    const filteredProducts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const effectiveBrand = lockedBrandScope || selectedBrand;
        return scopedProducts.filter((p) => {
            const matchesSearch =
                !q ||
                p.name.toLowerCase().includes(q) ||
                p.skuCode.toLowerCase().includes(q) ||
                p.brand.toLowerCase().includes(q) ||
                p.notes.toLowerCase().includes(q);
            const matchesBrand = effectiveBrand === "ALL" || p.brand === effectiveBrand;
            const matchesStatus = selectedStatus === "ALL" || p.status === selectedStatus;
            const matchesSummary =
                summaryFilter === "ALL" ||
                (summaryFilter === "ACTIVE" && p.status === "ACTIVE") ||
                (summaryFilter === "AVAILABLE_MACHINES" && p.status === "ACTIVE" && p.assignedMachines.length > 0);
            return matchesSearch && matchesBrand && matchesStatus && matchesSummary;
        });
    }, [scopedProducts, searchQuery, lockedBrandScope, selectedBrand, selectedStatus, summaryFilter]);

    const toggleStatus = async (id: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!canManageCatalog) return;
        const product = products.find((item) => item.id === id);
        if (!product) return;
        const nextStatus: ProductStatus = product.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
        try {
            const updated = mapProductResponse(await updateProductStatus(Number(id), nextStatus));
            setProducts((items) => items.map((item) => (item.id === id ? updated : item)));
            showToast(lang === "en" ? "Product status updated." : "Đã cập nhật trạng thái sản phẩm.");
        } catch (error) {
            showToast(error instanceof Error ? error.message : "Unable to update product status.");
        }
    };

    const handleUploadBottleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") setImage(reader.result);
        };
        reader.readAsDataURL(file);
    };

    const handleAssignProductToKiosk = () => {
        if (!selectedProduct || !canManageCatalog) return;
        showToast(
            lang === "en"
                ? "Slot assignment is not available from the current product API."
                : "API sản phẩm hiện chưa hỗ trợ gán sản phẩm vào khe máy."
        );
    };

    const handleUnassignMachineSlot = (kioskCode: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!selectedProduct || !canManageCatalog) return;
        showToast(
            lang === "en"
                ? `Removing ${kioskCode} assignment is not available from this API.`
                : `API hiện chưa hỗ trợ gỡ gán sản phẩm khỏi ${kioskCode}.`
        );
    };

    const openAddModal = () => {
        if (!canManageCatalog) return;
        setEditingProduct(null);
        setFormError("");
        setName("");
        setBrand(lockedBrandScope || brands[0]?.name || products[0]?.brand || "");
        setBottleVolumeMl(100);
        setFamily("");
        setNotes("");
        setDescription("");
        setPricePerSpray(15000);
        setStatus("ACTIVE");
        setImage("/images/dior-sauvage.jpg");
        setIsModalOpen(true);
    };

    const openEditModal = (product: PerfumeProductItem, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!canManageCatalog) return;
        setEditingProduct(product);
        setFormError("");
        setName(product.name);
        setBrand(product.brand);
        setBottleVolumeMl(product.bottleVolumeMl || 100);
        setFamily(product.family);
        setNotes(product.notes);
        setDescription(product.description);
        setPricePerSpray(product.pricePerSpray);
        setStatus(product.status);
        setImage(product.image);
        setIsModalOpen(true);
    };

    const handleSubmitProduct = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError("");
        if (!name.trim() || !brand.trim() || pricePerSpray <= 0) {
            setFormError(lang === "en" ? "Name, brand, and valid price are required." : "Vui lòng nhập tên, thương hiệu và giá hợp lệ.");
            return;
        }
        if (image.length > 400) {
            setFormError(
                lang === "en"
                    ? "The API accepts an image URL up to 400 characters, not a base64 uploaded file."
                    : "API chỉ nhận URL ảnh tối đa 400 ký tự, không nhận tệp ảnh tải lên trực tiếp."
            );
            return;
        }

        const matchedBrand = brands.find((b) => isExactName(b.name, brand));
        const matchedProductBrand = products.find((p) => isExactName(p.brand, brand));
        const brandId = editingProduct?.brandId ?? matchedBrand?.id ?? matchedProductBrand?.brandId ?? null;

        if (brandId === null) {
            setFormError(
                lang === "en"
                    ? "Select a brand already registered in the system."
                    : "Vui lòng chọn thương hiệu đã có trong hệ thống."
            );
            return;
        }

        setIsSaving(true);
        try {
            const request = {
                brandId,
                name: name.trim(),
                description: description.trim(),
                fragranceNotes: [family.trim(), notes.trim()].filter(Boolean).join(" — "),
                imageUrl: image.trim(),
                pricePerSpray,
                status,
            };
            const saved = editingProduct
                ? await updateProduct(Number(editingProduct.id), request)
                : await createProduct(request);
            const mapped = mapProductResponse(saved);
            setProducts((items) =>
                editingProduct
                    ? items.map((item) => (item.id === mapped.id ? mapped : item))
                    : [mapped, ...items]
            );
            showToast(lang === "en" ? "Product saved." : "Đã lưu sản phẩm.");
            setIsModalOpen(false);
        } catch (error) {
            setFormError(error instanceof Error ? error.message : "Unable to save product.");
        } finally {
            setIsSaving(false);
        }
    };

    const renderStatusBadge = (st: ProductStatus) => {
        if (st === "ACTIVE") return <span className={styles.badgeActive}><CheckCircle2 size={12} /> {formatStatus(st)}</span>;
        if (st === "DRAFT") return <span className={styles.badgeDraft}><AlertCircle size={12} /> {formatStatus(st)}</span>;
        return <span className={styles.badgeInactive}><AlertCircle size={12} /> {formatStatus(st)}</span>;
    };

    const selectedAssignKioskMeta = FLEET_KIOSK_OPTIONS.find((k) => k.code === assignKioskCode) || FLEET_KIOSK_OPTIONS[0];

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <input type="file" ref={imageFileInputRef} onChange={handleUploadBottleImage} accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} />

            <div className={styles.workspaceInner}>
                <div className={styles.heroBannerCard}>
                    <div className={styles.header}>
                        <div>
                            <h1 className={styles.title}>{lang === "en" ? "Products" : "Danh mục sản phẩm"}</h1>
                            <div className={styles.scopeBadge}>
                                <span>{roleConfig.label}</span>
                                {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                            </div>
                        </div>

                        <div className={styles.headerActionGroup}>
                            <button type="button" onClick={() => void loadAndReconcileProducts()} className={styles.resetButton}>
                                <RefreshCw size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "Refresh" : "Làm mới"}</span>
                            </button>

                            <button type="button" onClick={handleToggleLanguage} className={styles.resetButton}>
                                <Globe size={14} color="#D4AF37" />
                                <span>{lang === "en" ? "EN" : "VI"}</span>
                            </button>

                            {canManageCatalog && (
                                <button type="button" onClick={openAddModal} className={styles.addButton}>
                                    <Plus size={15} />
                                    <span>{lang === "en" ? "Add Product" : "Thêm sản phẩm"}</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className={styles.summaryGrid}>
                        <div onClick={() => setSummaryFilter("ALL")} className={`${styles.summaryCard} ${summaryFilter === "ALL" ? styles.summaryCardActive : ""}`}>
                            <div className={styles.summaryLabel}>{lang === "en" ? "Total SKUs" : "Tổng sản phẩm"}</div>
                            <div className={styles.summaryValue}>{summaryMetrics.total}</div>
                            <div className={styles.summaryHint}>{uniqueBrands.length} {lang === "en" ? "brands" : "thương hiệu"}</div>
                        </div>

                        <div onClick={() => setSummaryFilter("ACTIVE")} className={`${styles.summaryCard} ${summaryFilter === "ACTIVE" ? styles.summaryCardActive : ""}`}>
                            <div className={styles.summaryLabel}>{lang === "en" ? "Active" : "Đang mở bán"}</div>
                            <div className={styles.summaryValue} style={{ color: "#34D399" }}>{summaryMetrics.active}</div>
                            <div className={styles.summaryHint}>{lang === "en" ? "Visible on Kiosk" : "Hiển thị trên Kiosk"}</div>
                        </div>

                        <div onClick={() => setSummaryFilter("AVAILABLE_MACHINES")} className={`${styles.summaryCard} ${summaryFilter === "AVAILABLE_MACHINES" ? styles.summaryCardActive : ""}`}>
                            <div className={styles.summaryLabel}>{lang === "en" ? "Installed in Stations" : "Đang lắp trong máy"}</div>
                            <div className={styles.summaryValue} style={{ color: "#38BDF8" }}>{summaryMetrics.availableForMachines}</div>
                            <div className={styles.summaryHint}>{lang === "en" ? "Assigned to slots" : "Đã gán vào khoang"}</div>
                        </div>
                    </div>
                </div>

                {/* BỘ LỌC */}
                <div className={styles.filterBar}>
                    <div className={styles.searchWrapper}>
                        <Search className={styles.searchIcon} />
                        <input
                            type="text"
                            placeholder={lang === "en" ? "Search name, SKU, brand, notes..." : "Tìm tên nước hoa, mã SKU, thương hiệu..."}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className={styles.searchInput}
                        />
                        {searchQuery && (
                            <button type="button" onClick={() => setSearchQuery("")} className={styles.clearSearchBtn}><X size={14} /></button>
                        )}
                    </div>

                    {!lockedBrandScope && (
                        <div className={styles.customDropdownWrap} ref={brandMenuRef}>
                            <button type="button" onClick={() => setIsBrandDropdownOpen((prev) => !prev)} className={styles.customDropdownTrigger}>
                                <SlidersHorizontal size={13} color="#D4AF37" />
                                <span>{selectedBrand === "ALL" ? (lang === "en" ? "All Brands" : "Tất cả thương hiệu") : selectedBrand}</span>
                                <ChevronDown size={13} color="#D4AF37" />
                            </button>
                            {isBrandDropdownOpen && (
                                <div className={styles.customDropdownMenu}>
                                    <button type="button" onClick={() => { setSelectedBrand("ALL"); setIsBrandDropdownOpen(false); }} className={`${styles.customDropdownItem} ${selectedBrand === "ALL" ? styles.customDropdownItemActive : ""}`}>
                                        <span>{lang === "en" ? "All Brands" : "Tất cả thương hiệu"}</span>
                                        {selectedBrand === "ALL" && <Check size={13} color="#D4AF37" />}
                                    </button>
                                    {uniqueBrands.map((b) => (
                                        <button key={b} type="button" onClick={() => { setSelectedBrand(b); setIsBrandDropdownOpen(false); }} className={`${styles.customDropdownItem} ${selectedBrand === b ? styles.customDropdownItemActive : ""}`}>
                                            <span>{b}</span>
                                            <span className={styles.dropdownCountBadge}>{scopedProducts.filter((p) => p.brand === b).length}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className={styles.pillGroup}>
                        {(["ALL", "ACTIVE", "INACTIVE", "DRAFT"] as const).map((st) => (
                            <button key={st} type="button" onClick={() => setSelectedStatus(st)} className={`${styles.filterPillBtn} ${selectedStatus === st ? styles.filterPillBtnActive : ""}`}>
                                {st === "ALL" ? (lang === "en" ? "All" : "Tất cả") : formatStatus(st)}
                            </button>
                        ))}
                    </div>

                    {(searchQuery || (!lockedBrandScope && selectedBrand !== "ALL") || selectedStatus !== "ALL") && (
                        <button type="button" onClick={() => { setSearchQuery(""); if (!lockedBrandScope) setSelectedBrand("ALL"); setSelectedStatus("ALL"); setSummaryFilter("ALL"); }} className={styles.resetButton}>
                            <RefreshCw size={13} />
                            <span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                        </button>
                    )}

                    <div className={styles.viewToggleBox}>
                        <button type="button" onClick={() => setViewMode("table")} className={`${styles.viewToggleBtn} ${viewMode === "table" ? styles.viewToggleBtnActive : ""}`}><ListIcon size={15} /></button>
                        <button type="button" onClick={() => setViewMode("grid")} className={`${styles.viewToggleBtn} ${viewMode === "grid" ? styles.viewToggleBtnActive : ""}`}><LayoutGrid size={15} /></button>
                    </div>
                </div>

                {productsApiError && (
                    <div role="alert" style={{ color: "#FCA5A5", padding: "0.75rem 1rem", background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.3)", borderRadius: "10px", marginBottom: "0.85rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
                        <span>{lang === "en" ? "Unable to load products from the API:" : "Không tải được sản phẩm từ API:"} {productsApiError}</span>
                        <button type="button" onClick={() => void loadAndReconcileProducts()} className={styles.resetButton}>
                            <RefreshCw size={13} /> {lang === "en" ? "Retry" : "Thử lại"}
                        </button>
                    </div>
                )}
                {isLoadingProducts && (
                    <p role="status" style={{ color: "#CBD5E1", padding: "0.75rem" }}>
                        {lang === "en" ? "Loading products…" : "Đang tải sản phẩm…"}
                    </p>
                )}

                {/* DANH SÁCH SẢN PHẨM */}
                {!isLoadingProducts && !productsApiError && filteredProducts.length > 0 ? (
                    viewMode === "grid" ? (
                        <div className={styles.cardsGridContainer}>
                            {filteredProducts.map((product) => {
                                const machineInfo = product.assignedMachines[0];
                                const pctRemaining = machineInfo && product.bottleVolumeMl > 0
                                    ? Math.round((machineInfo.remainingVolumeMl / product.bottleVolumeMl) * 100)
                                    : 0;
                                return (
                                    <div key={product.id} onClick={() => { setSelectedProductId(product.id); setDrawerTab("overview"); }} className={`${styles.luxuryProductCard} ${selectedProduct?.id === product.id ? styles.luxuryProductCardActive : ""}`}>
                                        <div>
                                            <div className={styles.productImageCell} style={{ marginBottom: "0.75rem" }}>
                                                <div className={styles.imagePlaceholder}>
                                                    {product.image && <img src={product.image} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                                                </div>
                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <div style={{ fontSize: "0.74rem", color: "#D4AF37", fontWeight: 700 }}>{product.brand}</div>
                                                    <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{product.name}</div>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>ID #{product.id}</div>
                                                </div>
                                            </div>
                                            {product.notes && (
                                                <div style={{ fontSize: "0.75rem", color: "#CBD5E1", marginBottom: "0.5rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                                    {product.notes}
                                                </div>
                                            )}
                                            <div className={styles.volumeTrack}>
                                                <div className={styles.volumeFill} style={{ width: `${machineInfo ? pctRemaining : product.status === "ACTIVE" ? 100 : 0}%`, background: product.status === "ACTIVE" ? "#34D399" : "#94A3B8" }} />
                                            </div>
                                        </div>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "0.65rem" }}>
                                            <strong style={{ color: "#F5E6AD" }}>{product.pricePerSpray.toLocaleString("vi-VN")} VND</strong>
                                            {renderStatusBadge(product.status)}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className={styles.tableCard}>
                            <div className={styles.tableScrollContainer}>
                                <table className={styles.table}>
                                    <thead className={styles.tableHead}>
                                    <tr>
                                        <th>{lang === "en" ? "Product & Notes" : "Sản phẩm & Nốt hương"}</th>
                                        <th>{lang === "en" ? "Brand" : "Thương hiệu"}</th>
                                        <th>{lang === "en" ? "Price / Spray" : "Giá / lần xịt"}</th>
                                        <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                        {canManageCatalog && <th style={{ textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>}
                                    </tr>
                                    </thead>
                                    <tbody>
                                    {filteredProducts.map((product) => (
                                        <tr key={product.id} className={`${styles.tableRow} ${selectedProduct?.id === product.id ? styles.tableRowSelected : ""}`} onClick={() => { setSelectedProductId(product.id); setDrawerTab("overview"); }}>
                                            <td className={styles.tableCell}>
                                                <div className={styles.productImageCell}>
                                                    <div className={styles.imagePlaceholder}>
                                                        {product.image && <img src={product.image} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                                                    </div>
                                                    <div>
                                                        <div style={{ fontWeight: 700 }}>{product.name}</div>
                                                        <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>
                                                            ID #{product.id}{product.notes ? ` • ${product.notes}` : ""}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className={styles.tableCell}>
                                                <strong>{product.brand}</strong>
                                                {product.category && <div style={{ fontSize: "0.74rem", color: "#D4AF37" }}>{formatCategory(product.category)}</div>}
                                            </td>
                                            <td className={styles.tableCell} style={{ color: "#F5E6AD", fontWeight: 700 }}>
                                                {product.pricePerSpray.toLocaleString("vi-VN")} VND
                                            </td>
                                            <td className={styles.tableCell}>{renderStatusBadge(product.status)}</td>
                                            {canManageCatalog && (
                                                <td className={styles.tableCell} style={{ textAlign: "right", whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                                                    <div style={{ display: "inline-flex", gap: "0.35rem" }}>
                                                        <button type="button" onClick={(e) => openEditModal(product, e)} className={styles.actionButton} style={{ padding: "0.38rem 0.55rem" }} title={lang === "en" ? "Edit" : "Sửa"}>
                                                            <Edit3 size={14} color="#F5E6AD" />
                                                        </button>
                                                        <button type="button" onClick={(e) => void toggleStatus(product.id, e)} className={styles.actionButton} style={{ padding: "0.38rem 0.55rem" }} title={lang === "en" ? "Toggle Status" : "Bật/tắt hiển thị"}>
                                                            {product.status === "ACTIVE" ? <EyeOff size={14} color="#FBBF24" /> : <Eye size={14} color="#34D399" />}
                                                        </button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )
                ) : !isLoadingProducts && !productsApiError ? (
                    <div className={styles.emptyCatalogCard}>
                        <p style={{ fontWeight: 700, color: "#F5E6AD", marginBottom: "0.75rem" }}>{lang === "en" ? "No products found" : "Không có sản phẩm phù hợp"}</p>
                        <button type="button" onClick={() => { setSearchQuery(""); if (!lockedBrandScope) setSelectedBrand("ALL"); setSelectedStatus("ALL"); setSummaryFilter("ALL"); }} className={styles.resetButton}>
                            {lang === "en" ? "Clear Filters" : "Xóa bộ lọc"}
                        </button>
                    </div>
                ) : null}
            </div>

            {/* MODAL CHI TIẾT SẢN PHẨM */}
            {selectedProduct && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedProductId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeader}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                                <div className={styles.productImageCell}>
                                    <div className={styles.imagePlaceholderLarge}>
                                        {selectedProduct.image && <img src={selectedProduct.image} alt={selectedProduct.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                                    </div>
                                    <div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                            <strong style={{ color: "#D4AF37", fontSize: "0.8rem" }}>{selectedProduct.brand} • ID #{selectedProduct.id}</strong>
                                            {renderStatusBadge(selectedProduct.status)}
                                        </div>
                                        <h2 style={{ margin: "0.15rem 0 0 0", fontSize: "1.25rem", fontWeight: 700 }}>{selectedProduct.name}</h2>
                                    </div>
                                </div>

                                <div style={{ display: "flex", gap: "0.45rem" }}>
                                    <button type="button" onClick={() => setPreviewProduct(selectedProduct)} className={styles.resetButton}>
                                        <Smartphone size={14} />
                                        <span>{lang === "en" ? "Kiosk Preview" : "Xem trên Kiosk"}</span>
                                    </button>
                                    {canManageCatalog && (
                                        <button type="button" onClick={() => openEditModal(selectedProduct)} className={styles.addButton}>
                                            <Edit3 size={14} />
                                            <span>{lang === "en" ? "Edit" : "Sửa"}</span>
                                        </button>
                                    )}
                                    <button type="button" onClick={() => setSelectedProductId(null)} className={styles.actionButton} style={{ padding: "0.45rem 0.6rem" }}><X size={16} /></button>
                                </div>
                            </div>
                        </div>

                        <div className={styles.drawerTabsBar}>
                            <button type="button" onClick={() => setDrawerTab("overview")} className={`${styles.drawerTabBtn} ${drawerTab === "overview" ? styles.drawerTabBtnActive : ""}`}>
                                <Sparkles size={14} />
                                <span>{lang === "en" ? "Details" : "Thông tin"}</span>
                            </button>
                            <button type="button" onClick={() => setDrawerTab("machines")} className={`${styles.drawerTabBtn} ${drawerTab === "machines" ? styles.drawerTabBtnActive : ""}`}>
                                <Cpu size={14} />
                                <span>{lang === "en" ? `Stations (${selectedProduct.assignedMachines.length})` : `Trạm lắp đặt (${selectedProduct.assignedMachines.length})`}</span>
                            </button>
                        </div>

                        <div className={styles.drawerBody}>
                            {drawerTab === "overview" ? (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    <div className={styles.glassCard}>
                                        <div style={{ fontSize: "0.76rem", color: "#94A3B8", marginBottom: "0.25rem" }}>{lang === "en" ? "Fragrance Notes" : "Nốt hương"}</div>
                                        <div style={{ fontWeight: 600 }}>{selectedProduct.notes || "—"}</div>
                                    </div>
                                    {selectedProduct.description && (
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.76rem", color: "#94A3B8", marginBottom: "0.25rem" }}>{lang === "en" ? "Description" : "Mô tả"}</div>
                                            <div style={{ fontSize: "0.88rem", color: "#CBD5E1" }}>{selectedProduct.description}</div>
                                        </div>
                                    )}
                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.85rem" }}>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Brand" : "Thương hiệu"}</div>
                                            <strong>{selectedProduct.brand}</strong>
                                        </div>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Price / Spray (0.12ml)" : "Giá / lần xịt (0.12ml)"}</div>
                                            <strong style={{ color: "#F5E6AD" }}>{selectedProduct.pricePerSpray.toLocaleString("vi-VN")} VND</strong>
                                        </div>
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Status" : "Trạng thái"}</div>
                                            <div style={{ marginTop: "0.2rem" }}>{renderStatusBadge(selectedProduct.status)}</div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                                    {selectedProduct.assignedMachines.map((m) => (
                                        <div key={`${m.kioskCode}-${m.slotNumber}`} className={styles.glassCard} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                            <div>
                                                <strong style={{ color: "#F5E6AD" }}>{m.kioskCode} • {m.physicalSlotLabel}</strong>
                                                <div style={{ fontSize: "0.78rem", color: "#CBD5E1" }}>
                                                    {m.location} • {lang === "en" ? "Remaining" : "Còn lại"}: <strong style={{ color: "#34D399" }}>{m.remainingVolumeMl} ml</strong>
                                                </div>
                                            </div>
                                            {canManageCatalog && (
                                                <button type="button" onClick={(e) => handleUnassignMachineSlot(m.kioskCode, e)} className={styles.actionButton} style={{ padding: "0.35rem 0.55rem" }} title={lang === "en" ? "Unassign" : "Gỡ khỏi máy"}>
                                                    <Trash2 size={14} color="#F87171" />
                                                </button>
                                            )}
                                        </div>
                                    ))}

                                    {canManageCatalog && (
                                        <div className={styles.glassCard}>
                                            <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#F5E6AD", marginBottom: "0.6rem" }}>
                                                {lang === "en" ? "Assign to Station Slot" : "Gán vào khoang máy"}
                                            </div>
                                            <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap", alignItems: "center" }}>
                                                <div className={styles.customDropdownWrap} ref={assignKioskMenuRef} style={{ flex: 1, minWidth: "200px" }}>
                                                    <button type="button" onClick={() => setIsAssignKioskOpen((p) => !p)} className={styles.customDropdownTrigger} style={{ width: "100%", justifyContent: "space-between" }}>
                                                        <span>{selectedAssignKioskMeta.code}</span>
                                                        <ChevronDown size={13} color="#D4AF37" />
                                                    </button>
                                                    {isAssignKioskOpen && (
                                                        <div className={styles.customDropdownMenu} style={{ width: "100%" }}>
                                                            {FLEET_KIOSK_OPTIONS.map((k) => (
                                                                <button key={k.code} type="button" onClick={() => { setAssignKioskCode(k.code); setIsAssignKioskOpen(false); }} className={styles.customDropdownItem}>
                                                                    <span>{k.code} — {k.location}</span>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className={styles.pillGroup}>
                                                    {[1, 2, 3, 4].map((num) => (
                                                        <button key={num} type="button" onClick={() => setAssignSlotNum(num)} className={`${styles.filterPillBtn} ${assignSlotNum === num ? styles.filterPillBtnActive : ""}`}>
                                                            {lang === "en" ? `Slot 0${num}` : `Khoang 0${num}`}
                                                        </button>
                                                    ))}
                                                </div>

                                                <button type="button" onClick={handleAssignProductToKiosk} className={styles.addButton}>
                                                    <Plus size={14} />
                                                    <span>{lang === "en" ? "Assign" : "Gán khoang"}</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL XEM TRƯỚC KIOSK */}
            {previewProduct && (
                <div className={styles.modalOverlay} onClick={() => setPreviewProduct(null)}>
                    <div className={styles.modalContent} style={{ maxWidth: "28rem" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <strong style={{ color: "#D4AF37" }}>{lang === "en" ? "Kiosk Preview" : "Xem trước trên Kiosk"}</strong>
                            <button type="button" onClick={() => setPreviewProduct(null)} className={styles.actionButton} style={{ padding: "0.35rem 0.5rem" }}><X size={15} /></button>
                        </div>
                        <div className={styles.glassCard}>
                            <div className={styles.productImageCell} style={{ marginBottom: "0.75rem" }}>
                                <div className={styles.imagePlaceholderLarge}>
                                    {previewProduct.image && <img src={previewProduct.image} alt={previewProduct.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                                </div>
                                <div>
                                    <div style={{ fontSize: "0.76rem", color: "#D4AF37", fontWeight: 700 }}>{previewProduct.brand}</div>
                                    <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{previewProduct.name}</div>
                                    <div style={{ fontSize: "0.82rem", color: "#F5E6AD", fontWeight: 700 }}>{previewProduct.pricePerSpray.toLocaleString("vi-VN")} VND / 0.12ml</div>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => router.push(`/kiosk/${encodeURIComponent(previewProduct.assignedMachines[0]?.kioskCode || "demo-device")}`)}
                                className={styles.addButton}
                                style={{ width: "100%" }}
                            >
                                <Smartphone size={14} />
                                <span>{lang === "en" ? "Open Kiosk Screen" : "Mở màn hình Kiosk"}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL THÊM / SỬA SẢN PHẨM */}
            {isModalOpen && canManageCatalog && (
                <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h2 className={styles.modalTitle} style={{ margin: 0 }}>
                                {editingProduct
                                    ? lang === "en" ? `Edit ${editingProduct.name}` : `Sửa sản phẩm: ${editingProduct.name}`
                                    : lang === "en" ? "Add Product" : "Thêm sản phẩm mới"}
                            </h2>
                            <button type="button" onClick={() => setIsModalOpen(false)} className={styles.actionButton} style={{ padding: "0.35rem 0.5rem" }}><X size={15} /></button>
                        </div>

                        {formError && (
                            <div style={{ marginBottom: "0.85rem", padding: "0.7rem", borderRadius: "9px", background: "rgba(248,113,113,0.14)", border: "1px solid rgba(248,113,113,0.4)", color: "#F87171", fontSize: "0.82rem" }}>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={(e) => void handleSubmitProduct(e)}>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div className={styles.imagePlaceholder}>
                                    {image && <img src={image} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label style={{ display: "block", fontSize: "0.74rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.25rem" }}>
                                        {lang === "en" ? "Image URL (max 400 chars)" : "URL ảnh chai (tối đa 400 ký tự)"}
                                    </label>
                                    <div style={{ display: "flex", gap: "0.45rem" }}>
                                        <input
                                            type="text"
                                            value={image}
                                            onChange={(e) => setImage(e.target.value)}
                                            placeholder="/images/dior-sauvage.jpg"
                                            className={styles.searchInput}
                                            style={{ padding: "0.48rem 0.75rem" }}
                                        />
                                        <button type="button" onClick={() => imageFileInputRef.current?.click()} className={styles.resetButton} title={lang === "en" ? "Upload preview" : "Chọn ảnh"}>
                                            <Upload size={14} />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Product Name *" : "Tên sản phẩm *"}</label>
                                    <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Brand *" : "Thương hiệu *"}</label>
                                    {uniqueBrands.length > 0 && !lockedBrandScope ? (
                                        <select
                                            required
                                            value={brand}
                                            onChange={(e) => setBrand(e.target.value)}
                                            className={styles.searchInput}
                                            style={{ padding: "0.56rem 0.85rem" }}
                                        >
                                            <option value="">{lang === "en" ? "Select brand..." : "Chọn thương hiệu..."}</option>
                                            {uniqueBrands.map((b) => (
                                                <option key={b} value={b}>{b}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input type="text" required disabled={Boolean(lockedBrandScope)} value={brand} onChange={(e) => setBrand(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                    )}
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Price / Spray (VND) *" : "Giá / lần xịt (VND) *"}</label>
                                    <input type="number" required min={1000} step={500} value={pricePerSpray} onChange={(e) => setPricePerSpray(Number(e.target.value))} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Status" : "Trạng thái"}</label>
                                    <select
                                        value={status}
                                        onChange={(e) => setStatus(e.target.value as ProductStatus)}
                                        className={styles.searchInput}
                                        style={{ padding: "0.56rem 0.85rem" }}
                                    >
                                        <option value="ACTIVE">{formatStatus("ACTIVE")}</option>
                                        <option value="INACTIVE">{formatStatus("INACTIVE")}</option>
                                        <option value="DRAFT">{formatStatus("DRAFT")}</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Fragrance Notes" : "Nốt hương"}</label>
                                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Bergamot, Jasmine, Sandalwood" className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                            </div>

                            <div style={{ marginBottom: "0.85rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.3rem" }}>{lang === "en" ? "Description" : "Mô tả"}</label>
                                <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className={styles.searchInput} style={{ padding: "0.56rem 0.85rem" }} />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsModalOpen(false)} className={styles.resetButton}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                                <button type="submit" disabled={isSaving} className={styles.addButton}>
                                    {isSaving
                                        ? (lang === "en" ? "Saving..." : "Đang lưu...")
                                        : editingProduct
                                            ? (lang === "en" ? "Save" : "Lưu thay đổi")
                                            : (lang === "en" ? "Create" : "Tạo mới")}
                                </button>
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
