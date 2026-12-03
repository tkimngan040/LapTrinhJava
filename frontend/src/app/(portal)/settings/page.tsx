"use client";

import { useCallback, useEffect, useState } from "react";
import { getCurrentUser } from "@/lib/auth-api";
import { getAuditLogs, type AuditEntry, type AuditPage, type AuditFilters } from "@/lib/audit-api";

const buttonStyle: React.CSSProperties = {
    padding: "0.55rem 0.8rem",
    color: "#F5E6AD",
    background: "#181D2C",
    border: "1px solid rgba(212,175,55,0.45)",
    borderRadius: 8,
    cursor: "pointer",
};

const inputStyle: React.CSSProperties = {
    padding: "0.6rem 0.7rem",
    color: "#F8FAFC",
    background: "#0B0D14",
    border: "1px solid rgba(255,255,255,0.16)",
    borderRadius: 8,
};

function dayBoundary(day: string, nextDay = false): string | undefined {
    if (!day) return undefined;
    const date = new Date(`${day}T00:00:00.000Z`);
    if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString();
}

function AuditDetails({ entry }: { entry: AuditEntry }) {
    const details = {
        reason: entry.reason,
        before: entry.beforeValues,
        after: entry.afterValues,
    };
    return <details>
        <summary style={{ cursor: "pointer" }}>Details</summary>
        <pre style={{ maxWidth: 420, whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: "#CBD5E1" }}>{JSON.stringify(details, null, 2)}</pre>
    </details>;
}

