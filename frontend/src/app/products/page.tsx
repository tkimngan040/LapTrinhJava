"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  createProduct,
  listProducts,
  updateProductPrice,
  updateProductStatus,
  type CreateProductRequest,
  type Product,
} from "@/lib/products-api";
import type { ProductStatus } from "@/lib/types";

const PRODUCT_STATUSES: readonly ProductStatus[] = [
  "ACTIVE",
  "INACTIVE",
  "DISCONTINUED",
];

type StatusFilter = "ALL" | ProductStatus;

interface ProductFormState {
  name: string;
  fragranceNotes: string;
  description: string;
  imageUrl: string;
  pricePerSpray: string;
  status: ProductStatus;
}

const INITIAL_FORM: ProductFormState = {
  name: "",
  fragranceNotes: "",
  description: "",
  imageUrl: "",
  pricePerSpray: "",
  status: "ACTIVE",
};

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.status > 0
      ? `[${err.status} ${err.code}] ${err.message}`
      : `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error while loading products.";
}

function statusBadgeClass(status: ProductStatus): string {
  switch (status) {
    case "ACTIVE":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "INACTIVE":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "DISCONTINUED":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [form, setForm] = useState<ProductFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState<string>("");

  const fetchProducts = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await listProducts(
          {
            status: statusFilter === "ALL" ? undefined : statusFilter,
            search: search.trim() || undefined,
          },
          signal
        );
        if (!signal?.aborted) {
          setProducts(data);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(formatError(err));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [search, statusFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchProducts(controller.signal);
    return () => controller.abort();
  }, [fetchProducts]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError(null);

    const parsedPrice = Number(form.pricePerSpray);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setActionError("Price per spray must be a valid number >= 0.");
      return;
    }

    const payload: CreateProductRequest = {
      name: form.name.trim(),
      fragranceNotes: form.fragranceNotes.trim() || undefined,
      description: form.description.trim() || undefined,
      imageUrl: form.imageUrl.trim() || undefined,
      pricePerSpray: parsedPrice,
      status: form.status,
    };

    setSubmitting(true);
    try {
      const created = await createProduct(payload);
      setProducts((prev) => [...prev, created]);
      setForm(INITIAL_FORM);
      setShowCreateForm(false);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (productId: number, status: ProductStatus) => {
    setActionError(null);
    setBusyProductId(productId);
    try {
      const updated = await updateProductStatus(productId, status);
      setProducts((prev) =>
        prev.map((item) => (item.productId === productId ? updated : item))
      );
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleSavePrice = async (productId: number) => {
    setActionError(null);
    const parsedPrice = Number(editingPriceValue);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setActionError("Price per spray must be a valid number >= 0.");
      return;
    }
    setBusyProductId(productId);
    try {
      const updated = await updateProductPrice(productId, parsedPrice);
      setProducts((prev) =>
        prev.map((item) => (item.productId === productId ? updated : item))
      );
      setEditingPriceId(null);
      setEditingPriceValue("");
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setBusyProductId(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S06 · Fragrance Catalogue
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Products
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage brand fragrances, default per-spray pricing, and lifecycle
            status (ACTIVE, INACTIVE, DISCONTINUED).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchProducts()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          >
            {showCreateForm ? (
              <>
                <X className="h-4 w-4" />
                Close
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                New Product
              </>
            )}
          </button>
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p>{actionError}</p>
        </div>
      )}

      {showCreateForm && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Create Fragrance Product
            </h2>
          </div>
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">Product Name *</span>
              <input
                type="text"
                required
                maxLength={160}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Midnight Oud"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">Price Per Spray (VND) *</span>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={form.pricePerSpray}
                onChange={(e) =>
                  setForm({ ...form, pricePerSpray: e.target.value })
                }
                placeholder="15000"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">Fragrance Notes</span>
              <input
                type="text"
                maxLength={300}
                value={form.fragranceNotes}
                onChange={(e) =>
                  setForm({ ...form, fragranceNotes: e.target.value })
                }
                placeholder="Bergamot, Oud, Amber, Cedarwood"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">Initial Status</span>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ProductStatus })
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {PRODUCT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
              <span className="text-slate-300">Image URL</span>
              <input
                type="url"
                maxLength={400}
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                placeholder="https://cdn.example.com/fragrance.jpg"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm md:col-span-2">
              <span className="text-slate-300">Description</span>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Short fragrance profile..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <div className="flex justify-end gap-2 md:col-span-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Product
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name or notes..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", ...PRODUCT_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === status
                  ? "border-amber-400 bg-amber-400/15 text-amber-300"
                  : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/50 py-16 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          Loading products...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-rose-100">Failed to load products</p>
            <p className="mt-1 font-mono text-xs text-rose-200/90">{error}</p>
          </div>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 py-16 text-center">
          <Package className="h-8 w-8 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">No products found</p>
          <p className="text-xs text-slate-500">
            Try adjusting your search or create a new fragrance product.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Fragrance Notes</th>
                <th className="px-4 py-3">Price / Spray</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Lifecycle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {products.map((product) => {
                const isBusy = busyProductId === product.productId;
                const isEditingPrice = editingPriceId === product.productId;

                return (
                  <tr
                    key={product.productId}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-100">{product.name}</p>
                      {product.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
                          {product.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      {product.fragranceNotes ?? "—"}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-sm text-slate-100">
                      {isEditingPrice ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={editingPriceValue}
                            onChange={(e) => setEditingPriceValue(e.target.value)}
                            className="w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSavePrice(product.productId)}
                            className="rounded bg-amber-400 px-2 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPriceId(null)}
                            className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPriceId(product.productId);
                            setEditingPriceValue(String(product.pricePerSpray));
                          }}
                          className="rounded px-1.5 py-0.5 transition hover:bg-slate-800 hover:text-amber-300"
                          title="Click to edit price"
                        >
                          {Number(product.pricePerSpray).toLocaleString()}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(
                          product.status
                        )}`}
                      >
                        {product.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <select
                        aria-label={`Change status for ${product.name}`}
                        disabled={isBusy}
                        value={product.status}
                        onChange={(e) =>
                          void handleStatusChange(
                            product.productId,
                            e.target.value as ProductStatus
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-amber-400 focus:outline-none disabled:opacity-50"
                      >
                        {PRODUCT_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
