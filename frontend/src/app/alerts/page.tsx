"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  acknowledgeAlert,
  assignAlert,
  listAlerts,
  listIncidents,
  listNotifications,
  reopenAlert,
  resolveAlert,
  type AlertResponse,
  type IncidentResponse,
  type NotificationResponse,
} from "@/lib/alerts-api";

type TabKey = "alerts" | "incidents" | "notifications";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error occurred.";
}

function severityBadge(severity: string): string {
  switch (severity.toUpperCase()) {
    case "CRITICAL":
      return "border-rose-500/40 bg-rose-950/60 text-rose-300";
    case "WARNING":
      return "border-amber-500/40 bg-amber-950/60 text-amber-300";
    default:
      return "border-sky-500/40 bg-sky-950/60 text-sky-300";
  }
}

function statusBadge(status: string): string {
  switch (status.toUpperCase()) {
    case "OPEN":
      return "border-rose-500/40 bg-rose-950/50 text-rose-300";
    case "ACKNOWLEDGED":
      return "border-amber-500/40 bg-amber-950/50 text-amber-300";
    case "ASSIGNED":
      return "border-indigo-500/40 bg-indigo-950/50 text-indigo-300";
    case "RESOLVED":
      return "border-emerald-500/40 bg-emerald-950/50 text-emerald-300";
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

export default function AlertsPage() {
  const [tab, setTab] = useState<TabKey>("alerts");
  const [alerts, setAlerts] = useState<AlertResponse[]>([]);
  const [incidents, setIncidents] = useState<IncidentResponse[]>([]);
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [severityFilter, setSeverityFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [actionTarget, setActionTarget] = useState<{
    alert: AlertResponse;
    mode: "resolve" | "reopen" | "assign";
  } | null>(null);
  const [actionText, setActionText] = useState<string>("");
  const [assigneeId, setAssigneeId] = useState<string>("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [alertList, incidentList, notificationList] = await Promise.all([
        listAlerts({
          status: statusFilter || undefined,
          severity: severityFilter || undefined,
          alertType: typeFilter || undefined,
        }),
        listIncidents(),
        listNotifications(),
      ]);
      setAlerts(alertList);
      setIncidents(incidentList);
      setNotifications(notificationList);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, typeFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAcknowledge(alertId: number) {
    setBusyId(alertId);
    setError(null);
    try {
      await acknowledgeAlert(alertId, { note: "Acknowledged from Operations UI" });
      await loadData();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleModalSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!actionTarget) return;
    setBusyId(actionTarget.alert.alertId);
    setError(null);
    try {
      if (actionTarget.mode === "resolve") {
        await resolveAlert(actionTarget.alert.alertId, actionText.trim() || undefined);
      } else if (actionTarget.mode === "reopen") {
        await reopenAlert(actionTarget.alert.alertId, actionText.trim() || undefined);
      } else {
        const parsed = Number.parseInt(assigneeId, 10);
        if (Number.isNaN(parsed) || parsed <= 0) {
          setError("Please enter a valid numeric User ID.");
          setBusyId(null);
          return;
        }
        await assignAlert(actionTarget.alert.alertId, parsed);
      }
      setActionTarget(null);
      setActionText("");
      setAssigneeId("");
      await loadData();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusyId(null);
    }
  }

  const openCount = alerts.filter((a) => a.status !== "RESOLVED").length;
  const criticalCount = alerts.filter(
    (a) => a.severity === "CRITICAL" && a.status !== "RESOLVED"
  ).length;

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S03 · Operations Monitoring
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Alerts, Incidents &amp; Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Monitor device faults, door-open events, and low-stock alerts across your machines.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-slate-500 hover:bg-slate-800 disabled:opacity-60 sm:self-center"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Active Alerts</p>
          <p className="mt-2 text-2xl font-bold text-slate-100">{openCount}</p>
        </div>
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4">
          <p className="text-xs uppercase tracking-wider text-rose-300">Critical Active</p>
          <p className="mt-2 text-2xl font-bold text-rose-300">{criticalCount}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs uppercase tracking-wider text-slate-400">Incidents / Notifications</p>
          <p className="mt-2 text-2xl font-bold text-slate-100">
            {incidents.length} / {notifications.length}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900/80 p-1">
          {(
            [
              { key: "alerts", label: `Alerts (${alerts.length})` },
              { key: "incidents", label: `Incidents (${incidents.length})` },
              { key: "notifications", label: `Notifications (${notifications.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === item.key
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "alerts" && (
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="RESOLVED">RESOLVED</option>
            </select>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Severities</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="WARNING">WARNING</option>
              <option value="INFO">INFO</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Types</option>
              <option value="LOW_STOCK">LOW_STOCK</option>
              <option value="DOOR_OPEN">DOOR_OPEN</option>
              <option value="LEAK">LEAK</option>
              <option value="DISPENSE_FAILED">DISPENSE_FAILED</option>
              <option value="OFFLINE">OFFLINE</option>
              <option value="INVENTORY_MISMATCH">INVENTORY_MISMATCH</option>
            </select>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          Loading operational alerts...
        </div>
      ) : tab === "alerts" ? (
        alerts.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
            No alerts match the current filters.
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.alertId}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4 md:flex-row md:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">#{alert.alertId}</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${severityBadge(
                        alert.severity
                      )}`}
                    >
                      {alert.severity}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadge(
                        alert.status
                      )}`}
                    >
                      {alert.status}
                    </span>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-200">
                      {alert.alertType}
                    </span>
                    <span className="text-xs text-slate-400">
                      Machine #{alert.machineId}
                      {alert.slotId ? ` · Slot #${alert.slotId}` : ""}
                    </span>
                  </div>
                  <p className="text-sm text-slate-100">
                    {alert.message ?? "No alert message recorded."}
                  </p>
                  <p className="text-xs text-slate-500">
                    Created {new Date(alert.createdAt).toLocaleString()}
                    {alert.assignedTo ? ` · Assigned to User #${alert.assignedTo}` : ""}
                    {alert.resolution ? ` · Resolution: ${alert.resolution}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {alert.status === "OPEN" && (
                    <button
                      type="button"
                      disabled={busyId === alert.alertId}
                      onClick={() => void handleAcknowledge(alert.alertId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Acknowledge
                    </button>
                  )}
                  {alert.status !== "RESOLVED" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === alert.alertId}
                        onClick={() => {
                          setActionTarget({ alert, mode: "assign" });
                          setAssigneeId(alert.assignedTo ? String(alert.assignedTo) : "");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Assign
                      </button>
                      <button
                        type="button"
                        disabled={busyId === alert.alertId}
                        onClick={() => {
                          setActionTarget({ alert, mode: "resolve" });
                          setActionText("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Resolve
                      </button>
                    </>
                  )}
                  {alert.status === "RESOLVED" && (
                    <button
                      type="button"
                      disabled={busyId === alert.alertId}
                      onClick={() => {
                        setActionTarget({ alert, mode: "reopen" });
                        setActionText("");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === "incidents" ? (
        incidents.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
            No incidents recorded.
          </div>
        ) : (
          <div className="space-y-3">
            {incidents.map((inc) => (
              <div
                key={inc.incidentId}
                className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                  <span className="font-mono text-xs text-slate-400">#{inc.incidentId}</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-200">
                    {inc.incidentType}
                  </span>
                  <span className="text-xs text-slate-400">
                    Machine #{inc.machineId} · {inc.status} · {inc.severity}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-200">{inc.description ?? "No description."}</p>
              </div>
            ))}
          </div>
        )
      ) : notifications.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No notifications found.
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.notificationId}
              className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <Bell className="mt-0.5 h-4 w-4 text-amber-400" />
              <div>
                <p className="text-sm text-slate-100">{n.message ?? n.notificationType}</p>
                <p className="mt-1 text-xs text-slate-500">
                  User #{n.userId} · {n.status} · {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {actionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleModalSubmit(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">
              {actionTarget.mode === "resolve"
                ? `Resolve Alert #${actionTarget.alert.alertId}`
                : actionTarget.mode === "reopen"
                  ? `Reopen Alert #${actionTarget.alert.alertId}`
                  : `Assign Alert #${actionTarget.alert.alertId}`}
            </h2>

            {actionTarget.mode === "assign" ? (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Assignee User ID
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  placeholder="e.g. 4"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  {actionTarget.mode === "resolve" ? "Resolution Note" : "Reopen Reason"}
                </label>
                <textarea
                  rows={3}
                  value={actionText}
                  onChange={(e) => setActionText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  placeholder="Enter details..."
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId !== null}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
