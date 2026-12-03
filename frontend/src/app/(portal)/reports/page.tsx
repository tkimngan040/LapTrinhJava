"use client";

import { useEffect, useState } from "react";
import { BarChart3, Database, ShieldAlert } from "lucide-react";
import styles from "./reports.module.css";
import { normalizeRole } from "@/lib/rbac";

interface SessionUser {
    roleCode?: string;
    role?: string;
    roles?: string[];
}

function readRole() {
    try {
        const raw =
            sessionStorage.getItem("scentstation-user") ||
            localStorage.getItem("scentstation-user");
        const user = raw ? (JSON.parse(raw) as SessionUser) : null;
        return normalizeRole(user?.roleCode || user?.role || user?.roles?.[0] || "");
    } catch {
        return "";
    }
}

export default function ReportsPage() {
    const [role, setRole] = useState("");

    useEffect(() => {
        setRole(readRole());
    }, []);

    return (
        <main className={styles.container}>
            <section className={styles.heroBannerCard}>
                <header className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Reports</h1>
                        <p className={styles.scopeBadge}>
                            {role ? `Signed in as ${role}` : "Role unavailable"} · awaiting backend reporting APIs
                        </p>
                    </div>
                </header>

                <div className={styles.kpiGrid5}>
                    <div className={styles.kpiCard}>
                        <Database size={20} />
                        <h2>Not connected</h2>
                        <p>No reporting endpoint is currently available.</p>
                    </div>
                    <div className={styles.kpiCard}>
                        <BarChart3 size={20} />
                        <h2>Sales and revenue</h2>
                        <p>Cannot be calculated accurately without scoped order and payment aggregates.</p>
                    </div>
                    <div className={styles.kpiCard}>
                        <ShieldAlert size={20} />
                        <h2>Audit events</h2>
                        <p>Audit logs are not a substitute for business reports and remain separately authorized.</p>
                    </div>
                </div>
            </section>

            <section className={styles.heroBannerCard}>
                <h2>Why this report is unavailable</h2>
                <p>
                    The backend does not provide scoped order-history, revenue, refund/net-revenue,
                    product ranking, or time-series reporting endpoints. This page has removed the
                    seeded rows and browser-stored transactions rather than presenting them as
                    database results.
                </p>
                <h3>Backend work needed before reports can be enabled</h3>
                <ul>
                    <li>Define gross sales, completed refunds, net revenue, and order-status rules.</li>
                    <li>Define date boundaries and timezone semantics for filters and chart buckets.</li>
                    <li>Implement and test brand-scoped, role-authorized aggregates and paginated report rows.</li>
                    <li>Define permitted filters and export format; only export data returned by the API.</li>
                </ul>
            </section>
        </main>
    );
}
