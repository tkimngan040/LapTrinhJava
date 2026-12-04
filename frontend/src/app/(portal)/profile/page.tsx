// noinspection SpellCheckingInspection
"use client";

import React, { useCallback, useEffect, useState } from "react";
import styles from "./profile.module.css";
import {
    User,
    ShieldCheck,
    Globe,
    LogOut,
    CheckCircle2,
    RefreshCw,
    Building2,
    KeyRound,
    Mail,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, normalizeRole } from "@/lib/rbac";
import LuxurySelect from "@/components/ui/LuxurySelect";
import { getCurrentUser, logout } from "@/lib/auth-api";
import type { AuthUser } from "@/mocks";

const DEFAULT_AVATAR_SVG =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" rx="80" fill="#181D2C"/>
  <circle cx="80" cy="62" r="26" fill="#D4AF37" fill-opacity="0.9"/>
  <path d="M36 136c8-24 26-36 44-36s36 12 44 36" fill="#D4AF37" fill-opacity="0.72"/>
</svg>`);

const PROFILE_PREFS_KEY = "scentstation_profile_prefs_v2";
const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

export default function ProfileAccountPage(): React.ReactElement {
    const router = useRouter();

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [user, setUser] = useState<AuthUser | null>(null);
    const [currentRole, setCurrentRole] = useState<InternalRole>("VW");
    const [loading, setLoading] = useState<boolean>(true);
    const [loggingOut, setLoggingOut] = useState<boolean>(false);
    const [errorMsg, setErrorMsg] = useState<string>("");

    const [prefTimeZone, setPrefTimeZone] = useState<string>("Asia/Ho_Chi_Minh (GMT+07:00)");
    const [prefDateFormat, setPrefDateFormat] = useState<"YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY">("DD/MM/YYYY");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const roleConfig = ROLE_PERMISSIONS[currentRole];

    const showToast = useCallback((msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 4000);
    }, []);

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setErrorMsg("");
        try {
            const me = await getCurrentUser();
            setUser(me);
            setCurrentRole(normalizeRole(me.roles?.[0]));
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : "Không thể tải thông tin tài khoản.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        try {
            const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (savedLang === "vi" || savedLang === "en") setLang(savedLang);
            const rawPrefs = localStorage.getItem(PROFILE_PREFS_KEY);
            if (rawPrefs) {
                const p = JSON.parse(rawPrefs);
                if (p.prefTimeZone) setPrefTimeZone(p.prefTimeZone);
                if (p.prefDateFormat) setPrefDateFormat(p.prefDateFormat);
            }
        } catch {
            // Safe fallback
        }
        void loadProfile();
    }, [loadProfile]);

    const handleChangeLanguage = (nextLang: "en" | "vi") => {
        setLang(nextLang);
        try {
            localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
            window.dispatchEvent(new Event("scentstation-sync"));
        } catch {
            // Safe fallback
        }
    };

    const handleSavePreferences = () => {
        try {
            localStorage.setItem(PROFILE_PREFS_KEY, JSON.stringify({ prefTimeZone, prefDateFormat }));
            showToast(lang === "en" ? "Display preferences saved." : "Đã lưu tùy chọn hiển thị.");
        } catch {
            showToast(lang === "en" ? "Unable to save browser preferences." : "Không thể lưu tùy chọn trên trình duyệt.");
        }
    };

    const handleLogout = async () => {
        setLoggingOut(true);
        await logout();
        router.replace("/login");
    };

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Profile & Account" : "Hồ sơ & Tài khoản"}</h1>
                        <div className={styles.scopeBadge}>
                            <ShieldCheck size={14} color="#D4AF37" />
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                        </div>
                    </div>

                    <div className={styles.headerActions}>
                        <button type="button" onClick={() => handleChangeLanguage(lang === "en" ? "vi" : "en")} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>
                        <button type="button" onClick={() => void loadProfile()} disabled={loading} className={styles.secondaryGoldBtn}>
                            <RefreshCw size={14} color="#D4AF37" />
                            <span>{loading ? (lang === "en" ? "Loading..." : "Đang tải...") : (lang === "en" ? "Refresh" : "Làm mới")}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => void handleLogout()}
                            disabled={loggingOut}
                            className={styles.secondaryGoldBtn}
                            style={{ color: "#F87171", borderColor: "rgba(248,113,113,0.4)" }}
                        >
                            <LogOut size={14} />
                            <span>{loggingOut ? (lang === "en" ? "Signing out..." : "Đang đăng xuất...") : (lang === "en" ? "Sign Out" : "Đăng xuất")}</span>
                        </button>
                    </div>
                </div>

                {/* 4 KPI */}
                <div className={styles.kpiGrid4}>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Account" : "Tài khoản"}</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: "0.2rem" }}>{user?.fullName || "—"}</div>
                        <div style={{ fontSize: "0.74rem", color: "#34D399" }}>{user?.email || "—"}</div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "User ID" : "Mã người dùng"}</div>
                        <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#F5E6AD", marginTop: "0.2rem" }}>
                            {user ? `#${user.id}` : "—"}
                        </div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Assigned Roles" : "Vai trò"}</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#38BDF8", marginTop: "0.2rem" }}>
                            {user?.roles?.join(", ") || "—"}
                        </div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Brand Scope" : "Phạm vi thương hiệu"}</div>
                        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#34D399", marginTop: "0.2rem" }}>
                            {user ? (user.brandId === null ? (lang === "en" ? "Global" : "Toàn nền tảng") : `Brand #${user.brandId}`) : "—"}
                        </div>
                    </div>
                </div>
            </div>

            {errorMsg && (
                <div role="alert" style={{ padding: "0.85rem 1rem", marginBottom: "1rem", borderRadius: "10px", background: "rgba(248, 113, 113, 0.14)", border: "1px solid rgba(248, 113, 113, 0.4)", color: "#F87171", fontSize: "0.84rem" }}>
                    {errorMsg}
                </div>
            )}

            {loading ? (
                <div className={styles.sectionCard} style={{ textAlign: "center", padding: "3rem", color: "#CBD5E1" }}>
                    {lang === "en" ? "Loading authenticated session..." : "Đang tải thông tin phiên đăng nhập..."}
                </div>
            ) : (
                <div className={styles.mainGrid}>
                    {/* 1. THÔNG TIN CÁ NHÂN */}
                    <section className={styles.sectionCard}>
                        <div>
                            <div className={styles.cardHeader}>
                                <h2 className={styles.cardTitle}><User size={16} color="#D4AF37" />{lang === "en" ? "Account Details" : "Thông tin tài khoản"}</h2>
                            </div>

                            <div className={styles.avatarRow}>
                                <div className={styles.avatarWrapper}>
                                    <img src={DEFAULT_AVATAR_SVG} alt="Avatar" className={styles.avatarImg} />
                                </div>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>{user?.fullName || "—"}</div>
                                    <div style={{ fontSize: "0.8rem", color: "#94A3B8", display: "flex", alignItems: "center", gap: "0.35rem", marginTop: "2px" }}>
                                        <Mail size={12} color="#D4AF37" />
                                        <span>{user?.email || "—"}</span>
                                    </div>
                                    <div style={{ fontSize: "0.78rem", color: "#CBD5E1", display: "flex", alignItems: "center", gap: "0.35rem", marginTop: "4px" }}>
                                        <Building2 size={12} color="#D4AF37" />
                                        <span>{user?.brandId === null ? (lang === "en" ? "Global Platform Scope" : "Phạm vi toàn nền tảng") : `Brand ID #${user?.brandId}`}</span>
                                    </div>
                                </div>
                            </div>

                            <div className={styles.formGrid2}>
                                <div className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel}>
                                        <span>{lang === "en" ? "Full Name" : "Họ và tên"}</span>
                                        <span className={styles.readOnlyTag}>{lang === "en" ? "Verified" : "Từ máy chủ"}</span>
                                    </label>
                                    <input type="text" value={user?.fullName || ""} readOnly disabled className={`${styles.textInput} ${styles.readOnlyInput}`} />
                                </div>
                                <div className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel}>
                                        <span>Email</span>
                                        <span className={styles.readOnlyTag}>{lang === "en" ? "Verified" : "Từ máy chủ"}</span>
                                    </label>
                                    <input type="email" value={user?.email || ""} readOnly disabled className={`${styles.textInput} ${styles.readOnlyInput}`} />
                                </div>
                            </div>

                            <div className={styles.formGrid2}>
                                <div className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel}>
                                        <span>{lang === "en" ? "Role" : "Vai trò"}</span>
                                        <span className={styles.readOnlyTag}>{lang === "en" ? "RBAC" : "Phân quyền"}</span>
                                    </label>
                                    <input type="text" value={lang === "en" ? roleConfig.labelEn : roleConfig.labelVi} readOnly disabled className={`${styles.textInput} ${styles.readOnlyInput}`} />
                                </div>
                                <div className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel}>
                                        <span>{lang === "en" ? "Account ID" : "ID tài khoản"}</span>
                                        <span className={styles.readOnlyTag}>JWT</span>
                                    </label>
                                    <input type="text" value={user ? `#${user.id}` : "—"} readOnly disabled className={`${styles.textInput} ${styles.readOnlyInput}`} />
                                </div>
                            </div>

                            <div style={{ padding: "0.75rem 0.9rem", borderRadius: "10px", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.08)", fontSize: "0.8rem", color: "#94A3B8", display: "flex", alignItems: "flex-start", gap: "0.55rem" }}>
                                <KeyRound size={15} color="#D4AF37" style={{ flexShrink: 0, marginTop: "2px" }} />
                                <span>
                                    {lang === "en"
                                        ? "Account details and password resets are managed by your Platform Super Admin or Brand Admin in the Users portal."
                                        : "Thông tin tài khoản và đặt lại mật khẩu được quản lý bởi Quản trị viên nền tảng hoặc Quản trị viên thương hiệu trong mục Người dùng."}
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* 2. TÙY CHỌN HIỂN THỊ & PHIÊN ĐĂNG NHẬP */}
                    <section className={styles.sectionCard}>
                        <div>
                            <div className={styles.cardHeader}>
                                <h2 className={styles.cardTitle}><Globe size={16} color="#D4AF37" />{lang === "en" ? "Display Preferences" : "Tùy chọn hiển thị"}</h2>
                            </div>
                            <div className={styles.formGrid2}>
                                <div className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel}>{lang === "en" ? "Language" : "Ngôn ngữ"}</label>
                                    <LuxurySelect
                                        width="100%"
                                        value={lang}
                                        onChange={(v) => handleChangeLanguage(v as "en" | "vi")}
                                        options={[
                                            { value: "vi", label: "Tiếng Việt (VI)" },
                                            { value: "en", label: "English (EN)" },
                                        ]}
                                    />
                                </div>
                                <div className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel}>{lang === "en" ? "Date Format" : "Định dạng ngày"}</label>
                                    <LuxurySelect
                                        width="100%"
                                        value={prefDateFormat}
                                        onChange={(v) => setPrefDateFormat(v as "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY")}
                                        options={[
                                            { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
                                            { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
                                            { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
                                        ]}
                                    />
                                </div>
                            </div>
                            <div className={styles.fieldGroup}>
                                <label className={styles.fieldLabel}>{lang === "en" ? "Time Zone" : "Múi giờ"}</label>
                                <LuxurySelect
                                    width="100%"
                                    value={prefTimeZone}
                                    onChange={setPrefTimeZone}
                                    options={[
                                        { value: "Asia/Ho_Chi_Minh (GMT+07:00)", label: "Asia/Ho_Chi_Minh (GMT+07:00)" },
                                        { value: "Asia/Singapore (GMT+08:00)", label: "Asia/Singapore (GMT+08:00)" },
                                        { value: "UTC (GMT+00:00)", label: "UTC (GMT+00:00)" },
                                    ]}
                                />
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                                <button
                                    type="button"
                                    onClick={() => void handleLogout()}
                                    disabled={loggingOut}
                                    className={styles.secondaryGoldBtn}
                                    style={{ color: "#F87171" }}
                                >
                                    <LogOut size={14} />
                                    <span>{lang === "en" ? "Sign Out Session" : "Đăng xuất phiên hiện tại"}</span>
                                </button>
                                <button type="button" onClick={handleSavePreferences} className={styles.primaryGoldBtn}>
                                    <CheckCircle2 size={14} />
                                    <span>{lang === "en" ? "Save Preferences" : "Lưu tùy chọn"}</span>
                                </button>
                            </div>
                        </div>
                    </section>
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
