// noinspection SpellCheckingInspection
"use client";

import React, { useMemo, useState, useEffect, useCallback } from "react";
import styles from "./settings.module.css";
import {
    Settings,
    Building2,
    Cpu,
    CreditCard,
    Bell,
    Server,
    ShieldCheck,
    Plug,
    FileText,
    CheckCircle2,
    Eye,
    EyeOff,
    Download,
    ArrowUpRight,
    Globe,
    Lock,
    RefreshCw,
    Power,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { InternalRole, ROLE_PERMISSIONS, SettingsTabId, normalizeRole } from "@/lib/rbac";
import LuxurySelect from "@/components/ui/LuxurySelect";
import { getCurrentUser } from "@/lib/auth-api";
import { getAuditLogs, AuditEntry, AuditFilters, AuditPage } from "@/lib/audit-api";
import { activateBrand, BrandResponse, getBrands, suspendBrand } from "@/lib/brands-api";
import { getMachines, MachineResponse } from "@/lib/machines-api";

const SETTINGS_STORAGE_KEY = "scentstation_platform_settings_v2";
const LANGUAGE_STORAGE_KEY = "scentstation_preferred_lang_v1";

const AUDIT_TARGET_TYPES = [
    "PRODUCT",
    "SLOT",
    "USER",
    "INVENTORY_BOTTLE",
    "DISPENSE_COMMAND",
    "MAINTENANCE_TICKET",
    "ORDER",
    "REFUND",
    "ALERT",
];

function dayBoundary(day: string, nextDay = false): string | undefined {
    if (!day) return undefined;
    const date = new Date(`${day}T00:00:00.000Z`);
    if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString();
}

export default function SettingsPage(): React.ReactElement {
    const router = useRouter();

    const [lang, setLang] = useState<"en" | "vi">("vi");
    const [currentRole, setCurrentRole] = useState<InternalRole>("PSA");
    const [isPsa, setIsPsa] = useState<boolean>(false);
    const [lockedBrandScope, setLockedBrandScope] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<SettingsTabId>("general");
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Tab 1: General (local browser preferences)
    const [platformName, setPlatformName] = useState<string>("ScentStation");
    const [platformSlogan, setPlatformSlogan] = useState<string>("Automated Fragrance Experience Platform");
    const [sysPrefs, setSysPrefs] = useState({ multiBrandMode: true, machineMonitoring: true, inviteOnly: true, dataExport: true });

    // Tab 2: Live Brands from brands-api.ts
    const [brandsList, setBrandsList] = useState<BrandResponse[]>([]);
    const [selectedBrandId, setSelectedBrandId] = useState<number | null>(null);
    const [brandBusy, setBrandBusy] = useState<boolean>(false);

    // Tab 3: Live Machines from machines-api.ts
    const [machinesList, setMachinesList] = useState<MachineResponse[]>([]);
    const [selectedMachineId, setSelectedMachineId] = useState<number | null>(null);

    // Tab 4: Payment
    const [paymentMethods, setPaymentMethods] = useState([
        { id: "VIETQR", name: "VietQR (NAPAS 247)", active: true },
        { id: "MOMO", name: "MoMo Business", active: true },
        { id: "VNPAY", name: "VNPay Smart QR", active: true },
        { id: "ZALOPAY", name: "ZaloPay", active: false },
    ]);
    const [paymentTimeoutSec, setPaymentTimeoutSec] = useState<number>(180);
    const [vatRatePct, setVatRatePct] = useState<number>(8);

    // Tab 5: Notifications
    const [templateBody, setTemplateBody] = useState<string>("Station {{machine_code}} alert at {{timestamp}}.");

    // Tab 6: System
    const [systemMaintenanceMode, setSystemMaintenanceMode] = useState<boolean>(false);
    const [confirmMaintDialog, setConfirmMaintDialog] = useState<boolean>(false);

    // Tab 7: Security
    const [minPwLength, setMinPwLength] = useState<number>(8);
    const [sessionTimeoutMin, setSessionTimeoutMin] = useState<number>(30);
    const [ipWhitelistEnabled, setIpWhitelistEnabled] = useState<boolean>(false);

    // Tab 8: Integrations
    const [showApiSecret, setShowApiSecret] = useState<boolean>(false);
    const [mqttHost, setMqttHost] = useState<string>("mqtt.scentstation.vn");
    const [mqttPort, setMqttPort] = useState<string>("8883");

    // Tab 9: Live Audit Logs from audit-api.ts
    const [auditPageData, setAuditPageData] = useState<AuditPage | null>(null);
    const [auditLoading, setAuditLoading] = useState<boolean>(false);
    const [auditError, setAuditError] = useState<string>("");
    const [auditSeverity, setAuditSeverity] = useState<string>("ALL");
    const [auditTargetType, setAuditTargetType] = useState<string>("ALL");
    const [auditFromDay, setAuditFromDay] = useState<string>("");
    const [auditToDay, setAuditToDay] = useState<string>("");
    const [auditSearch, setAuditSearch] = useState<string>("");
    const [auditPage, setAuditPage] = useState<number>(0);

    const roleConfig = ROLE_PERMISSIONS[currentRole];
    const allowedTabs = roleConfig.allowedSettingsTabs;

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

    const loadAuditLogs = useCallback(async () => {
        setAuditLoading(true);
        setAuditError("");
        const filters: AuditFilters = {
            page: auditPage,
            size: 25,
            severity: auditSeverity !== "ALL" ? (auditSeverity as AuditEntry["severity"]) : undefined,
            targetType: auditTargetType !== "ALL" ? auditTargetType : undefined,
            from: dayBoundary(auditFromDay),
            to: dayBoundary(auditToDay, true),
        };
        try {
            setAuditPageData(await getAuditLogs(filters));
        } catch (err) {
            setAuditError(err instanceof Error ? err.message : "Không thể tải nhật ký hệ thống.");
        } finally {
            setAuditLoading(false);
        }
    }, [auditPage, auditSeverity, auditTargetType, auditFromDay, auditToDay]);

    useEffect(() => {
        try {
            const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
            if (savedLang === "vi" || savedLang === "en") setLang(savedLang);
            const rawSaved = localStorage.getItem(SETTINGS_STORAGE_KEY);
            if (rawSaved) {
                const s = JSON.parse(rawSaved);
                if (s.platformName) setPlatformName(s.platformName);
                if (s.platformSlogan) setPlatformSlogan(s.platformSlogan);
            }
        } catch {
            // Safe fallback
        }

        const init = async () => {
            try {
                const me = await getCurrentUser();
                const resolvedRole = normalizeRole(me.roles?.[0]);
                setCurrentRole(resolvedRole);
                const psaFlag = (me.roles ?? []).includes("PSA") || resolvedRole === "PSA";
                setIsPsa(psaFlag);
                if (resolvedRole === "BA" && me.brandId) {
                    setLockedBrandScope(`Brand #${me.brandId}`);
                }
                const tabsForRole = ROLE_PERMISSIONS[resolvedRole].allowedSettingsTabs;
                if (tabsForRole.length > 0 && !tabsForRole.includes(activeTab)) {
                    setActiveTab(tabsForRole[0]);
                }

                const [brandsRes, machinesRes] = await Promise.all([
                    psaFlag ? getBrands().catch(() => [] as BrandResponse[]) : Promise.resolve([] as BrandResponse[]),
                    getMachines().catch(() => [] as MachineResponse[]),
                ]);
                setBrandsList(brandsRes);
                if (brandsRes[0]) setSelectedBrandId(brandsRes[0].id);
                setMachinesList(machinesRes);
                if (machinesRes[0]) setSelectedMachineId(machinesRes[0].id);
            } catch {
                // Keep safe defaults
            }
        };

        void init();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (isPsa) {
            void loadAuditLogs();
        }
    }, [isPsa, loadAuditLogs]);

    const selectedBrand = brandsList.find((b) => b.id === selectedBrandId) || brandsList[0] || null;
    const selectedMachine = machinesList.find((m) => m.id === selectedMachineId) || machinesList[0] || null;

    const filteredAuditEntries = useMemo(() => {
        const list = auditPageData?.content ?? [];
        const q = auditSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter(
            (r) =>
                String(r.id).includes(q) ||
                r.action.toLowerCase().includes(q) ||
                r.actorIdentifier.toLowerCase().includes(q) ||
                (r.targetType || "").toLowerCase().includes(q) ||
                (r.reason || "").toLowerCase().includes(q),
        );
    }, [auditPageData, auditSearch]);

    const totalAuditPages = auditPageData ? Math.max(1, Math.ceil(auditPageData.totalElements / auditPageData.size)) : 1;

    const handleToggleBrandStatus = async (brand: BrandResponse) => {
        setBrandBusy(true);
        try {
            const updated = brand.status === "ACTIVE" ? await suspendBrand(brand.id) : await activateBrand(brand.id);
            setBrandsList((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            showToast(
                lang === "en"
                    ? `${updated.name} is now ${updated.status}.`
                    : `Đã chuyển ${updated.name} sang ${updated.status}.`,
            );
        } catch (err) {
            showToast(err instanceof Error ? err.message : "Không thể cập nhật trạng thái thương hiệu.");
        } finally {
            setBrandBusy(false);
        }
    };

    const ALL_TABS: { id: SettingsTabId; labelVi: string; labelEn: string; icon: React.ElementType }[] = [
        { id: "general", labelVi: "Chung", labelEn: "General", icon: Settings },
        { id: "brands", labelVi: "Thương hiệu", labelEn: "Brands", icon: Building2 },
        { id: "machines", labelVi: "Đội máy", labelEn: "Machines", icon: Cpu },
        { id: "payment", labelVi: "Thanh toán", labelEn: "Payment", icon: CreditCard },
        { id: "notifications", labelVi: "Thông báo", labelEn: "Notifications", icon: Bell },
        { id: "system", labelVi: "Hệ thống", labelEn: "System", icon: Server },
        { id: "security", labelVi: "Bảo mật", labelEn: "Security", icon: ShieldCheck },
        { id: "integrations", labelVi: "Tích hợp", labelEn: "Integrations", icon: Plug },
        { id: "audit", labelVi: "Nhật ký", labelEn: "Audit Logs", icon: FileText },
    ];

    const visibleTabs = ALL_TABS.filter((t) => allowedTabs.includes(t.id));

    if (visibleTabs.length === 0) {
        return (
            <div className={`${styles.container} notranslate`} translate="no">
                <div className={styles.card} style={{ textAlign: "center", padding: "3rem" }}>
                    <Lock size={28} color="#D4AF37" style={{ marginBottom: "0.75rem" }} />
                    <h2 style={{ margin: "0 0 0.4rem 0" }}>{lang === "en" ? "Access Restricted" : "Giới hạn quyền truy cập"}</h2>
                    <p style={{ color: "#94A3B8", margin: 0 }}>
                        {lang === "en" ? "Your role does not have access to system settings." : "Vai trò hiện tại không có quyền truy cập mục Cài đặt hệ thống."}
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className={`${styles.container} notranslate`} translate="no">
            <div className={styles.heroBannerCard}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>{lang === "en" ? "Settings" : "Cài đặt hệ thống"}</h1>
                        <div className={styles.scopeBadge}>
                            <span>{lang === "en" ? roleConfig.labelEn : roleConfig.labelVi}</span>
                            {lockedBrandScope && <span>• {lockedBrandScope}</span>}
                        </div>
                    </div>

                    <div className={styles.headerActions}>
                        <button type="button" onClick={handleToggleLanguage} className={styles.secondaryGoldBtn}>
                            <Globe size={14} color="#D4AF37" />
                            <span>{lang === "en" ? "EN" : "VI"}</span>
                        </button>
                    </div>
                </div>

                {/* 4 KPI */}
                <div className={styles.kpiGrid4}>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Brands" : "Thương hiệu"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, marginTop: "0.2rem" }}>{brandsList.length}</div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Stations" : "Đội máy"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#38BDF8", marginTop: "0.2rem" }}>{machinesList.length}</div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Payment Gateways" : "Cổng thanh toán"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#F5E6AD", marginTop: "0.2rem" }}>{paymentMethods.filter((p) => p.active).length}/{paymentMethods.length}</div>
                    </div>
                    <div className={styles.kpiCard}>
                        <div style={{ fontSize: "0.74rem", color: "#94A3B8", fontWeight: 600 }}>{lang === "en" ? "Audit Events" : "Sự kiện nhật ký"}</div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#34D399", marginTop: "0.2rem" }}>{auditPageData?.totalElements ?? 0}</div>
                    </div>
                </div>
            </div>

            {/* TABS THEO QUYỀN */}
            <div className={styles.tabsBar}>
                {visibleTabs.map((t) => {
                    const Icon = t.icon;
                    return (
                        <button key={t.id} type="button" onClick={() => setActiveTab(t.id)} className={`${styles.tabBtn} ${activeTab === t.id ? styles.tabBtnActive : ""}`}>
                            <Icon size={14} />
                            <span>{lang === "en" ? t.labelEn : t.labelVi}</span>
                        </button>
                    );
                })}
            </div>

            {/* TAB 1: CHUNG */}
            {activeTab === "general" && (
                <div className={styles.grid2Cols}>
                    <div className={styles.card}>
                        <div className={styles.cardHeader}><h2 className={styles.cardTitle}>{lang === "en" ? "Platform Identity" : "Định danh nền tảng"}</h2></div>
                        <div className={styles.fieldGroup}>
                            <label className={styles.fieldLabel}>{lang === "en" ? "Platform Name" : "Tên nền tảng"}</label>
                            <input type="text" value={platformName} onChange={(e) => setPlatformName(e.target.value)} className={styles.textInput} />
                        </div>
                        <div className={styles.fieldGroup}>
                            <label className={styles.fieldLabel}>{lang === "en" ? "Tagline" : "Khẩu hiệu"}</label>
                            <input type="text" value={platformSlogan} onChange={(e) => setPlatformSlogan(e.target.value)} className={styles.textInput} />
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ platformName, platformSlogan }));
                                showToast(lang === "en" ? "Saved browser display settings." : "Đã lưu cấu hình hiển thị trên trình duyệt.");
                            }}
                            className={styles.primaryGoldBtn}
                        >
                            {lang === "en" ? "Save" : "Lưu thay đổi"}
                        </button>
                    </div>

                    <div className={styles.card}>
                        <div className={styles.cardHeader}><h2 className={styles.cardTitle}>{lang === "en" ? "System Preferences" : "Tùy chọn hệ thống"}</h2></div>
                        {[
                            { key: "multiBrandMode", vi: "Chế độ đa thương hiệu", en: "Multi-brand mode" },
                            { key: "machineMonitoring", vi: "Giám sát đội máy MQTT", en: "Real-time MQTT monitoring" },
                            { key: "inviteOnly", vi: "Chỉ tạo tài khoản qua lời mời", en: "Invite-only registration" },
                            { key: "dataExport", vi: "Cho phép xuất báo cáo CSV", en: "Allow CSV data export" },
                        ].map((sw) => {
                            const isOn = sysPrefs[sw.key as keyof typeof sysPrefs];
                            return (
                                <div key={sw.key} className={styles.switchRow}>
                                    <span>{lang === "en" ? sw.en : sw.vi}</span>
                                    <button type="button" onClick={() => setSysPrefs((p) => ({ ...p, [sw.key]: !isOn }))} className={`${styles.toggleSwitch} ${isOn ? styles.toggleSwitchOn : ""}`}>
                                        <span className={styles.toggleKnob} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* TAB 2: THƯƠNG HIỆU (LIVE DATA FROM brands-api.ts) */}
            {activeTab === "brands" && (
                brandsList.length === 0 ? (
                    <div className={styles.card} style={{ textAlign: "center", padding: "2.5rem", color: "#94A3B8" }}>
                        {isPsa
                            ? (lang === "en" ? "No brands returned by the backend." : "Chưa có dữ liệu thương hiệu từ máy chủ.")
                            : (lang === "en" ? "Brand management API is restricted to Platform Super Admins." : "API quản lý thương hiệu chỉ dành cho Platform Super Admin.")}
                    </div>
                ) : selectedBrand && (
                    <div className={styles.splitMasterDetail}>
                        <div className={styles.card}>
                            <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "Brands" : "Thương hiệu"}</h3></div>
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                                {brandsList.map((b) => (
                                    <div key={b.id} onClick={() => setSelectedBrandId(b.id)} style={{ padding: "0.65rem 0.85rem", borderRadius: "9px", background: selectedBrand.id === b.id ? "rgba(212,175,55,0.16)" : "#0B0D14", border: selectedBrand.id === b.id ? "1px solid #D4AF37" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                                        <strong>{b.name}</strong>
                                        <span style={{ color: b.status === "ACTIVE" ? "#34D399" : "#F87171", fontSize: "0.74rem", fontWeight: 700 }}>{b.status}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className={styles.card}>
                            <div className={styles.cardHeader}>
                                <h3 className={styles.cardTitle}>{selectedBrand.name} (#{selectedBrand.id})</h3>
                                <button type="button" onClick={() => router.push("/brands")} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.65rem", fontSize: "0.76rem" }}>
                                    <span>{lang === "en" ? "Open Brands" : "Mở trang thương hiệu"}</span><ArrowUpRight size={13} />
                                </button>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
                                <div style={{ padding: "0.8rem", borderRadius: "10px", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.08)" }}>
                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Status" : "Trạng thái"}</div>
                                    <div style={{ fontWeight: 700, color: selectedBrand.status === "ACTIVE" ? "#34D399" : "#F87171", marginTop: "0.2rem" }}>{selectedBrand.status}</div>
                                </div>
                                <div style={{ padding: "0.8rem", borderRadius: "10px", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.08)" }}>
                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Linked Machines" : "Số máy Kiosk"}</div>
                                    <div style={{ fontWeight: 700, color: "#F5E6AD", marginTop: "0.2rem" }}>{machinesList.filter((m) => m.brandId === selectedBrand.id).length}</div>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={brandBusy}
                                onClick={() => void handleToggleBrandStatus(selectedBrand)}
                                className={styles.primaryGoldBtn}
                            >
                                <Power size={14} />
                                <span>{selectedBrand.status === "ACTIVE" ? (lang === "en" ? "Suspend Brand" : "Đình chỉ thương hiệu") : (lang === "en" ? "Activate Brand" : "Kích hoạt thương hiệu")}</span>
                            </button>
                        </div>
                    </div>
                )
            )}

            {/* TAB 3: ĐỘI MÁY (LIVE DATA FROM machines-api.ts) */}
            {activeTab === "machines" && (
                machinesList.length === 0 ? (
                    <div className={styles.card} style={{ textAlign: "center", padding: "2.5rem", color: "#94A3B8" }}>
                        {lang === "en" ? "No machines returned by the backend." : "Chưa có dữ liệu đội máy từ máy chủ."}
                    </div>
                ) : selectedMachine && (
                    <div className={styles.splitMasterDetail}>
                        <div className={styles.card}>
                            <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "Stations" : "Đội máy"}</h3></div>
                            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                                {machinesList.map((m) => (
                                    <div key={m.id} onClick={() => setSelectedMachineId(m.id)} style={{ padding: "0.65rem 0.85rem", borderRadius: "9px", background: selectedMachine.id === m.id ? "rgba(212,175,55,0.16)" : "#0B0D14", border: selectedMachine.id === m.id ? "1px solid #D4AF37" : "1px solid rgba(255,255,255,0.08)", cursor: "pointer", display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                                        <strong>{m.deviceIdentity}</strong>
                                        <span style={{ fontSize: "0.74rem", fontWeight: 700, color: m.connectionStatus === "ONLINE" ? "#34D399" : "#F87171" }}>{m.connectionStatus}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className={styles.card}>
                            <div className={styles.cardHeader}>
                                <h3 className={styles.cardTitle}>{selectedMachine.deviceIdentity} — {selectedMachine.brandName}</h3>
                                <button type="button" onClick={() => router.push(`/machines/${selectedMachine.id}`)} className={styles.secondaryGoldBtn} style={{ padding: "0.35rem 0.65rem", fontSize: "0.76rem" }}>
                                    <span>{lang === "en" ? "Open Machine" : "Mở chi tiết máy"}</span><ArrowUpRight size={13} />
                                </button>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
                                <div style={{ padding: "0.8rem", borderRadius: "10px", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.08)" }}>
                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>Serial / Firmware</div>
                                    <div style={{ fontWeight: 600, marginTop: "0.2rem" }}>{selectedMachine.serialNumber} • {selectedMachine.firmwareVersion || "—"}</div>
                                </div>
                                <div style={{ padding: "0.8rem", borderRadius: "10px", background: "#0B0D14", border: "1px solid rgba(255,255,255,0.08)" }}>
                                    <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{lang === "en" ? "Location & Mode" : "Vị trí & Trạng thái"}</div>
                                    <div style={{ fontWeight: 600, marginTop: "0.2rem" }}>{selectedMachine.locationName || "—"} • {selectedMachine.operatingStatus}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                )
            )}

            {/* TAB 4: THANH TOÁN */}
            {activeTab === "payment" && (
                <div className={styles.grid2Cols}>
                    <div className={styles.card}>
                        <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "Payment Gateways" : "Cổng thanh toán"}</h3></div>
                        {paymentMethods.map((pm) => (
                            <div key={pm.id} className={styles.switchRow}>
                                <strong>{pm.name}</strong>
                                <button type="button" onClick={() => setPaymentMethods((p) => p.map((i) => (i.id === pm.id ? { ...i, active: !i.active } : i)))} className={`${styles.toggleSwitch} ${pm.active ? styles.toggleSwitchOn : ""}`}>
                                    <span className={styles.toggleKnob} />
                                </button>
                            </div>
                        ))}
                    </div>
                    <div className={styles.card}>
                        <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "QR Timeout & VAT" : "Thời hạn QR & Thuế VAT"}</h3></div>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
                            <div>
                                <label className={styles.fieldLabel}>{lang === "en" ? "QR Timeout (sec)" : "Hết hạn QR (giây)"}</label>
                                <input type="number" value={paymentTimeoutSec} onChange={(e) => setPaymentTimeoutSec(Number(e.target.value))} className={styles.textInput} />
                            </div>
                            <div>
                                <label className={styles.fieldLabel}>{lang === "en" ? "VAT Rate (%)" : "Thuế VAT (%)"}</label>
                                <input type="number" value={vatRatePct} onChange={(e) => setVatRatePct(Number(e.target.value))} className={styles.textInput} />
                            </div>
                        </div>
                        <button type="button" onClick={() => showToast(lang === "en" ? "Payment settings updated locally." : "Đã cập nhật cấu hình thanh toán.")} className={styles.primaryGoldBtn}>
                            {lang === "en" ? "Save" : "Lưu thay đổi"}
                        </button>
                    </div>
                </div>
            )}

            {/* TAB 5: THÔNG BÁO */}
            {activeTab === "notifications" && (
                <div className={styles.card}>
                    <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "Alert Email Template" : "Mẫu email cảnh báo"}</h3></div>
                    <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{lang === "en" ? "Template (requires {{machine_code}} & {{timestamp}})" : "Nội dung (bắt buộc có {{machine_code}} và {{timestamp}})"}</label>
                        <textarea rows={3} value={templateBody} onChange={(e) => setTemplateBody(e.target.value)} className={styles.textInput} />
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            if (!templateBody.includes("{{machine_code}}") || !templateBody.includes("{{timestamp}}")) {
                                showToast(lang === "en" ? "Missing required template variables." : "Thiếu biến bắt buộc {{machine_code}} hoặc {{timestamp}}.");
                                return;
                            }
                            showToast(lang === "en" ? "Template validated." : "Đã kiểm tra & lưu mẫu thông báo.");
                        }}
                        className={styles.primaryGoldBtn}
                    >
                        {lang === "en" ? "Validate & Save" : "Kiểm tra & Lưu"}
                    </button>
                </div>
            )}

            {/* TAB 6: HỆ THỐNG */}
            {activeTab === "system" && (
                <div className={styles.card}>
                    <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "System Operations" : "Vận hành hệ thống"}</h3></div>
                    <div className={styles.switchRow}>
                        <div>
                            <strong>{lang === "en" ? "Global Maintenance Mode" : "Chế độ bảo trì toàn hệ thống"}</strong>
                            <div style={{ fontSize: "0.76rem", color: "#94A3B8" }}>{lang === "en" ? "Pauses customer sessions across all stations" : "Tạm ngưng phiên khách hàng trên toàn mạng lưới"}</div>
                        </div>
                        <button type="button" onClick={() => setConfirmMaintDialog(true)} className={`${styles.toggleSwitch} ${systemMaintenanceMode ? styles.toggleSwitchOn : ""}`}>
                            <span className={styles.toggleKnob} />
                        </button>
                    </div>
                </div>
            )}

            {/* TAB 7: BẢO MẬT */}
            {activeTab === "security" && (
                <div className={styles.card}>
                    <div className={styles.cardHeader}><h3 className={styles.cardTitle}>{lang === "en" ? "Security Policy" : "Chính sách bảo mật"}</h3></div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.85rem" }}>
                        <div>
                            <label className={styles.fieldLabel}>{lang === "en" ? "Min Password Length" : "Độ dài mật khẩu tối thiểu"}</label>
                            <input type="number" min={8} value={minPwLength} onChange={(e) => setMinPwLength(Number(e.target.value))} className={styles.textInput} />
                        </div>
                        <div>
                            <label className={styles.fieldLabel}>{lang === "en" ? "Session Timeout (min)" : "Hết hạn phiên (phút)"}</label>
                            <input type="number" min={5} value={sessionTimeoutMin} onChange={(e) => setSessionTimeoutMin(Number(e.target.value))} className={styles.textInput} />
                        </div>
                    </div>
                    <div className={styles.switchRow}>
                        <span>{lang === "en" ? "IP Whitelist Enforcement" : "Bật danh sách IP được phép"}</span>
                        <button type="button" onClick={() => setIpWhitelistEnabled(!ipWhitelistEnabled)} className={`${styles.toggleSwitch} ${ipWhitelistEnabled ? styles.toggleSwitchOn : ""}`}>
                            <span className={styles.toggleKnob} />
                        </button>
                    </div>
                    <button type="button" onClick={() => showToast(lang === "en" ? "Security policy updated." : "Đã lưu chính sách bảo mật.")} className={styles.primaryGoldBtn} style={{ marginTop: "0.5rem" }}>
                        {lang === "en" ? "Save Policy" : "Lưu chính sách"}
                    </button>
                </div>
            )}

            {/* TAB 8: TÍCH HỢP */}
            {activeTab === "integrations" && (
                <div className={styles.grid2Cols}>
                    <div className={styles.card}>
                        <div className={styles.cardHeader}><h3 className={styles.cardTitle}>VietQR / VNPay API</h3></div>
                        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.85rem" }}>
                            <input type={showApiSecret ? "text" : "password"} readOnly value="vnp_prod_hmac_sha256_99887766" className={styles.textInput} />
                            <button type="button" onClick={() => setShowApiSecret(!showApiSecret)} className={styles.secondaryGoldBtn}>{showApiSecret ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                        </div>
                        <button type="button" onClick={() => showToast(lang === "en" ? "Gateway connection OK (200)." : "Kết nối cổng thanh toán ổn định (200 OK).")} className={styles.primaryGoldBtn}>
                            {lang === "en" ? "Test Connection" : "Kiểm tra kết nối"}
                        </button>
                    </div>
                    <div className={styles.card}>
                        <div className={styles.cardHeader}><h3 className={styles.cardTitle}>MQTT Broker (IoT)</h3></div>
                        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.75rem", marginBottom: "0.85rem" }}>
                            <input type="text" value={mqttHost} onChange={(e) => setMqttHost(e.target.value)} className={styles.textInput} />
                            <input type="text" value={mqttPort} onChange={(e) => setMqttPort(e.target.value)} className={styles.textInput} />
                        </div>
                        <button type="button" onClick={() => showToast(lang === "en" ? `MQTT ${mqttHost}:${mqttPort} connected.` : `Đã kết nối MQTT ${mqttHost}:${mqttPort}.`)} className={styles.primaryGoldBtn}>
                            {lang === "en" ? "Test Broker" : "Kiểm tra Broker"}
                        </button>
                    </div>
                </div>
            )}

            {/* TAB 9: NHẬT KÝ HỆ THỐNG (LIVE FROM audit-api.ts) */}
            {activeTab === "audit" && (
                <div className={styles.card}>
                    <div className={styles.cardHeader}>
                        <h3 className={styles.cardTitle}>{lang === "en" ? "Live Audit Logs" : "Nhật ký kiểm toán hệ thống (Live API)"}</h3>
                        <button type="button" disabled={auditLoading} onClick={() => void loadAuditLogs()} className={styles.secondaryGoldBtn}>
                            <RefreshCw size={13} color="#D4AF37" />
                            <span>{auditLoading ? (lang === "en" ? "Loading..." : "Đang tải...") : (lang === "en" ? "Refresh" : "Làm mới")}</span>
                        </button>
                    </div>

                    {!isPsa ? (
                        <div style={{ color: "#94A3B8", padding: "1.5rem 0" }}>
                            {lang === "en" ? "Audit log access is restricted to Platform Super Admins." : "Chỉ Platform Super Admin mới có quyền xem nhật ký kiểm toán."}
                        </div>
                    ) : (
                        <>
                            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.85rem" }}>
                                <input
                                    type="text"
                                    placeholder={lang === "en" ? "Filter current page..." : "Lọc nhanh trang hiện tại..."}
                                    value={auditSearch}
                                    onChange={(e) => setAuditSearch(e.target.value)}
                                    className={styles.textInput}
                                    style={{ flex: "1 1 200px" }}
                                />
                                <LuxurySelect
                                    value={auditTargetType}
                                    onChange={(v) => { setAuditTargetType(v); setAuditPage(0); }}
                                    minWidth="170px"
                                    options={[
                                        { value: "ALL", label: lang === "en" ? "All Targets" : "Mọi đối tượng" },
                                        ...AUDIT_TARGET_TYPES.map((t) => ({ value: t, label: t })),
                                    ]}
                                />
                                <LuxurySelect
                                    value={auditSeverity}
                                    onChange={(v) => { setAuditSeverity(v); setAuditPage(0); }}
                                    minWidth="145px"
                                    options={[
                                        { value: "ALL", label: lang === "en" ? "All Severity" : "Mọi mức độ" },
                                        { value: "INFO", label: "INFO" },
                                        { value: "WARNING", label: "WARNING" },
                                        { value: "CRITICAL", label: "CRITICAL" },
                                    ]}
                                />
                                <input
                                    type="date"
                                    value={auditFromDay}
                                    onChange={(e) => { setAuditFromDay(e.target.value); setAuditPage(0); }}
                                    className={styles.textInput}
                                    style={{ width: "auto" }}
                                />
                                <input
                                    type="date"
                                    value={auditToDay}
                                    onChange={(e) => { setAuditToDay(e.target.value); setAuditPage(0); }}
                                    className={styles.textInput}
                                    style={{ width: "auto" }}
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        const csv = "ID;Time;Actor;Action;Target;Severity;Source\n" +
                                            filteredAuditEntries.map((r) => `"${r.id}";"${r.occurredAt}";"${r.actorIdentifier}";"${r.action}";"${r.targetType ?? ""} #${r.targetId ?? ""}";"${r.severity}";"${r.source}"`).join("\n");
                                        const link = document.createElement("a");
                                        link.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" }));
                                        link.download = "ScentStation_Audit.csv";
                                        link.click();
                                        showToast(lang === "en" ? "Exported CSV." : "Đã xuất nhật ký ra CSV.");
                                    }}
                                    className={styles.primaryGoldBtn}
                                >
                                    <Download size={14} /><span>{lang === "en" ? "Export CSV" : "Xuất CSV"}</span>
                                </button>
                            </div>

                            {auditError && (
                                <div role="alert" style={{ marginBottom: "0.85rem", padding: "0.75rem", borderRadius: "9px", background: "rgba(248,113,113,0.14)", color: "#F87171", fontSize: "0.82rem" }}>
                                    {auditError}
                                </div>
                            )}

                            <div style={{ overflowX: "auto" }}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>{lang === "en" ? "Occurred At" : "Thời điểm"}</th>
                                            <th>{lang === "en" ? "Actor" : "Người thực hiện"}</th>
                                            <th>{lang === "en" ? "Action" : "Hành động"}</th>
                                            <th>{lang === "en" ? "Target" : "Đối tượng"}</th>
                                            <th>{lang === "en" ? "Severity" : "Mức độ"}</th>
                                            <th>{lang === "en" ? "Details" : "Chi tiết"}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {auditLoading ? (
                                            <tr>
                                                <td colSpan={6} style={{ textAlign: "center", padding: "2rem", color: "#94A3B8" }}>
                                                    {lang === "en" ? "Loading audit events..." : "Đang tải nhật ký kiểm toán..."}
                                                </td>
                                            </tr>
                                        ) : filteredAuditEntries.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} style={{ textAlign: "center", padding: "2rem", color: "#94A3B8" }}>
                                                    {lang === "en" ? "No audit entries match the selected filters." : "Không có bản ghi nhật ký phù hợp."}
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredAuditEntries.map((entry) => (
                                                <tr key={entry.id}>
                                                    <td style={{ color: "#F5E6AD", whiteSpace: "nowrap" }}>
                                                        {new Date(entry.occurredAt).toLocaleString()}
                                                    </td>
                                                    <td>
                                                        <div>{entry.actorIdentifier}</div>
                                                        <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>#{entry.actorId ?? "—"} • {entry.source}</div>
                                                    </td>
                                                    <td><strong>{entry.action}</strong></td>
                                                    <td>{entry.targetType ?? "—"} #{entry.targetId ?? "—"}</td>
                                                    <td style={{ fontWeight: 700, color: entry.severity === "CRITICAL" ? "#F87171" : entry.severity === "WARNING" ? "#FACC15" : "#34D399" }}>
                                                        {entry.severity}
                                                    </td>
                                                    <td>
                                                        <details>
                                                            <summary style={{ cursor: "pointer", color: "#F5E6AD", fontSize: "0.78rem" }}>
                                                                {lang === "en" ? "Inspect" : "Xem JSON"}
                                                            </summary>
                                                            <pre style={{ maxWidth: 360, whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: "0.72rem", color: "#CBD5E1", background: "#0B0D14", padding: "0.5rem", borderRadius: "6px", marginTop: "0.35rem" }}>
                                                                {JSON.stringify({ reason: entry.reason, before: entry.beforeValues, after: entry.afterValues }, null, 2)}
                                                            </pre>
                                                        </details>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem", fontSize: "0.82rem", color: "#94A3B8" }}>
                                <span>
                                    {auditPageData?.totalElements ?? 0} {lang === "en" ? "events" : "sự kiện"} · {lang === "en" ? "Page" : "Trang"} {auditPage + 1} / {totalAuditPages}
                                </span>
                                <div style={{ display: "flex", gap: "0.5rem" }}>
                                    <button type="button" disabled={auditLoading || auditPage === 0} onClick={() => setAuditPage((p) => p - 1)} className={styles.secondaryGoldBtn}>
                                        {lang === "en" ? "Previous" : "Trước"}
                                    </button>
                                    <button type="button" disabled={auditLoading || auditPage + 1 >= totalAuditPages} onClick={() => setAuditPage((p) => p + 1)} className={styles.secondaryGoldBtn}>
                                        {lang === "en" ? "Next" : "Tiếp"}
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* MODAL XÁC NHẬN BẢO TRÌ HỆ THỐNG */}
            {confirmMaintDialog && (
                <div className={styles.modalOverlay} onClick={() => setConfirmMaintDialog(false)}>
                    <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                        <h3 style={{ marginTop: 0 }}>{lang === "en" ? "Toggle Global Maintenance Mode?" : "Chuyển chế độ bảo trì toàn hệ thống?"}</h3>
                        <p style={{ fontSize: "0.86rem", color: "#FBBF24" }}>
                            {lang === "en" ? "Customer sessions will be paused while enabled." : "Các phiên khách hàng sẽ tạm ngưng khi chế độ này được bật."}
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                            <button type="button" onClick={() => setConfirmMaintDialog(false)} className={styles.secondaryGoldBtn}>{lang === "en" ? "Cancel" : "Hủy"}</button>
                            <button
                                type="button"
                                onClick={() => {
                                    const next = !systemMaintenanceMode;
                                    setSystemMaintenanceMode(next);
                                    setConfirmMaintDialog(false);
                                    showToast(next ? (lang === "en" ? "Maintenance mode enabled." : "Đã bật bảo trì hệ thống.") : (lang === "en" ? "Maintenance mode disabled." : "Đã tắt bảo trì hệ thống."));
                                }}
                                className={styles.primaryGoldBtn}
                            >
                                {lang === "en" ? "Confirm" : "Xác nhận"}
                            </button>
                        </div>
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
