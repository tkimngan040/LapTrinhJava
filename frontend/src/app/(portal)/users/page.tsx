"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getCurrentUser } from "@/lib/auth-api";
import { getBrands, type BrandResponse } from "@/lib/brands-api";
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
    type UserResponse,
    type UserRole,
} from "@/lib/users-api";

const ROLES: { value: UserRole; label: string }[] = [
    { value: "PLATFORM_SUPER_ADMIN", label: "Platform Super Admin" },
    { value: "BRAND_ADMIN", label: "Brand Admin" },
    { value: "OPERATIONS_MANAGER", label: "Operations Manager" },
    { value: "TECHNICIAN", label: "Technician" },
    { value: "INVENTORY_STAFF", label: "Inventory Staff" },
    { value: "VIEWER", label: "Viewer" },
    { value: "CUSTOMER", label: "Customer" },
];

const fieldStyle: React.CSSProperties = {
    display: "block",
    width: "100%",
    padding: "0.65rem 0.75rem",
    marginTop: "0.35rem",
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

export default function UsersPage() {
    const [users, setUsers] = useState<UserResponse[]>([]);
    const [brands, setBrands] = useState<BrandResponse[]>([]);
    const [self, setSelf] = useState<{ id: number; brandId: number | null; roles: string[] } | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [search, setSearch] = useState("");
    const [editing, setEditing] = useState<UserResponse | null>(null);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [role, setRole] = useState<UserRole>("OPERATIONS_MANAGER");
    const [brandId, setBrandId] = useState("");
    const [password, setPassword] = useState("");

    const isPsa = Boolean(self?.roles.includes("PSA"));

    const load = useCallback(async () => {
        setError("");
        try {
            const [current, listedUsers] = await Promise.all([getCurrentUser(), getUsers()]);
            const roleCodes = current.roles ?? [];
            setSelf({ id: current.id, brandId: current.brandId, roles: roleCodes });
            setUsers(listedUsers);
            if (roleCodes.includes("PSA")) {
                setBrands(await getBrands());
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to load users.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const visibleUsers = useMemo(() => {
        const query = search.trim().toLowerCase();
        return users.filter((user) =>
            !query ||
            user.fullName.toLowerCase().includes(query) ||
            user.email.toLowerCase().includes(query) ||
            String(user.id).includes(query),
        );
    }, [users, search]);

    const resetForm = () => {
        setEditing(null);
        setName("");
        setEmail("");
        setRole("OPERATIONS_MANAGER");
        setBrandId("");
        setPassword("");
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        setNotice("");
        try {
            if (editing) {
                const updated = await updateUser(editing.id, { fullName: name.trim(), email: email.trim() });
                setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
                let result = updated;
                if (role !== (updated.roles[0] ?? "")) {
                    const roleUpdated = await updateUserRoles(editing.id, [role]);
                    result = roleUpdated;
                    setUsers((current) => current.map((item) => item.id === roleUpdated.id ? roleUpdated : item));
                }
                if (password && editing.id !== self?.id) {
                    const passwordUpdated = await resetUserPassword(editing.id, password);
                    result = passwordUpdated;
                    setUsers((current) => current.map((item) => item.id === passwordUpdated.id ? passwordUpdated : item));
                }
                setUsers((current) => current.map((item) => item.id === result.id ? result : item));
                setNotice("User changes saved.");
            } else {
                const created = role === "BRAND_ADMIN"
                    ? await createBrandAdmin({
                        brandId: Number(brandId),
                        email: email.trim(),
                        fullName: name.trim(),
                        password,
                    })
                    : await createUser({
                        brandId: role === "PLATFORM_SUPER_ADMIN" ? null : isPsa ? Number(brandId) : self?.brandId ?? null,
                        email: email.trim(),
                        fullName: name.trim(),
                        password,
                        roles: [role],
                    });
                setUsers((current) => [...current, created]);
                setNotice("User created.");
            }
            resetForm();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to save user.");
        } finally {
            setBusy(false);
        }
    };

    const changeStatus = async (user: UserResponse, action: "lock" | "activate" | "deactivate") => {
        setBusy(true);
        setError("");
        setNotice("");
        try {
            const updated = action === "lock"
                ? await lockUser(user.id)
                : action === "deactivate"
                    ? await deactivateUser(user.id)
                    : await activateUser(user.id);
            setUsers((current) => current.map((item) => item.id === updated.id ? updated : item));
            setNotice(`Account status changed for ${updated.email}.`);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to change account status.");
        } finally {
            setBusy(false);
        }
    };

    const beginEdit = (user: UserResponse) => {
        setEditing(user);
        setName(user.fullName);
        setEmail(user.email);
        setRole(user.roles[0] as UserRole);
        setBrandId(user.brandId === null ? "" : String(user.brandId));
        setPassword("");
        setError("");
        setNotice("");
    };

    return (
        <main style={{ maxWidth: 1200, margin: "0 auto", padding: "1.5rem", color: "#F8FAFC" }}>
            <header style={{ marginBottom: "1.25rem" }}>
                <h1 style={{ margin: 0 }}>Users</h1>
                <p style={{ color: "#94A3B8" }}>
                    Accounts and account actions are managed through the backend. Password changes revoke the affected user&apos;s sessions.
                </p>
            </header>

            {error && <p role="alert" style={{ color: "#F87171" }}>{error}</p>}
            {notice && <p role="status" style={{ color: "#34D399" }}>{notice}</p>}

            <section style={{ padding: "1rem", marginBottom: "1rem", background: "#121622", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12 }}>
                <h2 style={{ marginTop: 0 }}>{editing ? "Edit user" : "Create user"}</h2>
                <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "0.8rem", alignItems: "end" }}>
                    <label>Full name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle} /></label>
                    <label>Email<input required type="email" maxLength={160} value={email} onChange={(event) => setEmail(event.target.value)} style={fieldStyle} /></label>
                    <label>Role
                        <select value={role} onChange={(event) => setRole(event.target.value as UserRole)} style={fieldStyle} disabled={Boolean(editing && (!isPsa || editing.brandId === null))}>
                            {ROLES.filter((item) => {
                                if (editing?.brandId === null) return editing.roles.includes(item.value);
                                if (editing && !editing.roles.includes("CUSTOMER")) return item.value !== "PLATFORM_SUPER_ADMIN" && item.value !== "CUSTOMER";
                                if (editing?.roles.includes("CUSTOMER")) return item.value === "CUSTOMER";
                                return isPsa || item.value !== "PLATFORM_SUPER_ADMIN" && item.value !== "BRAND_ADMIN" && item.value !== "CUSTOMER";
                            }).map((item) => (
                                <option key={item.value} value={item.value}>{item.label}</option>
                            ))}
                        </select>
                    </label>
                    {isPsa && role !== "PLATFORM_SUPER_ADMIN" && <label>Brand
                        <select required value={brandId} onChange={(event) => setBrandId(event.target.value)} style={fieldStyle}>
                            <option value="">Select a brand</option>
                            {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                        </select>
                    </label>}
                    {!isPsa && !editing && <p style={{ color: "#94A3B8", margin: 0 }}>New accounts are scoped to your brand.</p>}
                    {!editing && <label>Initial password<input required type="password" maxLength={60} value={password} onChange={(event) => setPassword(event.target.value)} style={fieldStyle} /></label>}
                    {editing && editing.id !== self?.id && <label>Reset password (optional)<input type="password" maxLength={60} value={password} onChange={(event) => setPassword(event.target.value)} style={fieldStyle} /></label>}
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button disabled={busy} type="submit" style={buttonStyle}>{busy ? "Saving…" : editing ? "Save changes" : "Create account"}</button>
                        {editing && <button type="button" onClick={resetForm} style={buttonStyle}>Cancel</button>}
                    </div>
                </form>
            </section>

            <section style={{ padding: "1rem", background: "#121622", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
                    <h2>Accounts</h2>
                    <input aria-label="Search users" placeholder="Search name, email or ID" value={search} onChange={(event) => setSearch(event.target.value)} style={{ ...fieldStyle, width: 280, margin: 0 }} />
                </div>
                {loading ? <p>Loading users…</p> : visibleUsers.length === 0 ? <p style={{ color: "#94A3B8" }}>No users found.</p> : (
                    <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                            <thead><tr>{["ID", "Name", "Email", "Brand ID", "Roles", "Status", "Actions"].map((heading) => <th key={heading} style={{ padding: "0.7rem", borderBottom: "1px solid rgba(255,255,255,0.12)" }}>{heading}</th>)}</tr></thead>
                            <tbody>{visibleUsers.map((user) => {
                                const isSelf = user.id === self?.id;
                                return <tr key={user.id}>
                                    <td style={{ padding: "0.7rem" }}>{user.id}</td>
                                    <td style={{ padding: "0.7rem" }}>{user.fullName}</td>
                                    <td style={{ padding: "0.7rem" }}>{user.email}</td>
                                    <td style={{ padding: "0.7rem" }}>{user.brandId ?? "—"}</td>
                                    <td style={{ padding: "0.7rem" }}>{user.roles.join(", ")}</td>
                                    <td style={{ padding: "0.7rem" }}>{user.status}</td>
                                    <td style={{ padding: "0.7rem" }}>
                                        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                                            <button type="button" disabled={isSelf} style={buttonStyle} onClick={() => beginEdit(user)}>Edit</button>
                                            {!isSelf && user.status === "ACTIVE" && <button disabled={busy} type="button" style={buttonStyle} onClick={() => void changeStatus(user, "lock")}>Lock</button>}
                                            {!isSelf && user.status === "LOCKED" && <button disabled={busy} type="button" style={buttonStyle} onClick={() => void changeStatus(user, "activate")}>Unlock</button>}
                                            {!isSelf && user.status === "DISABLED" && <button disabled={busy} type="button" style={buttonStyle} onClick={() => void changeStatus(user, "activate")}>Activate</button>}
                                            {!isSelf && user.status !== "DISABLED" && <button disabled={busy} type="button" style={buttonStyle} onClick={() => void changeStatus(user, "deactivate")}>Deactivate</button>}
                                        </div>
                                    </td>
                                </tr>;
                            })}</tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}
