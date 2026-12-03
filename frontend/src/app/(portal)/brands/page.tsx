"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { getCurrentUser } from "@/lib/auth-api";
import {
    activateBrand,
    createBrand,
    getBrands,
    suspendBrand,
    updateBrand,
    type BrandResponse,
} from "@/lib/brands-api";

const inputStyle: React.CSSProperties = {
    padding: "0.65rem 0.75rem",
    color: "#F8FAFC",
    background: "#0B0D14",
    border: "1px solid rgba(255,255,255,0.16)",
    borderRadius: 8,
};

const buttonStyle: React.CSSProperties = {
    padding: "0.55rem 0.8rem",
    color: "#F5E6AD",
    background: "#181D2C",
    border: "1px solid rgba(212,175,55,0.45)",
    borderRadius: 8,
    cursor: "pointer",
};

export default function BrandsPage() {
    const [brands, setBrands] = useState<BrandResponse[]>([]);
    const [isPsa, setIsPsa] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [name, setName] = useState("");
    const [editingId, setEditingId] = useState<number | null>(null);

    const load = useCallback(async () => {
        setError("");
        try {
            const current = await getCurrentUser();
            const allowed = (current.roles ?? []).includes("PSA");
            setIsPsa(allowed);
            if (allowed) setBrands(await getBrands());
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to load brands.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const saved = editingId === null
                ? await createBrand(name.trim())
                : await updateBrand(editingId, name.trim());
            setBrands((current) => editingId === null
                ? [...current, saved]
                : current.map((brand) => brand.id === saved.id ? saved : brand));
            setName("");
            setEditingId(null);
            setNotice("Brand saved.");
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to save brand.");
        } finally {
            setBusy(false);
        }
    };

    const toggleStatus = async (brand: BrandResponse) => {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const changed = brand.status === "ACTIVE"
                ? await suspendBrand(brand.id)
                : await activateBrand(brand.id);
            setBrands((current) => current.map((item) => item.id === changed.id ? changed : item));
            setNotice(`${changed.name} is ${changed.status.toLowerCase()}.`);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to change brand status.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <main style={{ maxWidth: 1000, margin: "0 auto", padding: "1.5rem", color: "#F8FAFC" }}>
            <h1>Brands</h1>
            <p style={{ color: "#94A3B8" }}>The backend currently exposes only brand name and status. Brand administration is restricted to Platform Super Admins.</p>
            {error && <p role="alert" style={{ color: "#F87171" }}>{error}</p>}
            {notice && <p role="status" style={{ color: "#34D399" }}>{notice}</p>}
            {loading ? <p>Loading…</p> : !isPsa ? (
                <section style={{ padding: "1rem", background: "#121622", borderRadius: 12 }}>
                    Brand management is not available for this role. The current backend authorizes these endpoints for Platform Super Admins only.
                </section>
            ) : <>
                <form onSubmit={submit} style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", margin: "1rem 0", padding: "1rem", background: "#121622", borderRadius: 12 }}>
                    <label style={{ flex: "1 1 260px" }}>{editingId === null ? "New brand name" : `Rename brand #${editingId}`}
                        <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} style={{ ...inputStyle, display: "block", width: "100%", marginTop: "0.35rem" }} />
                    </label>
                    <button disabled={busy} type="submit" style={{ ...buttonStyle, alignSelf: "end" }}>{busy ? "Saving…" : editingId === null ? "Create brand" : "Save name"}</button>
                    {editingId !== null && <button type="button" onClick={() => { setEditingId(null); setName(""); }} style={{ ...buttonStyle, alignSelf: "end" }}>Cancel</button>}
                </form>
                <section style={{ padding: "1rem", background: "#121622", borderRadius: 12, overflowX: "auto" }}>
                    {brands.length === 0 ? <p>No brands returned by the API.</p> : <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                        <thead><tr>{["ID", "Name", "Status", "Actions"].map((heading) => <th key={heading} style={{ padding: "0.7rem", borderBottom: "1px solid rgba(255,255,255,0.12)" }}>{heading}</th>)}</tr></thead>
                        <tbody>{brands.map((brand) => <tr key={brand.id}>
                            <td style={{ padding: "0.7rem" }}>{brand.id}</td>
                            <td style={{ padding: "0.7rem" }}>{brand.name}</td>
                            <td style={{ padding: "0.7rem" }}>{brand.status}</td>
                            <td style={{ padding: "0.7rem", display: "flex", gap: "0.4rem" }}>
                                <button type="button" style={buttonStyle} onClick={() => { setEditingId(brand.id); setName(brand.name); }}>Rename</button>
                                <button type="button" disabled={busy} style={buttonStyle} onClick={() => void toggleStatus(brand)}>{brand.status === "ACTIVE" ? "Suspend" : "Activate"}</button>
                            </td>
                        </tr>)}</tbody>
                    </table>}
                </section>
            </>}
        </main>
    );
}
