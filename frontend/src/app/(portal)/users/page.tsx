// noinspection SpellCheckingInspection
"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "./users.module.css";
import {
    Search,
    UserPlus,
    Shield,
    Lock,
    Unlock,
    CheckCircle2,
    AlertCircle,
    RefreshCw,
    Edit3,
    X,
    Key,
    Users,
    Globe,
    Power,
    Check,
} from "lucide-react";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import LuxurySelect from "@/components/ui/LuxurySelect";
import { getCurrentUser } from "@/lib/auth-api";
import { getBrands, BrandResponse } from "@/lib/brands-api";
import {
    activateUser,
    createBrandAdmin,
    createUser,
    deactivateUser,
    getUsers,
    lockUser,
    resetUserPassword,
    updateUser,
    updateUserRoles,
    UserResponse,
    UserRole,
    UserStatus,
} from "@/lib/users-api";

const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

const ROLE_META: { value: UserRole; code: string; labelEn: string; labelVi: string; descEn: string; descVi: string; color: string }[] = [
    { value: "PLATFORM_SUPER_ADMIN", code: "PSA", labelEn: "Platform Super Admin", labelVi: "Quản trị viên nền tảng", descEn: "Platform-wide governance, brands, users, and audit logs.", descVi: "Quản trị toàn nền tảng, thương hiệu, nhân sự và nhật ký bảo mật.", color: "#D4AF37" },
    { value: "BRAND_ADMIN", code: "BA", labelEn: "Brand Admin", labelVi: "Quản trị thương hiệu", descEn: "Manages catalog, pricing, and staff within a brand tenant.", descVi: "Quản lý sản phẩm, giá bán và nhân sự trong phạm vi thương hiệu.", color: "#A78BFA" },
    { value: "OPERATIONS_MANAGER", code: "OM", labelEn: "Operations Manager", labelVi: "Quản lý vận hành", descEn: "Monitors fleet, alerts, maintenance tickets, and orders.", descVi: "Giám sát đội máy, cảnh báo, điều phối bảo trì và giao dịch.", color: "#38BDF8" },
    { value: "TECHNICIAN", code: "TE", labelEn: "Technician", labelVi: "Kỹ thuật viên", descEn: "Executes field maintenance, repairs, and diagnostic sprays.", descVi: "Thực thi bảo trì hiện trường, sửa chữa và xịt chẩn đoán.", color: "#34D399" },
    { value: "INVENTORY_STAFF", code: "IS", labelEn: "Inventory Staff", labelVi: "Nhân viên kho", descEn: "Manages fragrance bottles, stock batches, and refills.", descVi: "Quản lý bình nước hoa, tồn kho và nạp bình cho máy.", color: "#FBBF24" },
    { value: "VIEWER", code: "VW", labelEn: "Viewer", labelVi: "Người xem", descEn: "Read-only access to dashboards and operational reports.", descVi: "Chỉ xem tổng quan và báo cáo, không có quyền chỉnh sửa.", color: "#94A3B8" },
    { value: "CUSTOMER", code: "CUS", labelEn: "Customer", labelVi: "Khách hàng", descEn: "End-user customer account.", descVi: "Tài khoản khách hàng sử dụng dịch vụ.", color: "#CBD5E1" },
];

function getRoleMeta(role: UserRole | undefined) {
    return ROLE_META.find((r) => r.value === role) || ROLE_META[5];
}

