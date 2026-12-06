"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  User as UserIcon,
  Users,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { getMe, type UserProfile } from "@/lib/auth-api";
import {
  activateBrand,
  createBrand,
  listBrands,
  suspendBrand,
  type BrandItem,
} from "@/lib/brands-api";

function getErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.status} ${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Request failed.";
}

export default function BrandsPage() {
  const [me, setMe] = useState<UserProfile | null>(null);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyBrandId, setBusyBrandId] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [profile, brandList] = await Promise.all([
        getMe(signal),
        listBrands(signal),
      ]);
      if (!signal?.aborted) {
        setMe(profile);
        setBrands(brandList);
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

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setActionMessage(null);

    try {
      const created = await createBrand({
        name: name.trim(),
        logoUrl: logoUrl.trim() || null,
        description: description.trim() || null,
      });
      setBrands((prev) => [...prev, created]);
      setName("");
      setLogoUrl("");
      setDescription("");
      setActionMessage(`Created brand "${created.name}".`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleStatus(brand: BrandItem) {
    setBusyBrandId(brand.brandId);
    setError(null);
    setActionMessage(null);
    try {
      const updated =
        brand.status === "ACTIVE"
          ? await suspendBrand(brand.brandId)
          : await activateBrand(brand.brandId);
      setBrands((prev) =>
        prev.map((item) =>
          item.brandId === updated.brandId ? updated : item
        )
      );
      setActionMessage(
        `Brand "${updated.name}" is now ${updated.status}.`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyBrandId(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            ScentStation · S05
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Brand Management
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Onboard fragrance brands and manage tenant lifecycle status.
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
            href="/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            <Users className="h-3.5 w-3.5" />
            Users &amp; Roles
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
              Sign in as Platform Super Admin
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

      {isPlatformAdmin && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Plus className="h-4 w-4 text-amber-400" />
            Create Brand
          </h2>
          <form
            onSubmit={handleCreate}
            className="mt-4 grid gap-3 sm:grid-cols-3"
          >
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Brand name *"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <input
              type="url"
              maxLength={400}
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="Logo URL (optional)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {creating ? "Creating..." : "Create Brand"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/70">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-slate-400">
            <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
            Loading brands...
          </div>
        ) : brands.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-600" />
            No brands found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">ID</th>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Description</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Created</th>
                  {isPlatformAdmin && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {brands.map((brand) => (
                  <tr key={brand.brandId} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-400">
                      #{brand.brandId}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-100">
                      {brand.name}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-400">
                      {brand.description ?? "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 font-mono text-xs font-semibold ${
                          brand.status === "ACTIVE"
                            ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border border-rose-500/30 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        {brand.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-400">
                      {new Date(brand.createdAt).toLocaleDateString()}
                    </td>
                    {isPlatformAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={busyBrandId === brand.brandId}
                          onClick={() => void handleToggleStatus(brand)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                            brand.status === "ACTIVE"
                              ? "border-rose-500/40 bg-rose-950/40 text-rose-200 hover:bg-rose-900/50"
                              : "border-emerald-500/40 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/50"
                          }`}
                        >
                          {brand.status === "ACTIVE" ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5" />
                              Activate
                            </>
                          )}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
