// noinspection SpellCheckingInspection
"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "./brands.module.css";
import {
    Search,
    Plus,
    CheckCircle2,
    AlertCircle,
    RefreshCw,
    ChevronDown,
    Edit3,
    X,
    LayoutGrid,
    List as ListIcon,
    ArrowUpDown,
    Check,
    Cpu,
    Building2,
    Globe,
    Power,
    Lock,
    ArrowUpRight,
    MapPin,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/auth-api";
import {
    activateBrand,
    BrandResponse,
    BrandStatus,
    createBrand,
    getBrands,
    suspendBrand,
    updateBrand,
} from "@/lib/brands-api";
import { getMachines, MachineResponse } from "@/lib/machines-api";

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

function getBrandInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return "SS";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
}

export default function BrandsManagementPage(): React.ReactElement {
    const router = useRouter();

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [isPsa, setIsPsa] = useState<boolean>(false);

    const [brands, setBrands] = useState<BrandResponse[]>([]);
    const [machines, setMachines] = useState<MachineResponse[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [busy, setBusy] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>("");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedStatus, setSelectedStatus] = useState<"ALL" | BrandStatus>("ALL");
    const [sortBy, setSortBy] = useState<"NAME" | "ID" | "MACHINES">("NAME");
    const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
    const [openDropdown, setOpenDropdown] = useState<"STATUS" | "SORT" | null>(null);

    const [selectedBrandId, setSelectedBrandId] = useState<number | null>(null);

    // Create / Edit modal
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [editingBrand, setEditingBrand] = useState<BrandResponse | null>(null);
    const [formName, setFormName] = useState<string>("");
    const [formError, setFormError] = useState<string>("");

    const roleConfig = ROLE_PERMISSIONS[currentRole];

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

    const formatStatus = (st: BrandStatus) => {
        if (lang === "en") return st === "ACTIVE" ? "Active" : "Suspended";
        return st === "ACTIVE" ? "Hoạt động" : "Đình chỉ";
    };

    const loadData = useCallback(async () => {
        setLoading(true);
        setErrorMsg("");
        try {
            const current = await getCurrentUser();
            const resolvedRole = normalizeRole(current.roles?.[0]);
            setCurrentRole(resolvedRole);
            const allowed = (current.roles ?? []).includes("PSA") || resolvedRole === "PSA";
            setIsPsa(allowed);
            if (allowed) {
                const [brandsRes, machinesRes] = await Promise.all([
                    getBrands(),
                    getMachines().catch(() => [] as MachineResponse[]),
                ]);
                setBrands(brandsRes);
                setMachines(machinesRes);
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Không thể tải danh sách thương hiệu.");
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
        void loadData();
    }, [loadData]);

    const machinesByBrandId = useMemo(() => {
        const map = new Map<number, MachineResponse[]>();
        for (const m of machines) {
            const list = map.get(m.brandId) ?? [];
            list.push(m);
            map.set(m.brandId, list);
        }
        return map;
    }, [machines]);

    const selectedBrand = useMemo(
        () => brands.find((b) => b.id === selectedBrandId) || null,
        [brands, selectedBrandId],
    );

    const overviewKpis = useMemo(() => ({
        total: brands.length,
        active: brands.filter((b) => b.status === "ACTIVE").length,
        suspended: brands.filter((b) => b.status === "SUSPENDED").length,
        totalMachines: machines.length,
    }), [brands, machines]);

    const filteredBrands = useMemo(() => {
        const q = searchQuery.toLowerCase().trim();
        return brands
            .filter((b) => {
                const matchesSearch = !q || b.name.toLowerCase().includes(q) || String(b.id).includes(q);
                const matchesStatus = selectedStatus === "ALL" || b.status === selectedStatus;
                return matchesSearch && matchesStatus;
            })
            .sort((a, b) => {
                if (sortBy === "NAME") return a.name.localeCompare(b.name);
                if (sortBy === "ID") return a.id - b.id;
                return (machinesByBrandId.get(b.id)?.length ?? 0) - (machinesByBrandId.get(a.id)?.length ?? 0);
            });
    }, [brands, searchQuery, selectedStatus, sortBy, machinesByBrandId]);

    const openAddModal = () => {
        if (!isPsa) return;
        setEditingBrand(null);
        setFormName("");
        setFormError("");
        setIsModalOpen(true);
    };

    const openEditModal = (brand: BrandResponse, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!isPsa) return;
        setEditingBrand(brand);
        setFormName(brand.name);
        setFormError("");
        setIsModalOpen(true);
    };

    const handleSaveBrand = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError("");
        const trimmedName = formName.trim();
        if (!trimmedName) {
            setFormError(lang === "en" ? "Brand name is required." : "Vui lòng nhập tên thương hiệu.");
            return;
        }
        setBusy(true);
        setErrorMsg("");
        try {
            const saved = editingBrand
                ? await updateBrand(editingBrand.id, trimmedName)
                : await createBrand(trimmedName);
            setBrands((current) =>
                editingBrand
                    ? current.map((b) => (b.id === saved.id ? saved : b))
                    : [...current, saved],
            );
            setIsModalOpen(false);
            showToast(
                editingBrand
                    ? (lang === "en" ? `Updated brand ${saved.name}.` : `Đã cập nhật thương hiệu ${saved.name}.`)
                    : (lang === "en" ? `Created brand ${saved.name}.` : `Đã tạo thương hiệu ${saved.name}.`),
            );
        } catch (err) {
            setFormError(err instanceof Error ? err.message : "Không thể lưu thương hiệu.");
        } finally {
            setBusy(false);
        }
    };

    const handleToggleBrandStatus = async (brand: BrandResponse, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!isPsa) return;
        if (brand.status === "ACTIVE") {
            const ok = window.confirm(
                lang === "en"
                    ? `Suspend ${brand.name}? Users and machines under this brand may be affected.`
                    : `Đình chỉ thương hiệu ${brand.name}? Các máy và hoạt động thuộc thương hiệu này có thể bị ảnh hưởng.`,
            );
            if (!ok) return;
        }
        setBusy(true);
        setErrorMsg("");
        try {
            const changed = brand.status === "ACTIVE"
                ? await suspendBrand(brand.id)
                : await activateBrand(brand.id);
            setBrands((current) => current.map((b) => (b.id === changed.id ? changed : b)));
            showToast(
                lang === "en"
                    ? `${changed.name} is now ${changed.status}.`
                    : `Đã chuyển ${changed.name} sang trạng thái ${formatStatus(changed.status)}.`,
            );
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Không thể thay đổi trạng thái thương hiệu.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div
            className={`${styles.container} notranslate`}
            translate="no"
            onClick={() => setOpenDropdown(null)}
        >
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>
                            {lang === "en" ? "Partner Brands" : "Quản lý Thương hiệu"}
                        </h1>
                        <div className={styles.scopeBadge}>
                            <Building2 size={14} color="#D4AF37" />
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                        </div>
                    </div>

                    <div className={styles.headerActions}>
                        <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>

                        <button type="button" onClick={() => void loadData()} disabled={loading || busy} className={styles.secondaryGoldBtn}>
                            <RefreshCw size={14} color="#D4AF37" />
                            <span>{loading ? (lang === "en" ? "Loading..." : "Đang tải...") : (lang === "en" ? "Refresh" : "Làm mới")}</span>
                        </button>

                        {isPsa && (
                            <button type="button" onClick={openAddModal} className={styles.primaryGoldBtn}>
                                <Plus size={15} />
                                <span>{lang === "en" ? "Add Brand" : "Thêm thương hiệu"}</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* 4 KPI */}
                <div className={styles.kpiGrid4}>
                    <div
                        onClick={() => setSelectedStatus("ALL")}
                        className={`${styles.kpiCard} ${selectedStatus === "ALL" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Total Brands" : "Tổng thương hiệu"}</div>
                        <div style={{ fontSize: "1.55rem", fontWeight: 800, color: "#FFFFFF", marginTop: "0.25rem" }}>{overviewKpis.total}</div>
                    </div>
                    <div
                        onClick={() => setSelectedStatus("ACTIVE")}
                        className={`${styles.kpiCard} ${selectedStatus === "ACTIVE" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Active Houses" : "Đang hoạt động"}</div>
                        <div style={{ fontSize: "1.55rem", fontWeight: 800, color: "#34D399", marginTop: "0.25rem" }}>{overviewKpis.active}</div>
                    </div>
                    <div
                        onClick={() => setSelectedStatus("SUSPENDED")}
                        className={`${styles.kpiCard} ${selectedStatus === "SUSPENDED" ? styles.kpiCardActive : ""}`}
                    >
                        <div style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Suspended" : "Đang đình chỉ"}</div>
                        <div style={{ fontSize: "1.55rem", fontWeight: 800, color: "#F87171", marginTop: "0.25rem" }}>{overviewKpis.suspended}</div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Fleet Machines" : "Máy Kiosk liên kết"}</div>
                        <div style={{ fontSize: "1.55rem", fontWeight: 800, color: "#F5E6AD", marginTop: "0.25rem" }}>{overviewKpis.totalMachines}</div>
                    </div>
                </div>
            </div>

            {errorMsg && (
                <div role="alert" style={{ padding: "0.85rem 1rem", marginBottom: "1rem", borderRadius: "10px", background: "rgba(248, 113, 113, 0.14)", border: "1px solid rgba(248, 113, 113, 0.4)", color: "#F87171", fontSize: "0.84rem" }}>
                    {errorMsg}
                </div>
            )}

            {loading ? (
                <div style={{ textAlign: "center", padding: "3rem", background: "#121622", borderRadius: "14px", border: "1px solid rgba(255,255,255,0.12)", color: "#CBD5E1" }}>
                    {lang === "en" ? "Loading brands..." : "Đang tải danh sách thương hiệu..."}
                </div>
            ) : !isPsa ? (
                <div className={styles.glassCard} style={{ textAlign: "center", padding: "3rem" }}>
                    <Lock size={28} color="#D4AF37" style={{ marginBottom: "0.75rem" }} />
                    <h2 style={{ margin: "0 0 0.4rem 0" }}>{lang === "en" ? "Platform Super Admin Only" : "Chỉ dành cho Quản trị viên nền tảng (PSA)"}</h2>
                    <p style={{ color: "#94A3B8", margin: 0 }}>
                        {lang === "en"
                            ? "Brand administration endpoints are restricted to Platform Super Admins."
                            : "Các API quản lý thương hiệu hiện chỉ cấp quyền cho vai trò Platform Super Admin."}
                    </p>
                </div>
            ) : (
                <>
                    {/* BỘ LỌC */}
                    <div className={styles.filterBar} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.filterRowTop}>
                            <div className={styles.searchWrapper}>
                                <Search className={styles.searchIcon} />
                                <input
                                    type="text"
                                    placeholder={lang === "en" ? "Search brand name or ID..." : "Tìm tên thương hiệu hoặc ID..."}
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

                            {/* TRẠNG THÁI */}
                            <div className={styles.customDropdownWrap}>
                                <button type="button" onClick={() => setOpenDropdown(openDropdown === "STATUS" ? null : "STATUS")} className={styles.customDropdownTrigger}>
                                    <span>{selectedStatus === "ALL" ? (lang === "en" ? "All Status" : "Mọi trạng thái") : formatStatus(selectedStatus)}</span>
                                    <ChevronDown size={13} color="#D4AF37" />
                                </button>
                                {openDropdown === "STATUS" && (
                                    <div className={`${styles.customDropdownMenu} ${styles.customDropdownMenuRight}`}>
                                        {(["ALL", "ACTIVE", "SUSPENDED"] as const).map((st) => (
                                            <button key={st} type="button" onClick={() => { setSelectedStatus(st); setOpenDropdown(null); }} className={`${styles.customDropdownItem} ${selectedStatus === st ? styles.customDropdownItemActive : ""}`}>
                                                <span>{st === "ALL" ? (lang === "en" ? "All Status" : "Mọi trạng thái") : formatStatus(st)}</span>
                                                {selectedStatus === st && <Check size={13} color="#D4AF37" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* SẮP XẾP */}
                            <div className={styles.customDropdownWrap}>
                                <button type="button" onClick={() => setOpenDropdown(openDropdown === "SORT" ? null : "SORT")} className={styles.customDropdownTrigger}>
                                    <ArrowUpDown size={13} color="#D4AF37" />
                                    <span>
                                        {sortBy === "NAME"
                                            ? (lang === "en" ? "Name A-Z" : "Tên A-Z")
                                            : sortBy === "ID"
                                                ? "ID"
                                                : (lang === "en" ? "Machines" : "Số máy")}
                                    </span>
                                    <ChevronDown size={13} color="#D4AF37" />
                                </button>
                                {openDropdown === "SORT" && (
                                    <div className={`${styles.customDropdownMenu} ${styles.customDropdownMenuRight}`}>
                                        {(
                                            [
                                                { id: "NAME", label: lang === "en" ? "Name A-Z" : "Tên A-Z" },
                                                { id: "ID", label: "ID" },
                                                { id: "MACHINES", label: lang === "en" ? "Machines Count" : "Số lượng máy" },
                                            ] as const
                                        ).map((opt) => (
                                            <button key={opt.id} type="button" onClick={() => { setSortBy(opt.id); setOpenDropdown(null); }} className={`${styles.customDropdownItem} ${sortBy === opt.id ? styles.customDropdownItemActive : ""}`}>
                                                <span>{opt.label}</span>
                                                {sortBy === opt.id && <Check size={13} color="#D4AF37" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* GRID / LIST TOGGLE */}
                            <div className={styles.quickRangePillsGroup}>
                                <button type="button" onClick={() => setViewMode("grid")} className={`${styles.quickRangePill} ${viewMode === "grid" ? styles.quickRangePillActive : ""}`}>
                                    <LayoutGrid size={14} />
                                </button>
                                <button type="button" onClick={() => setViewMode("list")} className={`${styles.quickRangePill} ${viewMode === "list" ? styles.quickRangePillActive : ""}`}>
                                    <ListIcon size={14} />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* DANH SÁCH THƯƠNG HIỆU */}
                    {filteredBrands.length === 0 ? (
                        <div className={styles.glassCard} style={{ textAlign: "center", padding: "3rem" }}>
                            <p style={{ color: "#F5E6AD", fontWeight: 700, marginBottom: "0.75rem" }}>
                                {lang === "en" ? "No brands found" : "Không tìm thấy thương hiệu phù hợp"}
                            </p>
                            <button type="button" onClick={() => { setSearchQuery(""); setSelectedStatus("ALL"); }} className={styles.secondaryGoldBtn}>
                                {lang === "en" ? "Clear Filters" : "Xóa lọc"}
                            </button>
                        </div>
                    ) : viewMode === "grid" ? (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "1rem" }}>
                            {filteredBrands.map((brand) => {
                                const brandMachines = machinesByBrandId.get(brand.id) ?? [];
                                return (
                                    <div
                                        key={brand.id}
                                        onClick={() => setSelectedBrandId(brand.id)}
                                        style={{ background: "#121622", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "14px", padding: "1.1rem", cursor: "pointer", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "0.9rem", transition: "border-color 0.18s ease" }}
                                    >
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
                                            <div className={styles.productImageCell}>
                                                <div className={styles.imagePlaceholder} style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, rgba(212,175,55,0.22), rgba(24,29,44,0.95))", color: "#F5E6AD", fontWeight: 800, fontSize: "0.95rem" }}>
                                                    {getBrandInitials(brand.name)}
                                                </div>
                                                <div>
                                                    <div style={{ fontWeight: 700, fontSize: "1rem", color: "#FFFFFF" }}>{brand.name}</div>
                                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>Brand ID #{brand.id}</div>
                                                </div>
                                            </div>
                                            <span className={brand.status === "ACTIVE" ? styles.badgeActive : styles.badgeLocked}>
                                                {brand.status === "ACTIVE" ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                                                {formatStatus(brand.status)}
                                            </span>
                                        </div>

                                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.6rem 0.75rem", background: "#0B0D14", borderRadius: "9px", border: "1px solid rgba(255,255,255,0.06)", fontSize: "0.8rem" }}>
                                            <span style={{ color: "#94A3B8", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                                                <Cpu size={13} color="#D4AF37" />
                                                {lang === "en" ? "Machines" : "Máy Kiosk"}
                                            </span>
                                            <strong style={{ color: "#F5E6AD" }}>{brandMachines.length}</strong>
                                        </div>

                                        <div style={{ display: "flex", gap: "0.5rem" }} onClick={(e) => e.stopPropagation()}>
                                            <button type="button" onClick={(e) => openEditModal(brand, e)} className={styles.secondaryGoldBtn} style={{ flex: 1 }}>
                                                <Edit3 size={13} color="#D4AF37" />
                                                <span>{lang === "en" ? "Rename" : "Đổi tên"}</span>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={(e) => void handleToggleBrandStatus(brand, e)}
                                                className={styles.secondaryGoldBtn}
                                                style={{ flex: 1, color: brand.status === "ACTIVE" ? "#F87171" : "#34D399" }}
                                            >
                                                <Power size={13} />
                                                <span>{brand.status === "ACTIVE" ? (lang === "en" ? "Suspend" : "Đình chỉ") : (lang === "en" ? "Activate" : "Kích hoạt")}</span>
                                            </button>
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
                                            <th>ID</th>
                                            <th>{lang === "en" ? "Brand Name" : "Tên thương hiệu"}</th>
                                            <th>{lang === "en" ? "Machines" : "Số máy Kiosk"}</th>
                                            <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                            <th style={{ textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredBrands.map((brand) => {
                                            const brandMachines = machinesByBrandId.get(brand.id) ?? [];
                                            return (
                                                <tr key={brand.id} className={styles.tableRow} onClick={() => setSelectedBrandId(brand.id)}>
                                                    <td className={styles.tableCell}><strong style={{ color: "#F5E6AD" }}>#{brand.id}</strong></td>
                                                    <td className={styles.tableCell}>
                                                        <div className={styles.productImageCell}>
                                                            <div className={styles.imagePlaceholder} style={{ width: 36, height: 36, minWidth: 36, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(212,175,55,0.16)", color: "#F5E6AD", fontWeight: 800, fontSize: "0.8rem" }}>
                                                                {getBrandInitials(brand.name)}
                                                            </div>
                                                            <strong>{brand.name}</strong>
                                                        </div>
                                                    </td>
                                                    <td className={styles.tableCell}>{brandMachines.length}</td>
                                                    <td className={styles.tableCell}>
                                                        <span className={brand.status === "ACTIVE" ? styles.badgeActive : styles.badgeLocked}>
                                                            {brand.status === "ACTIVE" ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                                                            {formatStatus(brand.status)}
                                                        </span>
                                                    </td>
                                                    <td className={styles.tableCell} style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                                                        <div style={{ display: "inline-flex", gap: "0.45rem" }}>
                                                            <button type="button" onClick={(e) => openEditModal(brand, e)} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.65rem", fontSize: "0.76rem" }}>
                                                                <Edit3 size={13} color="#D4AF37" />
                                                                <span>{lang === "en" ? "Rename" : "Đổi tên"}</span>
                                                            </button>
                                                            <button type="button" disabled={busy} onClick={(e) => void handleToggleBrandStatus(brand, e)} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.65rem", fontSize: "0.76rem", color: brand.status === "ACTIVE" ? "#F87171" : "#34D399" }}>
                                                                <Power size={13} />
                                                                <span>{brand.status === "ACTIVE" ? (lang === "en" ? "Suspend" : "Đình chỉ") : (lang === "en" ? "Activate" : "Kích hoạt")}</span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* DRAWER CHI TIẾT THƯƠNG HIỆU */}
            {selectedBrand && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedBrandId(null)}>
                    <div className={styles.drawerPanel} onClick={(e) => e.stopPropagation()}>
                        <div className={styles.drawerHeroBanner}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                                <div className={styles.productImageCell}>
                                    <div className={styles.imagePlaceholder} style={{ width: 52, height: 52, minWidth: 52, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(212,175,55,0.18)", color: "#F5E6AD", fontWeight: 800, fontSize: "1.1rem" }}>
                                        {getBrandInitials(selectedBrand.name)}
                                    </div>
                                    <div>
                                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                            <h2 className={styles.modalTitle} style={{ margin: 0 }}>{selectedBrand.name}</h2>
                                            <span className={selectedBrand.status === "ACTIVE" ? styles.badgeActive : styles.badgeLocked}>
                                                {formatStatus(selectedBrand.status)}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: "2px" }}>Brand ID #{selectedBrand.id}</div>
                                    </div>
                                </div>
                                <div style={{ display: "flex", gap: "0.45rem" }}>
                                    <button type="button" onClick={() => openEditModal(selectedBrand)} className={styles.secondaryGoldBtn}>
                                        <Edit3 size={14} color="#D4AF37" />
                                        <span>{lang === "en" ? "Rename" : "Đổi tên"}</span>
                                    </button>
                                    <button type="button" onClick={() => setSelectedBrandId(null)} className={styles.secondaryGoldBtn} style={{ padding: "0.45rem 0.6rem" }}>
                                        <X size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className={styles.drawerBody}>
                            <div style={{ fontSize: "0.84rem", fontWeight: 700, color: "#F5E6AD", marginBottom: "0.65rem" }}>
                                {lang === "en" ? "Assigned Kiosk Machines" : "Danh sách máy Kiosk thuộc thương hiệu"} ({(machinesByBrandId.get(selectedBrand.id) ?? []).length})
                            </div>
                            {(machinesByBrandId.get(selectedBrand.id) ?? []).length === 0 ? (
                                <div className={styles.glassCard} style={{ color: "#94A3B8", fontSize: "0.84rem" }}>
                                    {lang === "en" ? "No machines assigned to this brand yet." : "Chưa có máy Kiosk nào liên kết với thương hiệu này."}
                                </div>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                                    {(machinesByBrandId.get(selectedBrand.id) ?? []).map((m) => (
                                        <div key={m.id} className={styles.glassCard} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
                                            <div>
                                                <div style={{ fontWeight: 700 }}>{m.deviceIdentity} <span style={{ color: "#94A3B8", fontWeight: 500 }}>({m.serialNumber})</span></div>
                                                <div style={{ fontSize: "0.78rem", color: "#CBD5E1", marginTop: "2px" }}>
                                                    <MapPin size={12} color="#D4AF37" style={{ display: "inline", marginRight: "4px" }} />
                                                    {m.locationName || "—"} • {m.connectionStatus} / {m.operatingStatus}
                                                </div>
                                            </div>
                                            <button type="button" onClick={() => router.push(`/machines/${m.id}`)} className={styles.secondaryGoldBtn} style={{ padding: "0.38rem 0.65rem", fontSize: "0.76rem" }}>
                                                <span>{lang === "en" ? "Open" : "Mở máy"}</span>
                                                <ArrowUpRight size={12} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL THÊM / SỬA THƯƠNG HIỆU */}
            {isModalOpen && (
                <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 className={styles.modalTitle} style={{ margin: 0 }}>
                                {editingBrand
                                    ? (lang === "en" ? `Rename Brand #${editingBrand.id}` : `Đổi tên thương hiệu #${editingBrand.id}`)
                                    : (lang === "en" ? "Add New Brand" : "Thêm thương hiệu mới")}
                            </h3>
                            <button type="button" onClick={() => setIsModalOpen(false)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.5rem" }}>
                                <X size={15} />
                            </button>
                        </div>

                        {formError && (
                            <div style={{ marginBottom: "0.85rem", padding: "0.7rem 0.9rem", borderRadius: "9px", background: "rgba(248, 113, 113, 0.14)", border: "1px solid rgba(248, 113, 113, 0.4)", color: "#F87171", fontSize: "0.82rem" }}>
                                {formError}
                            </div>
                        )}

                        <form onSubmit={(e) => void handleSaveBrand(e)}>
                            <div style={{ marginBottom: "1.1rem" }}>
                                <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                    {lang === "en" ? "Brand Name *" : "Tên thương hiệu *"}
                                </label>
                                <input
                                    type="text"
                                    required
                                    maxLength={120}
                                    value={formName}
                                    onChange={(e) => setFormName(e.target.value)}
                                    placeholder={lang === "en" ? "e.g. Maison Francis Kurkdjian" : "VD: Chanel, Dior, Creed..."}
                                    className={styles.searchInput}
                                    style={{ paddingLeft: "0.75rem" }}
                                />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                                <button type="button" onClick={() => setIsModalOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={busy} className={styles.primaryGoldBtn}>
                                    <Check size={14} />
                                    <span>{busy ? (lang === "en" ? "Saving..." : "Đang lưu...") : (lang === "en" ? "Save Brand" : "Lưu thương hiệu")}</span>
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
