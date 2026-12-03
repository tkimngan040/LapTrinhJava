"use client";

import { useEffect, useState } from "react";
import { getCurrentUser } from "@/lib/auth-api";
import type { AuthUser } from "@/mocks";

const cardStyle: React.CSSProperties = {
    padding: "1.25rem",
    background: "#121622",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 12,
};

export default function ProfilePage() {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        getCurrentUser()
            .then(setUser)
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to load profile."))
            .finally(() => setLoading(false));
    }, []);

    return (
        <main style={{ maxWidth: 800, margin: "0 auto", padding: "1.5rem", color: "#F8FAFC" }}>
            <h1>Profile</h1>
            <p style={{ color: "#94A3B8" }}>This page displays account details returned by the authenticated backend session.</p>
            {error && <p role="alert" style={{ color: "#F87171" }}>{error}</p>}
            {loading ? <p>Loading profile…</p> : user && <>
                <section style={cardStyle}>
                    <h2 style={{ marginTop: 0 }}>Account</h2>
                    <dl style={{ display: "grid", gridTemplateColumns: "minmax(120px, 180px) 1fr", gap: "0.8rem" }}>
                        <dt>Full name</dt><dd style={{ margin: 0 }}>{user.fullName}</dd>
                        <dt>Email</dt><dd style={{ margin: 0 }}>{user.email}</dd>
                        <dt>Roles</dt><dd style={{ margin: 0 }}>{user.roles.join(", ") || "—"}</dd>
                        <dt>Brand ID</dt><dd style={{ margin: 0 }}>{user.brandId ?? "—"}</dd>
                    </dl>
                </section>
                <section style={{ ...cardStyle, marginTop: "1rem" }}>
                    <h2 style={{ marginTop: 0 }}>Account changes</h2>
                    <p style={{ marginBottom: 0, color: "#CBD5E1" }}>
                        The backend does not currently provide self-service profile editing, password changes, two-factor setup, or session/device management. No local-only changes are presented as server updates.
                    </p>
                </section>
            </>}
        </main>
    );
}