export default function SettingsPage() {
    const [isPsa, setIsPsa] = useState(false);
    const [language, setLanguage] = useState<"en" | "vi">("vi");
    const [audit, setAudit] = useState<AuditPage | null>(null);
    const [severity, setSeverity] = useState("");
    const [targetType, setTargetType] = useState("");
    const [fromDay, setFromDay] = useState("");
    const [toDay, setToDay] = useState("");
    const [page, setPage] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        getCurrentUser()
            .then((user) => {
                setIsPsa((user.roles ?? []).includes("PSA"));
                const stored = localStorage.getItem("scentstation_preferred_lang_v1");
                if (stored === "en" || stored === "vi") setLanguage(stored);
            })
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to load settings."))
            .finally(() => setLoading(false));
    }, []);

    const loadAudit = useCallback(async () => {
        setError("");
        setLoading(true);
        const filters: AuditFilters = {
            page,
            size: 30,
            severity: severity ? severity as AuditEntry["severity"] : undefined,
            targetType: targetType || undefined,
            from: dayBoundary(fromDay),
            to: dayBoundary(toDay, true),
        };
        try {
            setAudit(await getAuditLogs(filters));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to load audit events.");
        } finally {
            setLoading(false);
        }
    }, [fromDay, page, severity, targetType, toDay]);

    useEffect(() => {
        if (isPsa) void loadAudit();
    }, [isPsa, loadAudit]);

    const changeLanguage = (next: "en" | "vi") => {
        try {
            localStorage.setItem("scentstation_preferred_lang_v1", next);
            setLanguage(next);
            window.dispatchEvent(new Event("scentstation-sync"));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to save this browser preference.");
        }
    };

    const totalPages = audit ? Math.max(1, Math.ceil(audit.totalElements / audit.size)) : 1;

    return (
        <main style={{ maxWidth: 1200, margin: "0 auto", padding: "1.5rem", color: "#F8FAFC" }}>
            <h1>Settings</h1>
            <section style={{ padding: "1rem", marginBottom: "1rem", background: "#121622", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12 }}>
                <h2 style={{ marginTop: 0 }}>Display language</h2>
                <p style={{ color: "#94A3B8" }}>This preference is saved in this browser only; it is not a platform-wide setting.</p>
                <button type="button" onClick={() => changeLanguage(language === "en" ? "vi" : "en")} style={buttonStyle}>
                    {language === "en" ? "English (EN)" : "Tiếng Việt (VI)"}
                </button>
            </section>
            {error && <p role="alert" style={{ color: "#F87171" }}>{error}</p>}
            {loading && !audit ? <p>Loading settings…</p> : null}
            {!loading && !isPsa && <section style={{ padding: "1rem", background: "#121622", borderRadius: 12 }}>
                No platform settings API is currently available. Platform configuration controls are therefore not presented as saved settings.
            </section>}
            {isPsa && <section style={{ padding: "1rem", background: "#121622", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12 }}>
                <h2 style={{ marginTop: 0 }}>Audit log</h2>
                <p style={{ color: "#94A3B8" }}>Live, read-only audit events from the backend. Access is restricted to Platform Super Admins.</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", marginBottom: "1rem" }}>
                    <label>Target
                        <select value={targetType} onChange={(event) => { setTargetType(event.target.value); setPage(0); }} style={{ ...inputStyle, display: "block", marginTop: "0.25rem" }}>
                            <option value="">All targets</option>
                            {["PRODUCT", "SLOT", "USER", "INVENTORY_BOTTLE", "DISPENSE_COMMAND", "MAINTENANCE_TICKET", "ORDER", "REFUND", "ALERT"].map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </label>
                    <label>Severity
                        <select value={severity} onChange={(event) => { setSeverity(event.target.value); setPage(0); }} style={{ ...inputStyle, display: "block", marginTop: "0.25rem" }}>
                            <option value="">All severities</option>
                            {["INFO", "WARNING", "CRITICAL"].map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </label>
                    <label>From<input type="date" value={fromDay} onChange={(event) => { setFromDay(event.target.value); setPage(0); }} style={{ ...inputStyle, display: "block", marginTop: "0.25rem" }} /></label>
                    <label>To<input type="date" value={toDay} onChange={(event) => { setToDay(event.target.value); setPage(0); }} style={{ ...inputStyle, display: "block", marginTop: "0.25rem" }} /></label>
                    <button type="button" disabled={loading} onClick={() => void loadAudit()} style={{ ...buttonStyle, alignSelf: "end" }}>Refresh</button>
                </div>
                {loading ? <p>Loading audit events…</p> : audit?.content.length ? <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                        <thead><tr>{["Occurred at", "Actor", "Action", "Target", "Severity", "Source", "Details"].map((heading) => <th key={heading} style={{ padding: "0.65rem", borderBottom: "1px solid rgba(255,255,255,0.12)" }}>{heading}</th>)}</tr></thead>
                        <tbody>{audit.content.map((entry) => <tr key={entry.id}>
                            <td style={{ padding: "0.65rem", whiteSpace: "nowrap" }}>{new Date(entry.occurredAt).toLocaleString()}</td>
                            <td style={{ padding: "0.65rem" }}>{entry.actorIdentifier} (#{entry.actorId ?? "—"})</td>
                            <td style={{ padding: "0.65rem" }}>{entry.action}</td>
                            <td style={{ padding: "0.65rem" }}>{entry.targetType ?? "—"} #{entry.targetId ?? "—"}</td>
                            <td style={{ padding: "0.65rem" }}>{entry.severity}</td>
                            <td style={{ padding: "0.65rem" }}>{entry.source}</td>
                            <td style={{ padding: "0.65rem" }}><AuditDetails entry={entry} /></td>
                        </tr>)}</tbody>
                    </table>
                </div> : <p style={{ color: "#94A3B8" }}>No audit entries match the selected filters.</p>}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1rem" }}>
                    <span>{audit?.totalElements ?? 0} events · Page {page + 1} of {totalPages}</span>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button type="button" disabled={loading || page === 0} onClick={() => setPage((current) => current - 1)} style={buttonStyle}>Previous</button>
                        <button type="button" disabled={loading || page + 1 >= totalPages} onClick={() => setPage((current) => current + 1)} style={buttonStyle}>Next</button>
                    </div>
                </div>
            </section>}
        </main>
    );
}
