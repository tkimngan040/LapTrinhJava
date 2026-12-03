"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Boxes, Cpu, RefreshCw, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import styles from "./dashboard.module.css";
import { getAlerts, AlertResponse } from "@/lib/alerts-api";
import { getMachines, MachineResponse } from "@/lib/machines-api";
import { getProducts, ProductResponse } from "@/lib/products-api";
import { getTickets, TicketResponse } from "@/lib/maintenance-api";
import { normalizeRole } from "@/lib/rbac";

interface DashboardUser {
    roleCode?: string;
    role?: string;
    roles?: string[];
}

function getRole() {
    try {
        const raw =
            sessionStorage.getItem("scentstation-user") ||
            localStorage.getItem("scentstation-user");
        const user = raw ? (JSON.parse(raw) as DashboardUser) : null;
        return normalizeRole(user?.roleCode || user?.role || user?.roles?.[0] || "");
    } catch {
        return "";
    }
}

export default function DashboardPage() {
    const router = useRouter();
    const [role, setRole] = useState("");
    const [machines, setMachines] = useState<MachineResponse[] | null>(null);
    const [products, setProducts] = useState<ProductResponse[] | null>(null);
    const [alerts, setAlerts] = useState<AlertResponse[] | null>(null);
    const [tickets, setTickets] = useState<TicketResponse[] | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);

    const canReadTickets = ["PSA", "BA", "OM", "TE"].includes(role);
    const loadData = useCallback(async (activeRole: string) => {
        setLoading(true);
        setErrors({});
        const tasks: Promise<void>[] = [
            getMachines()
                .then(setMachines)
                .catch((error: unknown) =>
                    setErrors((current) => ({
                        ...current,
                        machines: error instanceof Error ? error.message : "Unable to load machines.",
                    })),
                ),
            getProducts()
                .then(setProducts)
                .catch((error: unknown) =>
                    setErrors((current) => ({
                        ...current,
                        products: error instanceof Error ? error.message : "Unable to load products.",
                    })),
                ),
            getAlerts(true)
                .then(setAlerts)
                .catch((error: unknown) =>
                    setErrors((current) => ({
                        ...current,
                        alerts: error instanceof Error ? error.message : "Unable to load alerts.",
                    })),
                ),
        ];
        if (["PSA", "BA", "OM", "TE"].includes(activeRole)) {
            tasks.push(
                getTickets()
                    .then(setTickets)
                    .catch((error: unknown) =>
                        setErrors((current) => ({
                            ...current,
                            tickets: error instanceof Error ? error.message : "Unable to load tickets.",
                        })),
                    ),
            );
        } else {
            setTickets(null);
        }
        await Promise.all(tasks);
        setLoading(false);
    }, []);

    useEffect(() => {
        const activeRole = getRole();
        setRole(activeRole);
        void loadData(activeRole);
    }, [loadData]);

    const onlineCount = useMemo(
        () =>
            machines?.filter(
                (machine) =>
                    machine.connectionStatus === "ONLINE" &&
                    machine.operatingStatus === "ACTIVE",
            ).length ?? null,
        [machines],
    );
    const openTickets = tickets?.filter((ticket) => ticket.status !== "CLOSED") ?? [];

    const cards = [
        {
            title: "Machines",
            value: machines?.length,
            detail: machines ? `${onlineCount} online and active` : errors.machines || "Loading",
            icon: Cpu,
            link: "/machines",
        },
        {
            title: "Active alerts",
            value: alerts?.length,
            detail: errors.alerts || "From the alerts API",
            icon: AlertTriangle,
            link: "/alerts",
        },
        {
            title: "Products",
            value: products?.length,
            detail: errors.products || "From the product catalog API",
            icon: Boxes,
            link: "/products",
        },
        {
            title: "Open maintenance tickets",
            value: canReadTickets ? openTickets.length : undefined,
            detail: canReadTickets
                ? errors.tickets || "From the maintenance API"
                : "Not available for this role",
            icon: Wrench,
            link: "/maintenance",
        },
    ];

    return (
        <main className={styles.container}>
            <section className={styles.heroBannerCard}>
                <header className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Operations dashboard</h1>
                        <p className={styles.scopeBadge}>
                            Live operational counts · {role || "Unknown role"} · refreshed from backend APIs
                        </p>
                    </div>
                    <div className={styles.headerActionGroup}>
                        <button
                            type="button"
                            className={styles.secondaryGoldBtn}
                            onClick={() => void loadData(role)}
                            disabled={loading}
                        >
                            <RefreshCw size={14} /> Refresh
                        </button>
                    </div>
                </header>
                <p>
                    Sales, revenue, time-series charts, and product rankings are not included here:
                    the backend does not currently expose dashboard/report aggregates. No sample
                    transaction data is mixed into these API-backed operational counts.
                </p>
                <div className={styles.statsGrid}>
                    {cards.map(({ title, value, detail, icon: Icon, link }) => (
                        <button
                            key={title}
                            type="button"
                            className={styles.statCard}
                            onClick={() => router.push(link)}
                        >
                            <div>
                                <p className={styles.statLabel}>{title}</p>
                                <p className={styles.statValue}>
                                    {loading && value === undefined ? "…" : value ?? "—"}
                                </p>
                                <span className={styles.statTrend}>{detail}</span>
                            </div>
                            <span className={styles.statIconBox}>
                                <Icon size={20} />
                            </span>
                        </button>
                    ))}
                </div>
            </section>

            {Object.keys(errors).length > 0 && (
                <section className={styles.heroBannerCard} role="alert">
                    <h2>Some API data could not be loaded</h2>
                    {Object.entries(errors).map(([source, message]) => (
                        <p key={source}><strong>{source}:</strong> {message}</p>
                    ))}
                </section>
            )}

            <section className={styles.heroBannerCard}>
                <h2>Active alerts</h2>
                {alerts === null ? (
                    <p>{errors.alerts || "Loading alerts…"}</p>
                ) : alerts.length === 0 ? (
                    <p>No active alerts were returned by the API.</p>
                ) : (
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr><th>Alert</th><th>Severity</th><th>Machine</th><th>Message</th><th>Created</th></tr>
                            </thead>
                            <tbody>
                                {alerts.slice(0, 10).map((alert) => (
                                    <tr key={alert.id} className={styles.tableRow}>
                                        <td className={styles.tableCell}>#{alert.id} · {alert.alertType}</td>
                                        <td className={styles.tableCell}>{alert.severity}</td>
                                        <td className={styles.tableCell}>#{alert.machineId}{alert.slotId ? ` · slot ${alert.slotId}` : ""}</td>
                                        <td className={styles.tableCell}>{alert.message}</td>
                                        <td className={styles.tableCell}>{new Date(alert.createdAt).toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {canReadTickets && (
                <section className={styles.heroBannerCard}>
                    <h2>Maintenance work in progress</h2>
                    {tickets === null ? (
                        <p>{errors.tickets || "Loading tickets…"}</p>
                    ) : openTickets.length === 0 ? (
                        <p>No open maintenance tickets were returned by the API.</p>
                    ) : (
                        <div className={styles.tableScrollContainer}>
                            <table className={styles.table}>
                                <thead className={styles.tableHead}>
                                    <tr><th>Ticket</th><th>Machine</th><th>Category</th><th>Priority</th><th>Status</th></tr>
                                </thead>
                                <tbody>
                                    {openTickets.slice(0, 10).map((ticket) => (
                                        <tr key={ticket.id} className={styles.tableRow}>
                                            <td className={styles.tableCell}>#{ticket.id} · {ticket.title}</td>
                                            <td className={styles.tableCell}>#{ticket.machineId}</td>
                                            <td className={styles.tableCell}>{ticket.category}</td>
                                            <td className={styles.tableCell}>{ticket.priority}</td>
                                            <td className={styles.tableCell}>{ticket.status}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}
        </main>
    );
}
