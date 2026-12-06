"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  Play,
  Plus,
  RefreshCw,
  UserCheck,
  Wrench,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  assignTicket,
  closeTicket,
  createTicket,
  listTickets,
  listTicketTasks,
  recordRepair,
  startTicket,
  triggerDiagnosticTest,
  updateTaskStatus,
  type TaskResponse,
  type TicketResponse,
} from "@/lib/maintenance-api";

type TicketActionMode = "assign" | "repair" | "test" | "close";

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error occurred.";
}

function ticketStatusBadge(status: string): string {
  switch (status.toUpperCase()) {
    case "OPEN":
      return "border-rose-500/40 bg-rose-950/50 text-rose-300";
    case "ASSIGNED":
      return "border-indigo-500/40 bg-indigo-950/50 text-indigo-300";
    case "IN_PROGRESS":
      return "border-amber-500/40 bg-amber-950/50 text-amber-300";
    case "REPAIRED":
    case "TESTING":
      return "border-sky-500/40 bg-sky-950/50 text-sky-300";
    case "CLOSED":
      return "border-emerald-500/40 bg-emerald-950/50 text-emerald-300";
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

export default function MaintenancePage() {
  const [tickets, setTickets] = useState<TicketResponse[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [tasks, setTasks] = useState<TaskResponse[]>([]);
  const [tasksLoading, setTasksLoading] = useState<boolean>(false);

  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [newMachineId, setNewMachineId] = useState<string>("");
  const [newTitle, setNewTitle] = useState<string>("");
  const [newPriority, setNewPriority] = useState<string>("NORMAL");
  const [newSeverity, setNewSeverity] = useState<string>("WARNING");
  const [newDescription, setNewDescription] = useState<string>("");

  const [actionModal, setActionModal] = useState<{
    ticket: TicketResponse;
    mode: TicketActionMode;
  } | null>(null);
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [repairResult, setRepairResult] = useState<string>("");
  const [correctiveAction, setCorrectiveAction] = useState<string>("");
  const [testSlotId, setTestSlotId] = useState<string>("");
  const [closeNote, setCloseNote] = useState<string>("");

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listTickets({ status: statusFilter || undefined });
      setTickets(list);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const loadTasks = useCallback(async (ticketId: number) => {
    setSelectedTicketId(ticketId);
    setTasksLoading(true);
    try {
      const list = await listTicketTasks(ticketId);
      setTasks(list);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setTasksLoading(false);
    }
  }, []);

  async function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusyId(-1);
    setError(null);
    try {
      await createTicket({
        machineId: Number.parseInt(newMachineId, 10),
        title: newTitle.trim(),
        priority: newPriority,
        severity: newSeverity,
        description: newDescription.trim() || undefined,
      });
      setShowCreate(false);
      setNewMachineId("");
      setNewTitle("");
      setNewDescription("");
      await loadTickets();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleStart(ticketId: number) {
    setBusyId(ticketId);
    setError(null);
    try {
      await startTicket(ticketId);
      await loadTickets();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleActionSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!actionModal) return;
    const ticketId = actionModal.ticket.ticketId;
    setBusyId(ticketId);
    setError(null);
    try {
      if (actionModal.mode === "assign") {
        await assignTicket(ticketId, Number.parseInt(assigneeId, 10));
      } else if (actionModal.mode === "repair") {
        await recordRepair(ticketId, {
          repairResult: repairResult.trim(),
          correctiveAction: correctiveAction.trim() || undefined,
        });
      } else if (actionModal.mode === "test") {
        const parsedSlot = testSlotId ? Number.parseInt(testSlotId, 10) : undefined;
        await triggerDiagnosticTest(ticketId, parsedSlot);
      } else {
        await closeTicket(ticketId, closeNote.trim() || undefined);
      }
      setActionModal(null);
      setAssigneeId("");
      setRepairResult("");
      setCorrectiveAction("");
      setTestSlotId("");
      setCloseNote("");
      await loadTickets();
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleTask(task: TaskResponse) {
    const nextStatus = task.status === "COMPLETED" ? "PENDING" : "COMPLETED";
    try {
      await updateTaskStatus(task.ticketId, task.taskId, { status: nextStatus });
      await loadTasks(task.ticketId);
    } catch (err) {
      setError(formatError(err));
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S11 · Technician Workflow
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Maintenance Tickets &amp; Diagnostics
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage repair lifecycle from assignment through diagnostic spray verification and closure.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="REPAIRED">REPAIRED</option>
            <option value="TESTING">TESTING</option>
            <option value="CLOSED">CLOSED</option>
          </select>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            New Ticket
          </button>
          <button
            type="button"
            onClick={() => void loadTickets()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </header>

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
          Loading maintenance tickets...
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
          No maintenance tickets match the current filter.
        </div>
      ) : (
        <div className="space-y-4">
          {tickets.map((ticket) => (
            <div
              key={ticket.ticketId}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">#{ticket.ticketId}</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${ticketStatusBadge(
                        ticket.status
                      )}`}
                    >
                      {ticket.status}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                      {ticket.priority}
                    </span>
                    <span className="text-xs text-slate-400">
                      Machine #{ticket.machineId}
                      {ticket.assignedTo ? ` · Tech #${ticket.assignedTo}` : " · Unassigned"}
                      {ticket.testCommandId ? ` · Test Cmd #${ticket.testCommandId}` : ""}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-100">{ticket.title}</h2>
                  {ticket.description && (
                    <p className="text-xs text-slate-400">{ticket.description}</p>
                  )}
                  {ticket.repairResult && (
                    <p className="text-xs text-emerald-300">
                      Repair Result: {ticket.repairResult}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void loadTasks(ticket.ticketId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Checklist
                  </button>

                  {ticket.status !== "CLOSED" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === ticket.ticketId}
                        onClick={() => {
                          setActionModal({ ticket, mode: "assign" });
                          setAssigneeId(ticket.assignedTo ? String(ticket.assignedTo) : "");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Assign
                      </button>

                      {(ticket.status === "OPEN" || ticket.status === "ASSIGNED") && (
                        <button
                          type="button"
                          disabled={busyId === ticket.ticketId}
                          onClick={() => void handleStart(ticket.ticketId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Start
                        </button>
                      )}

                      {(ticket.status === "IN_PROGRESS" ||
                        ticket.status === "REPAIRED" ||
                        ticket.status === "TESTING") && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === ticket.ticketId}
                            onClick={() => {
                              setActionModal({ ticket, mode: "repair" });
                              setRepairResult(ticket.repairResult ?? "");
                              setCorrectiveAction(ticket.correctiveAction ?? "");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            Record Repair
                          </button>

                          <button
                            type="button"
                            disabled={busyId === ticket.ticketId}
                            onClick={() => {
                              setActionModal({ ticket, mode: "test" });
                              setTestSlotId("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/10 px-2.5 py-1.5 text-xs font-semibold text-purple-300 hover:bg-purple-500/20 disabled:opacity-50"
                          >
                            <FlaskConical className="h-3.5 w-3.5" />
                            Diagnostic Test
                          </button>

                          <button
                            type="button"
                            disabled={busyId === ticket.ticketId}
                            onClick={() => {
                              setActionModal({ ticket, mode: "close" });
                              setCloseNote("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Close
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {selectedTicketId === ticket.ticketId && (
                <div className="mt-4 border-t border-slate-800 pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Checklist Tasks
                  </p>
                  {tasksLoading ? (
                    <p className="mt-2 text-xs text-slate-500">Loading tasks...</p>
                  ) : tasks.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No tasks on this ticket.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {tasks.map((task) => (
                        <li
                          key={task.taskId}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                        >
                          <label className="flex cursor-pointer items-center gap-2 text-slate-200">
                            <input
                              type="checkbox"
                              checked={task.status === "COMPLETED"}
                              onChange={() => void handleToggleTask(task)}
                              className="h-4 w-4 rounded border-slate-700 bg-slate-900"
                            />
                            <span
                              className={
                                task.status === "COMPLETED" ? "text-slate-500 line-through" : ""
                              }
                            >
                              {task.sortOrder}. {task.taskName}
                            </span>
                          </label>
                          <span className="font-mono text-[11px] text-slate-400">
                            {task.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">Create Maintenance Ticket</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300">Machine ID</label>
              <input
                type="number"
                required
                min={1}
                value={newMachineId}
                onChange={(e) => setNewMachineId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Title</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Nozzle calibration / actuator inspection"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                >
                  <option value="LOW">LOW</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Severity</label>
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                >
                  <option value="INFO">INFO</option>
                  <option value="WARNING">WARNING</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Description</label>
              <textarea
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId !== null}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                Create Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleActionSubmit(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-xl"
          >
            <h2 className="text-lg font-semibold text-slate-100">
              {actionModal.mode === "assign"
                ? `Assign Ticket #${actionModal.ticket.ticketId}`
                : actionModal.mode === "repair"
                  ? `Record Repair for #${actionModal.ticket.ticketId}`
                  : actionModal.mode === "test"
                    ? `Diagnostic Spray Test (#${actionModal.ticket.ticketId})`
                    : `Close Ticket #${actionModal.ticket.ticketId}`}
            </h2>

            {actionModal.mode === "assign" && (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Technician User ID
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            )}

            {actionModal.mode === "repair" && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Repair Result (required)
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={repairResult}
                    onChange={(e) => setRepairResult(e.target.value)}
                    placeholder="Describe repair outcome..."
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Corrective Action (optional)
                  </label>
                  <input
                    type="text"
                    value={correctiveAction}
                    onChange={(e) => setCorrectiveAction(e.target.value)}
                    placeholder="Replaced nozzle seal"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              </>
            )}

            {actionModal.mode === "test" && (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Slot ID (optional — defaults to first machine slot)
                </label>
                <input
                  type="number"
                  min={1}
                  value={testSlotId}
                  onChange={(e) => setTestSlotId(e.target.value)}
                  placeholder="Leave blank for default slot"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            )}

            {actionModal.mode === "close" && (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Closure Note (optional)
                </label>
                <textarea
                  rows={3}
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="Machine verified and returned to service"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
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