export default function UsersManagementPage(): React.ReactElement {
    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [self, setSelf] = useState<{ id: number; brandId: number | null; roles: string[] } | null>(null);

    const [users, setUsers] = useState<UserResponse[]>([]);
    const [brands, setBrands] = useState<BrandResponse[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [busy, setBusy] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>("");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const [activeTab, setActiveTab] = useState<"users" | "roles">("users");
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>("ALL");
    const [selectedBrandFilter, setSelectedBrandFilter] = useState<string>("ALL");
    const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("ALL");

    // Modal Create / Edit
    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
    const [formName, setFormName] = useState<string>("");
    const [formEmail, setFormEmail] = useState<string>("");
    const [formRole, setFormRole] = useState<UserRole>("OPERATIONS_MANAGER");
    const [formBrandId, setFormBrandId] = useState<string>("");
    const [formPassword, setFormPassword] = useState<string>("");
    const [formError, setFormError] = useState<string>("");

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const isPsa = Boolean(self?.roles.includes("PSA")) || currentRole === "PSA";

    const brandMap = useMemo(
        () => new Map(brands.map((b) => [b.id, b])),
        [brands],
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

    const formatStatus = (st: UserStatus) => {
        const map: Record<UserStatus, { en: string; vi: string }> = {
            ACTIVE: { en: "Active", vi: "Hoạt động" },
            LOCKED: { en: "Locked", vi: "Đã khóa" },
            DISABLED: { en: "Disabled", vi: "Vô hiệu hóa" },
        };
        return map[st]?.[lang] || st;
    };

    const loadData = useCallback(async () => {
        setLoading(true);
        setErrorMsg("");
        try {
            const [current, listedUsers] = await Promise.all([getCurrentUser(), getUsers()]);
            const roleCodes = current.roles ?? [];
            const resolvedRole = normalizeRole(roleCodes[0]);
            setCurrentRole(resolvedRole);
            setSelf({ id: current.id, brandId: current.brandId, roles: roleCodes });
            setUsers(listedUsers);
            if (roleCodes.includes("PSA") || resolvedRole === "PSA") {
                const listedBrands = await getBrands().catch(() => [] as BrandResponse[]);
                setBrands(listedBrands);
            }
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Không thể tải danh sách người dùng.");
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

    const stats = useMemo(() => ({
        total: users.length,
        active: users.filter((u) => u.status === "ACTIVE").length,
        locked: users.filter((u) => u.status === "LOCKED").length,
        disabled: users.filter((u) => u.status === "DISABLED").length,
    }), [users]);

    const filteredUsers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return users.filter((u) => {
            const matchSearch =
                !q ||
                u.fullName.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                String(u.id).includes(q);
            const matchRole = selectedRoleFilter === "ALL" || u.roles.includes(selectedRoleFilter as UserRole);
            const matchStatus = selectedStatusFilter === "ALL" || u.status === selectedStatusFilter;
            const matchBrand =
                selectedBrandFilter === "ALL" ||
                (selectedBrandFilter === "GLOBAL" ? u.brandId === null : String(u.brandId) === selectedBrandFilter);
            return matchSearch && matchRole && matchStatus && matchBrand;
        });
    }, [users, searchQuery, selectedRoleFilter, selectedStatusFilter, selectedBrandFilter]);

    const availableModalRoles = useMemo(() => {
        return ROLE_META.filter((item) => {
            if (editingUser?.brandId === null) return editingUser.roles.includes(item.value);
            if (editingUser && !editingUser.roles.includes("CUSTOMER")) {
                return item.value !== "PLATFORM_SUPER_ADMIN" && item.value !== "CUSTOMER";
            }
            if (editingUser?.roles.includes("CUSTOMER")) return item.value === "CUSTOMER";
            return isPsa || (item.value !== "PLATFORM_SUPER_ADMIN" && item.value !== "BRAND_ADMIN" && item.value !== "CUSTOMER");
        });
    }, [editingUser, isPsa]);

    const openCreateModal = () => {
        setEditingUser(null);
        setFormName("");
        setFormEmail("");
        setFormRole("OPERATIONS_MANAGER");
        setFormBrandId(brands[0] ? String(brands[0].id) : "");
        setFormPassword("");
        setFormError("");
        setIsModalOpen(true);
    };

    const openEditModal = (user: UserResponse) => {
        setEditingUser(user);
        setFormName(user.fullName);
        setFormEmail(user.email);
        setFormRole((user.roles[0] as UserRole) || "VIEWER");
        setFormBrandId(user.brandId === null ? "" : String(user.brandId));
        setFormPassword("");
        setFormError("");
        setIsModalOpen(true);
    };

    const handleSubmitForm = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError("");
        if (!formName.trim() || !formEmail.trim()) {
            setFormError(lang === "en" ? "Full name and email are required." : "Vui lòng nhập họ tên và email.");
            return;
        }
        setBusy(true);
        setErrorMsg("");
        try {
            if (editingUser) {
                let result = await updateUser(editingUser.id, {
                    fullName: formName.trim(),
                    email: formEmail.trim(),
                });
                setUsers((current) => current.map((u) => (u.id === result.id ? result : u)));

                if (formRole !== (result.roles[0] ?? "")) {
                    result = await updateUserRoles(editingUser.id, [formRole]);
                    setUsers((current) => current.map((u) => (u.id === result.id ? result : u)));
                }
                if (formPassword && editingUser.id !== self?.id) {
                    result = await resetUserPassword(editingUser.id, formPassword);
                    setUsers((current) => current.map((u) => (u.id === result.id ? result : u)));
                }
                showToast(lang === "en" ? `Updated ${result.fullName}.` : `Đã cập nhật tài khoản ${result.fullName}.`);
            } else {
                if (!formPassword) {
                    setFormError(lang === "en" ? "Initial password is required." : "Vui lòng nhập mật khẩu ban đầu.");
                    setBusy(false);
                    return;
                }
                const created =
                    formRole === "BRAND_ADMIN"
                        ? await createBrandAdmin({
                            brandId: Number(formBrandId),
                            email: formEmail.trim(),
                            fullName: formName.trim(),
                            password: formPassword,
                        })
                        : await createUser({
                            brandId:
                                formRole === "PLATFORM_SUPER_ADMIN"
                                    ? null
                                    : isPsa
                                        ? Number(formBrandId)
                                        : self?.brandId ?? null,
                            email: formEmail.trim(),
                            fullName: formName.trim(),
                            password: formPassword,
                            roles: [formRole],
                        });
                setUsers((current) => [...current, created]);
                showToast(lang === "en" ? `Created user ${created.email}.` : `Đã tạo tài khoản ${created.email}.`);
            }
            setIsModalOpen(false);
        } catch (err) {
            setFormError(err instanceof Error ? err.message : "Không thể lưu thông tin tài khoản.");
        } finally {
            setBusy(false);
        }
    };

    const handleChangeStatus = async (user: UserResponse, action: "lock" | "activate" | "deactivate") => {
        if (action === "deactivate") {
            const ok = window.confirm(
                lang === "en"
                    ? `Deactivate account ${user.email}?`
                    : `Vô hiệu hóa tài khoản ${user.email}?`,
            );
            if (!ok) return;
        }
        setBusy(true);
        setErrorMsg("");
        try {
            const updated =
                action === "lock"
                    ? await lockUser(user.id)
                    : action === "deactivate"
                        ? await deactivateUser(user.id)
                        : await activateUser(user.id);
            setUsers((current) => current.map((u) => (u.id === updated.id ? updated : u)));
            showToast(
                lang === "en"
                    ? `Account ${updated.email} is now ${updated.status}.`
                    : `Đã chuyển tài khoản ${updated.email} sang ${formatStatus(updated.status)}.`,
            );
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Không thể thay đổi trạng thái tài khoản.");
        } finally {
            setBusy(false);
        }
    };

    const renderStatusBadge = (status: UserStatus) => {
        if (status === "ACTIVE") {
            return <span className={styles.badgeActive}><CheckCircle2 size={11} /> {formatStatus(status)}</span>;
        }
        if (status === "LOCKED") {
            return <span className={styles.badgeLocked}><Lock size={11} /> {formatStatus(status)}</span>;
        }
        return <span className={styles.badgeInactive}><AlertCircle size={11} /> {formatStatus(status)}</span>;
    };

    const renderRoleBadge = (role: UserRole) => {
        const meta = getRoleMeta(role);
        return (
            <span
                key={role}
                style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "0.2rem 0.55rem",
                    borderRadius: "99px",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: meta.color,
                    border: `1px solid ${meta.color}55`,
                    background: `${meta.color}1A`,
                    whiteSpace: "nowrap",
                }}
            >
                <Shield size={11} />
                {lang === "en" ? meta.labelEn : meta.labelVi}
            </span>
        );
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Users & Access Control" : "Quản lý Người dùng & Phân quyền"}</h1>
                        <div className={styles.scopeBadge}>
                            <Users size={14} color="#D4AF37" />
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
                        <button type="button" onClick={openCreateModal} className={styles.primaryGoldBtn}>
                            <UserPlus size={15} />
                            <span>{lang === "en" ? "Add User" : "Tạo tài khoản"}</span>
                        </button>
                    </div>
                </div>

                {/* 4 KPI */}
                <div className={styles.statsGrid}>
                    <div
                        onClick={() => setSelectedStatusFilter("ALL")}
                        className={`${styles.statCard} ${selectedStatusFilter === "ALL" ? styles.statCardActive : ""}`}
                    >
                        <div className={styles.statLabel}>{lang === "en" ? "Total Accounts" : "Tổng tài khoản"}</div>
                        <div className={styles.statValue}>{stats.total}</div>
                    </div>
                    <div
                        onClick={() => setSelectedStatusFilter("ACTIVE")}
                        className={`${styles.statCard} ${selectedStatusFilter === "ACTIVE" ? styles.statCardActive : ""}`}
                    >
                        <div className={styles.statLabel}>{lang === "en" ? "Active" : "Đang hoạt động"}</div>
                        <div className={styles.statValue} style={{ color: "#34D399" }}>{stats.active}</div>
                    </div>
                    <div
                        onClick={() => setSelectedStatusFilter("LOCKED")}
                        className={`${styles.statCard} ${selectedStatusFilter === "LOCKED" ? styles.statCardActive : ""}`}
                    >
                        <div className={styles.statLabel}>{lang === "en" ? "Locked" : "Đang bị khóa"}</div>
                        <div className={styles.statValue} style={{ color: "#F87171" }}>{stats.locked}</div>
                    </div>
                    <div
                        onClick={() => setSelectedStatusFilter("DISABLED")}
                        className={`${styles.statCard} ${selectedStatusFilter === "DISABLED" ? styles.statCardActive : ""}`}
                    >
                        <div className={styles.statLabel}>{lang === "en" ? "Disabled" : "Vô hiệu hóa"}</div>
                        <div className={styles.statValue} style={{ color: "#94A3B8" }}>{stats.disabled}</div>
                    </div>
                </div>
            </div>

            {errorMsg && (
                <div role="alert" style={{ padding: "0.85rem 1rem", marginBottom: "1rem", borderRadius: "10px", background: "rgba(248, 113, 113, 0.14)", border: "1px solid rgba(248, 113, 113, 0.4)", color: "#F87171", fontSize: "0.84rem" }}>
                    {errorMsg}
                </div>
            )}

            {/* TABS */}
            <div className={styles.tabsContainer}>
                <button type="button" onClick={() => setActiveTab("users")} className={`${styles.tabButton} ${activeTab === "users" ? styles.tabButtonActive : ""}`}>
                    <Users size={14} />
                    <span>{lang === "en" ? `Accounts (${users.length})` : `Tài khoản (${users.length})`}</span>
                </button>
                <button type="button" onClick={() => setActiveTab("roles")} className={`${styles.tabButton} ${activeTab === "roles" ? styles.tabButtonActive : ""}`}>
                    <Shield size={14} />
                    <span>{lang === "en" ? "Roles Directory" : "Danh mục Vai trò"}</span>
                </button>
            </div>

            {activeTab === "users" ? (
                <>
                    {/* FILTER BAR */}
                    <div className={styles.filterBar}>
                        <div className={styles.searchWrapper}>
                            <Search className={styles.searchIcon} />
                            <input
                                type="text"
                                placeholder={lang === "en" ? "Search name, email, or user ID..." : "Tìm họ tên, email hoặc ID..."}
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

                        <LuxurySelect
                            value={selectedRoleFilter}
                            onChange={setSelectedRoleFilter}
                            minWidth="175px"
                            options={[
                                { value: "ALL", label: lang === "en" ? "All Roles" : "Tất cả vai trò" },
                                ...ROLE_META.map((r) => ({ value: r.value, label: lang === "en" ? r.labelEn : r.labelVi })),
                            ]}
                        />

                        {isPsa && brands.length > 0 && (
                            <LuxurySelect
                                value={selectedBrandFilter}
                                onChange={setSelectedBrandFilter}
                                minWidth="175px"
                                options={[
                                    { value: "ALL", label: lang === "en" ? "All Brands" : "Tất cả thương hiệu" },
                                    { value: "GLOBAL", label: lang === "en" ? "Platform (Global)" : "Toàn nền tảng" },
                                    ...brands.map((b) => ({ value: String(b.id), label: b.name })),
                                ]}
                            />
                        )}

                        <LuxurySelect
                            value={selectedStatusFilter}
                            onChange={setSelectedStatusFilter}
                            minWidth="150px"
                            options={[
                                { value: "ALL", label: lang === "en" ? "All Status" : "Mọi trạng thái" },
                                { value: "ACTIVE", label: formatStatus("ACTIVE") },
                                { value: "LOCKED", label: formatStatus("LOCKED") },
                                { value: "DISABLED", label: formatStatus("DISABLED") },
                            ]}
                        />

                        {(searchQuery || selectedRoleFilter !== "ALL" || selectedBrandFilter !== "ALL" || selectedStatusFilter !== "ALL") && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchQuery("");
                                    setSelectedRoleFilter("ALL");
                                    setSelectedBrandFilter("ALL");
                                    setSelectedStatusFilter("ALL");
                                }}
                                className={styles.secondaryGoldBtn}
                            >
                                <RefreshCw size={13} />
                                <span>{lang === "en" ? "Clear" : "Xóa lọc"}</span>
                            </button>
                        )}
                    </div>

                    {/* TABLE */}
                    <div className={styles.tableCard}>
                        <div className={styles.tableScrollContainer}>
                            <table className={styles.table}>
                                <thead className={styles.tableHead}>
                                    <tr>
                                        <th>ID</th>
                                        <th>{lang === "en" ? "User" : "Người dùng"}</th>
                                        <th>{lang === "en" ? "Role" : "Vai trò"}</th>
                                        <th>{lang === "en" ? "Brand Scope" : "Thương hiệu"}</th>
                                        <th>{lang === "en" ? "Status" : "Trạng thái"}</th>
                                        <th style={{ textAlign: "right" }}>{lang === "en" ? "Actions" : "Thao tác"}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td className={styles.tableCell} colSpan={6} style={{ textAlign: "center", padding: "2.5rem", color: "#94A3B8" }}>
                                                {lang === "en" ? "Loading users..." : "Đang tải danh sách tài khoản..."}
                                            </td>
                                        </tr>
                                    ) : filteredUsers.length === 0 ? (
                                        <tr>
                                            <td className={styles.tableCell} colSpan={6} style={{ textAlign: "center", padding: "2.5rem", color: "#94A3B8" }}>
                                                {lang === "en" ? "No users match the current filters." : "Không có tài khoản nào phù hợp."}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredUsers.map((user) => {
                                            const isSelf = user.id === self?.id;
                                            const brandName = user.brandId == null
                                                ? (lang === "en" ? "Global Platform" : "Toàn nền tảng")
                                                : brandMap.get(user.brandId)?.name || `Brand #${user.brandId}`;
                                            return (
                                                <tr key={user.id} className={styles.tableRow}>
                                                    <td className={styles.tableCell}><strong style={{ color: "#F5E6AD" }}>#{user.id}</strong></td>
                                                    <td className={styles.tableCell}>
                                                        <div style={{ fontWeight: 700 }}>
                                                            {user.fullName}
                                                            {isSelf && <span style={{ marginLeft: "6px", fontSize: "0.7rem", color: "#D4AF37", border: "1px solid rgba(212,175,55,0.45)", padding: "1px 6px", borderRadius: "99px" }}>{lang === "en" ? "You" : "Bạn"}</span>}
                                                        </div>
                                                        <div style={{ fontSize: "0.76rem", color: "#94A3B8" }}>{user.email}</div>
                                                    </td>
                                                    <td className={styles.tableCell}>
                                                        <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                                                            {user.roles.map((r) => renderRoleBadge(r))}
                                                        </div>
                                                    </td>
                                                    <td className={styles.tableCell}>{brandName}</td>
                                                    <td className={styles.tableCell}>{renderStatusBadge(user.status)}</td>
                                                    <td className={styles.tableCell} style={{ textAlign: "right" }}>
                                                        <div style={{ display: "inline-flex", gap: "0.35rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                                                            <button
                                                                type="button"
                                                                disabled={isSelf}
                                                                onClick={() => openEditModal(user)}
                                                                className={styles.secondaryGoldBtn}
                                                                style={{ padding: "0.36rem 0.6rem", fontSize: "0.75rem", opacity: isSelf ? 0.4 : 1 }}
                                                            >
                                                                <Edit3 size={12} color="#D4AF37" />
                                                                <span>{lang === "en" ? "Edit" : "Sửa"}</span>
                                                            </button>
                                                            {!isSelf && user.status === "ACTIVE" && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => void handleChangeStatus(user, "lock")}
                                                                    className={styles.secondaryGoldBtn}
                                                                    style={{ padding: "0.36rem 0.6rem", fontSize: "0.75rem", color: "#FBBF24" }}
                                                                >
                                                                    <Lock size={12} />
                                                                    <span>{lang === "en" ? "Lock" : "Khóa"}</span>
                                                                </button>
                                                            )}
                                                            {!isSelf && user.status === "LOCKED" && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => void handleChangeStatus(user, "activate")}
                                                                    className={styles.secondaryGoldBtn}
                                                                    style={{ padding: "0.36rem 0.6rem", fontSize: "0.75rem", color: "#34D399" }}
                                                                >
                                                                    <Unlock size={12} />
                                                                    <span>{lang === "en" ? "Unlock" : "Mở khóa"}</span>
                                                                </button>
                                                            )}
                                                            {!isSelf && user.status === "DISABLED" && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => void handleChangeStatus(user, "activate")}
                                                                    className={styles.secondaryGoldBtn}
                                                                    style={{ padding: "0.36rem 0.6rem", fontSize: "0.75rem", color: "#34D399" }}
                                                                >
                                                                    <Power size={12} />
                                                                    <span>{lang === "en" ? "Activate" : "Kích hoạt"}</span>
                                                                </button>
                                                            )}
                                                            {!isSelf && user.status !== "DISABLED" && (
                                                                <button
                                                                    type="button"
                                                                    disabled={busy}
                                                                    onClick={() => void handleChangeStatus(user, "deactivate")}
                                                                    className={styles.secondaryGoldBtn}
                                                                    style={{ padding: "0.36rem 0.6rem", fontSize: "0.75rem", color: "#F87171" }}
                                                                >
                                                                    <Power size={12} />
                                                                    <span>{lang === "en" ? "Disable" : "Vô hiệu"}</span>
                                                                </button>
                                                            )}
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
                </>
            ) : (
                <div className={styles.rolesGrid}>
                    {ROLE_META.map((r) => {
                        const count = users.filter((u) => u.roles.includes(r.value)).length;
                        return (
                            <div
                                key={r.value}
                                className={styles.roleCard}
                                onClick={() => {
                                    setSelectedRoleFilter(r.value);
                                    setActiveTab("users");
                                }}
                            >
                                <div>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                                        <span style={{ fontSize: "0.75rem", fontWeight: 800, color: r.color, border: `1px solid ${r.color}55`, background: `${r.color}1A`, padding: "0.2rem 0.55rem", borderRadius: "99px" }}>
                                            {r.code}
                                        </span>
                                        <span style={{ fontSize: "0.76rem", color: "#94A3B8" }}>
                                            {count} {lang === "en" ? "users" : "tài khoản"}
                                        </span>
                                    </div>
                                    <h3 style={{ margin: "0 0 0.35rem 0", fontSize: "1rem", fontWeight: 700 }}>
                                        {lang === "en" ? r.labelEn : r.labelVi}
                                    </h3>
                                    <p style={{ margin: 0, fontSize: "0.82rem", color: "#CBD5E1", lineHeight: 1.5 }}>
                                        {lang === "en" ? r.descEn : r.descVi}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* MODAL TẠO / SỬA NGƯỜI DÙNG */}
            {isModalOpen && (
                <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                            <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
                                {editingUser
                                    ? (lang === "en" ? `Edit User #${editingUser.id}` : `Chỉnh sửa tài khoản #${editingUser.id}`)
                                    : (lang === "en" ? "Create New User" : "Tạo tài khoản mới")}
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

                        <form onSubmit={(e) => void handleSubmitForm(e)} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Full Name *" : "Họ và tên *"}
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        maxLength={120}
                                        value={formName}
                                        onChange={(e) => setFormName(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ paddingLeft: "0.75rem" }}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        Email *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        maxLength={160}
                                        value={formEmail}
                                        onChange={(e) => setFormEmail(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ paddingLeft: "0.75rem" }}
                                    />
                                </div>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: isPsa && formRole !== "PLATFORM_SUPER_ADMIN" ? "1fr 1fr" : "1fr", gap: "0.75rem" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Role" : "Vai trò"}
                                    </label>
                                    <select
                                        value={formRole}
                                        onChange={(e) => setFormRole(e.target.value as UserRole)}
                                        disabled={Boolean(editingUser && (!isPsa || editingUser.brandId === null))}
                                        className={styles.selectInput}
                                        style={{ width: "100%" }}
                                    >
                                        {availableModalRoles.map((r) => (
                                            <option key={r.value} value={r.value}>
                                                {lang === "en" ? r.labelEn : r.labelVi}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {isPsa && formRole !== "PLATFORM_SUPER_ADMIN" && (
                                    <div>
                                        <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                            {lang === "en" ? "Brand *" : "Thương hiệu *"}
                                        </label>
                                        <select
                                            required={!editingUser}
                                            disabled={Boolean(editingUser)}
                                            value={formBrandId}
                                            onChange={(e) => setFormBrandId(e.target.value)}
                                            className={styles.selectInput}
                                            style={{ width: "100%" }}
                                        >
                                            <option value="">{lang === "en" ? "Select brand" : "Chọn thương hiệu"}</option>
                                            {brands.map((b) => (
                                                <option key={b.id} value={b.id}>{b.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>

                            {!editingUser && (
                                <div>
                                    <label style={{ display: "block", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        {lang === "en" ? "Initial Password *" : "Mật khẩu ban đầu *"}
                                    </label>
                                    <input
                                        type="password"
                                        required
                                        maxLength={60}
                                        value={formPassword}
                                        onChange={(e) => setFormPassword(e.target.value)}
                                        className={styles.searchInput}
                                        style={{ paddingLeft: "0.75rem" }}
                                    />
                                </div>
                            )}

                            {editingUser && editingUser.id !== self?.id && (
                                <div>
                                    <label style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.78rem", color: "#CBD5E1", fontWeight: 600, marginBottom: "0.35rem" }}>
                                        <Key size={13} color="#D4AF37" />
                                        <span>{lang === "en" ? "Reset Password (optional)" : "Đặt lại mật khẩu (tùy chọn)"}</span>
                                    </label>
                                    <input
                                        type="password"
                                        maxLength={60}
                                        value={formPassword}
                                        onChange={(e) => setFormPassword(e.target.value)}
                                        placeholder={lang === "en" ? "Leave blank to keep current password" : "Để trống nếu không đổi mật khẩu"}
                                        className={styles.searchInput}
                                        style={{ paddingLeft: "0.75rem" }}
                                    />
                                </div>
                            )}

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.35rem" }}>
                                <button type="button" onClick={() => setIsModalOpen(false)} className={styles.secondaryGoldBtn}>
                                    {lang === "en" ? "Cancel" : "Hủy"}
                                </button>
                                <button type="submit" disabled={busy} className={styles.primaryGoldBtn}>
                                    <Check size={14} />
                                    <span>{busy ? (lang === "en" ? "Saving..." : "Đang lưu...") : editingUser ? (lang === "en" ? "Save Changes" : "Lưu thay đổi") : (lang === "en" ? "Create Account" : "Tạo tài khoản")}</span>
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
