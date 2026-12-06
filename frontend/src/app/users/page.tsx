"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Unlock,
  User as UserIcon,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { getMe, type UserProfile } from "@/lib/auth-api";
import { listBrands, type BrandItem } from "@/lib/brands-api";
import {
  activateUser,
  assignUserRoles,
  createUser,
  deactivateUser,
  listRoles,
  listUsers,
  lockUser,
  unlockUser,
  type RoleItem,
} from "@/lib/users-api";

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status} ${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Request failed.";
}

export default function UsersPage() {
  const [me, setMe] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Create user form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedBrandId, setSelectedBrandId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<string>("VIEWER");
  const [creating, setCreating] = useState(false);

  // Row action & role editor state
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [editingRolesUserId, setEditingRolesUserId] = useState<number | null>(null);
  const [draftRoles, setDraftRoles] = useState<string[]>([]);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [profile, userList, roleList, brandList] = await Promise.all([
        getMe(signal),
        listUsers(undefined, signal),
        listRoles(signal),
        listBrands(signal),
      ]);
      if (!signal?.aborted) {
        setMe(profile);
        setUsers(userList);
        setRoles(roleList);
        setBrands(brandList);
        if (profile.brandId !== null) {
          setSelectedBrandId(String(profile.brandId));
        } else if (brandList.length > 0) {
          setSelectedBrandId((prev) => prev || String(brandList[0].brandId));
        }
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(getErrorMessage(err));
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const isPlatformAdmin =
    me !== null &&
    me.brandId === null &&
    me.roles.includes("PLATFORM_SUPER_ADMIN");

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setActionMessage(null);

    try {
      const targetBrandId =
        selectedRole === "PLATFORM_SUPER_ADMIN"
          ? null
          : selectedBrandId
            ? Number(selectedBrandId)
            : me?.brandId ?? null;

      const created = await createUser({
        brandId: targetBrandId,
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        roles: [selectedRole],
      });
      setUsers((prev) => [...prev, created]);
      setFullName("");
      setEmail("");
      setPassword("");
      setActionMessage(`Created user "${created.email}".`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function handleStatusAction(
    userId: number,
    action: "lock" | "unlock" | "activate" | "deactivate"
  ) {
    setBusyUserId(userId);
    setError(null);
    setActionMessage(null);
    try {
      let updated: UserProfile;
      if (action === "lock") {
        updated = await lockUser(userId);
      } else if (action === "unlock") {
        updated = await unlockUser(userId);
      } else if (action === "activate") {
        updated = await activateUser(userId);
      } else {
        updated = await deactivateUser(userId);
      }
      setUsers((prev) =>
        prev.map((item) => (item.userId === updated.userId ? updated : item))
      );
      setActionMessage(
        `Updated ${updated.email} status to ${updated.status}.`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyUserId(null);
    }
  }

  function startEditRoles(user: UserProfile) {
    setEditingRolesUserId(user.userId);
    setDraftRoles([...user.roles]);
  }

  function toggleDraftRole(roleName: string) {
    setDraftRoles((prev) =>
      prev.includes(roleName)
        ? prev.filter((item) => item !== roleName)
        : [...prev, roleName]
    );
  }

  async function saveRoles(userId: number) {
    if (draftRoles.length === 0) {
      setError("Please select at least one role.");
      return;
    }
    setBusyUserId(userId);
    setError(null);
    setActionMessage(null);
    try {
      const updated = await assignUserRoles(userId, draftRoles);
      setUsers((prev) =>
        prev.map((item) => (item.userId === updated.userId ? updated : item))
      );
      setEditingRolesUserId(null);
      setActionMessage(`Updated roles for ${updated.email}.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            ScentStation · S12
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Users &amp; Roles
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage staff accounts, lock/activate lifecycles, and RBAC role
            assignments with strict tenant isolation.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-2">
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <UserIcon className="h-3.5 w-3.5" />
            Profile
          </Link>
          <Link
            href="/brands"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <Building2 className="h-3.5 w-3.5" />
            Brands
          </Link>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </nav>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div className="space-y-1">
            <p>{error}</p>
            <Link
              href="/login"
              className="inline-block text-xs font-semibold text-amber-400 underline"
            >
              Sign in as Admin
            </Link>
          </div>
        </div>
      )}

      {actionMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{actionMessage}</span>
        </div>
      )}

      {me && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Plus className="h-4 w-4 text-amber-400" />
            Create Staff Account
          </h2>
          <form
            onSubmit={handleCreateUser}
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name *"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <input
              type="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email *"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8) *"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {roles.map((role) => (
                <option key={role.roleId} value={role.roleName}>
                  {role.roleName}
                </option>
              ))}
            </select>
            {isPlatformAdmin ? (
              <select
                value={selectedBrandId}
                disabled={selectedRole === "PLATFORM_SUPER_ADMIN"}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none disabled:opacity-50"
              >
                {brands.map((brand) => (
                  <option key={brand.brandId} value={String(brand.brandId)}>
                    {brand.name} (#{brand.brandId})
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 font-mono text-xs text-slate-400">
                Brand #{me.brandId}
              </div>
            )}
            <div className="sm:col-span-2 lg:col-span-5">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {creating ? "Creating..." : "Create User"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/70">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-slate-400">
            <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
            Loading users...
          </div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            <Users className="mx-auto mb-2 h-8 w-8 text-slate-600" />
            No users found in your scope.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((user) => {
                  const isEditing = editingRolesUserId === user.userId;
                  const isBusy = busyUserId === user.userId;
                  const isSelf = me?.userId === user.userId;

                  return (
                    <tr key={user.userId} className="align-top hover:bg-slate-800/30">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-100">
                          {user.fullName}
                        </p>
                        <p className="font-mono text-xs text-slate-400">
                          {user.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-300">
                        {user.brandId == null ? "PLATFORM" : `Brand #${user.brandId}`}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                            user.status === "ACTIVE"
                              ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              : user.status === "LOCKED"
                                ? "border border-amber-500/30 bg-amber-500/10 text-amber-300"
                                : "border border-rose-500/30 bg-rose-500/10 text-rose-300"
                          }`}
                        >
                          {user.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {isEditing ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              {roles.map((role) => {
                                const checked = draftRoles.includes(role.roleName);
                                return (
                                  <label
                                    key={role.roleId}
                                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] ${
                                      checked
                                        ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                                        : "border-slate-700 bg-slate-950 text-slate-400"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleDraftRole(role.roleName)}
                                      className="accent-amber-500"
                                    />
                                    {role.roleName}
                                  </label>
                                );
                              })}
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void saveRoles(user.userId)}
                                className="rounded-md bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRolesUserId(null)}
                                className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {user.roles.map((role) => (
                              <span
                                key={role}
                                className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-200"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => startEditRoles(user)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 transition hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50"
                          >
                            <Shield className="h-3 w-3" />
                            Roles
                          </button>
                          {user.status === "LOCKED" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusAction(user.userId, "unlock")}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-xs text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50"
                            >
                              <Unlock className="h-3 w-3" />
                              Unlock
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || isSelf}
                              onClick={() => void handleStatusAction(user.userId, "lock")}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-900/50 disabled:opacity-40"
                            >
                              <Lock className="h-3 w-3" />
                              Lock
                            </button>
                          )}
                          {user.status === "DISABLED" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusAction(user.userId, "activate")}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-xs text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50"
                            >
                              <UserCheck className="h-3 w-3" />
                              Activate
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy || isSelf}
                              onClick={() => void handleStatusAction(user.userId, "deactivate")}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-950/40 px-2.5 py-1 text-xs text-rose-200 hover:bg-rose-900/50 disabled:opacity-40"
                            >
                              <UserX className="h-3 w-3" />
                              Deactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
