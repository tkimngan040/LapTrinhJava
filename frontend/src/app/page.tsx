"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  Layers,
  RefreshCw,
  Server,
} from "lucide-react";
import { API_BASE_URL, ApiClientError } from "@/lib/api";
import { getFoundationInfo, getHealthStatus } from "@/lib/foundation-api";
import type { FoundationInfo, HealthResponse } from "@/lib/types";

interface RoadmapGroup {
  number: number;
  title: string;
  scope: string;
  endpoints: string;
}

const ROADMAP_GROUPS: readonly RoadmapGroup[] = [
  {
    number: 1,
    title: "Authentication, Users & Brands",
    scope:
      "JWT auth with token revocation, RBAC, tenant scoping, staff lifecycle, and brand onboarding.",
    endpoints: "/api/auth/*, /api/users/*, /api/brands/*",
  },
  {
    number: 2,
    title: "Products, Machines & Slots",
    scope:
      "Fragrance catalogue lifecycle (ACTIVE / INACTIVE / DISCONTINUED), machine registry, and slot pricing/configuration.",
    endpoints: "/api/products/*, /api/machines/*",
  },
  {
    number: 3,
    title: "Kiosk Ordering, Payment Webhook & MQTT Dispensing",
    scope:
      "Public kiosk menu, pending order & QR payload, HMAC-signed payment webhook, and HMAC-signed MQTT dispense loop.",
    endpoints: "/api/kiosk/*, /api/payments/webhook",
  },
  {
    number: 4,
    title: "Inventory, Telemetry, Alerts & Maintenance",
    scope:
      "Bottle/batch ledger, device heartbeats & telemetry ingestion, operational alerts, and technician maintenance tickets.",
    endpoints: "/api/inventory/*, /api/alerts/*, /api/maintenance/*",
  },
  {
    number: 5,
    title: "Manual Review, Refunds & Audit Ledger",
    scope:
      "UNCERTAIN order resolution, refund workflow with dev provider simulation, and immutable PSA audit log search.",
    endpoints: "/api/review/*, /api/refunds/*, /api/audit-logs",
  },
];

interface ProbeState {
  loading: boolean;
  health: HealthResponse | null;
  info: FoundationInfo | null;
  error: string | null;
  checkedAt: string | null;
}

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.status > 0
      ? `[${err.status} ${err.code}] ${err.message}`
      : `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unknown error while contacting backend.";
}

export default function FoundationHomePage() {
  const [state, setState] = useState<ProbeState>({
    loading: true,
    health: null,
    info: null,
    error: null,
    checkedAt: null,
  });

  const checkBackend = useCallback(async (signal?: AbortSignal) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));

    const [healthResult, infoResult] = await Promise.allSettled([
      getHealthStatus(signal),
      getFoundationInfo(signal),
    ]);

    if (signal?.aborted) {
      return;
    }

    const health =
      healthResult.status === "fulfilled" ? healthResult.value : null;
    const info = infoResult.status === "fulfilled" ? infoResult.value : null;

    const errors: string[] = [];
    if (healthResult.status === "rejected") {
      errors.push(`/actuator/health: ${formatError(healthResult.reason)}`);
    }
    if (infoResult.status === "rejected") {
      errors.push(`/api/foundation/info: ${formatError(infoResult.reason)}`);
    }

    setState({
      loading: false,
      health,
      info,
      error: errors.length > 0 ? errors.join(" | ") : null,
      checkedAt: new Date().toLocaleTimeString(),
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void checkBackend(controller.signal);
    return () => controller.abort();
  }, [checkBackend]);

  const isHealthy =
    !state.loading &&
    state.health?.status?.toUpperCase() === "UP" &&
    state.info !== null &&
    state.error === null;

  const isDegraded =
    !state.loading && (state.health !== null || state.info !== null) && !isHealthy;

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-6 py-12">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            ScentStation · rewrite-main
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Frontend Foundation Status
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Clean Next.js / React / TypeScript baseline ready for sequential
            feature delivery across Groups 1–5. All status indicators below are
            fetched live from the backend API.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkBackend()}
          disabled={state.loading}
          className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:self-center"
        >
          <RefreshCw
            className={`h-4 w-4 ${state.loading ? "animate-spin" : ""}`}
          />
          {state.loading ? "Checking..." : "Retry connection"}
        </button>
      </header>

      <section
        aria-label="Backend Connection Status"
        className="grid gap-4 md:grid-cols-3"
      >
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Backend Health
            </span>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>

          <div className="mt-3 flex items-center gap-2">
            {state.loading ? (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300">
                <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
                Probing backend...
              </span>
            ) : isHealthy ? (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Connected ({state.health?.status})
              </span>
            ) : isDegraded ? (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-400">
                <AlertCircle className="h-4 w-4" />
                Partial response
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-rose-400">
                <AlertCircle className="h-4 w-4" />
                Unreachable
              </span>
            )}
          </div>

          <p className="mt-2 truncate font-mono text-xs text-slate-400">
            {API_BASE_URL}
          </p>
          {state.checkedAt && (
            <p className="mt-1 text-xs text-slate-500">
              Last checked at {state.checkedAt}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Foundation Service
            </span>
            <Server className="h-4 w-4 text-slate-400" />
          </div>

          {state.loading ? (
            <p className="mt-3 text-sm text-slate-400">Loading metadata...</p>
          ) : state.info ? (
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Service</dt>
                <dd className="font-mono text-slate-100">
                  {state.info.service}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Version</dt>
                <dd className="font-mono text-slate-100">
                  {state.info.version}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Status</dt>
                <dd className="font-mono text-emerald-400">
                  {state.info.status}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-slate-500">
              No metadata returned from <code className="font-mono">/api/foundation/info</code>.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Schema Baseline
            </span>
            <Database className="h-4 w-4 text-slate-400" />
          </div>

          <p className="mt-3 font-mono text-lg font-semibold text-slate-100">
            {state.info?.schemaBaseline ?? "Flyway V1–V7"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            PostgreSQL 16 · Hibernate <code className="font-mono">validate</code>{" "}
            · OpenAPI 3.0.3 contract
          </p>
        </div>
      </section>

      {state.error && (
        <section
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div className="space-y-1">
              <p className="font-semibold text-rose-100">
                Backend connection check failed
              </p>
              <p className="break-all font-mono text-xs text-rose-200/90">
                {state.error}
              </p>
              <p className="text-xs text-rose-300/80">
                Ensure PostgreSQL, Mosquitto, and the Spring Boot backend are
                running on <code className="font-mono">{API_BASE_URL}</code>,
                then click Retry connection.
              </p>
            </div>
          </div>
        </section>
      )}

      <section aria-label="Sequential Development Roadmap" className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-slate-100">
            Sequential Development Roadmap (Groups 1–5)
          </h2>
        </div>

        <div className="grid gap-3">
          {ROADMAP_GROUPS.map((group) => (
            <div
              key={group.number}
              className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                    Group {group.number}
                  </span>
                  <h3 className="text-sm font-semibold text-slate-100">
                    {group.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-400">{group.scope}</p>
              </div>
              <code className="shrink-0 rounded-md bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-300">
                {group.endpoints}
              </code>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
