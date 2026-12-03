"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Play,
    Plus,
    RefreshCw,
    Search,
    Wrench,
    X,
} from "lucide-react";
import styles from "./maintenance.module.css";
import { getMachines, getMachineSlots, MachineResponse, MachineSlotResponse } from "@/lib/machines-api";
import {
    assignTicket,
    closeTicket,
    createTicket,
    getTickets,
    MaintenanceCategory,
    recordTicketRepair,
    requestTicketTest,
    startTicket,
    TicketPriority,
    TicketResponse,
    TicketStatus,
} from "@/lib/maintenance-api";
import { normalizeRole } from "@/lib/rbac";

const CATEGORIES: MaintenanceCategory[] = [
    "REPAIR",
    "INSPECTION",
    "REFILL",
    "LEAK",
    "DISPENSING",
    "OFFLINE",
    "OTHER",
];
const PRIORITIES: TicketPriority[] = ["LOW", "NORMAL", "HIGH", "CRITICAL"];

interface SessionUser {
    id?: number;
    userId?: number;
    roleCode?: string;
    role?: string;
    roles?: string[];
    fullName?: string;
    name?: string;
}

function readSessionUser(): SessionUser | null {
    try {
        const raw =
            sessionStorage.getItem("scentstation-user") ||
            localStorage.getItem("scentstation-user");
        return raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch {
        return null;
    }
}

function dateLabel(value: string | null) {
    return value ? new Date(value).toLocaleString() : "—";
}

function roleName(user: SessionUser | null) {
    return normalizeRole(user?.roleCode || user?.role || user?.roles?.[0] || "");
}

function isSupervisor(role: string) {
    return ["PSA", "BA", "OM"].includes(role);
}

export default function MaintenancePage() {
    const [tickets, setTickets] = useState<TicketResponse[]>([]);
    const [machines, setMachines] = useState<MachineResponse[]>([]);
    const [slots, setSlots] = useState<MachineSlotResponse[]>([]);
    const [role, setRole] = useState("");
    const [userId, setUserId] = useState<number | null>(null);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [filter, setFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | TicketStatus>("ALL");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [machineLoading, setMachineLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [createOpen, setCreateOpen] = useState(false);
    const [repairText, setRepairText] = useState("");
    const [assignId, setAssignId] = useState("");

    const supervisor = isSupervisor(role);
    const canAccess = ["PSA", "BA", "OM", "TE"].includes(role);
    const selectedTicket = tickets.find((ticket) => ticket.id === selectedId) ?? null;
    const selectedTicketMachineId = selectedTicket?.machineId;
    const selectedTicketKey = selectedTicket?.id;
    const canActOnSelectedTicket =
        supervisor || selectedTicket?.assignedTo === userId;
    const machineMap = useMemo(
        () => new Map(machines.map((machine) => [machine.id, machine])),
        [machines],
    );

    const loadTickets = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            setTickets(await getTickets());
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Unable to load maintenance tickets.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const user = readSessionUser();
        setRole(roleName(user));
        const id = user?.id ?? user?.userId;
        setUserId(typeof id === "number" ? id : null);
        void loadTickets();
        getMachines()
            .then(setMachines)
            .catch((loadError: unknown) => {
                setError((current) =>
                    current ||
                    (loadError instanceof Error ? loadError.message : "Unable to load machines."),
                );
            });
    }, [loadTickets]);

    useEffect(() => {
        if (selectedTicketMachineId === undefined) {
            setSlots([]);
            return;
        }
        let cancelled = false;
        setMachineLoading(true);
        getMachineSlots(selectedTicketMachineId)
            .then((result) => {
                if (!cancelled) setSlots(result);
            })
            .catch((loadError: unknown) => {
                if (!cancelled) {
                    setSlots([]);
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : "Unable to load ticket machine slots.",
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setMachineLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [selectedTicketMachineId, selectedTicketKey]);

    const runAction = async (
        action: () => Promise<TicketResponse>,
        success: string,
    ) => {
        setSaving(true);
        setError("");
        setNotice("");
        try {
            const updated = await action();
            setTickets((current) => {
                const exists = current.some((ticket) => ticket.id === updated.id);
                return exists
                    ? current.map((ticket) => (ticket.id === updated.id ? updated : ticket))
                    : [updated, ...current];
            });
            setNotice(success);
        } catch (actionError) {
            setError(actionError instanceof Error ? actionError.message : "Maintenance action failed.");
        } finally {
            setSaving(false);
        }
    };

    const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const dueValue = String(data.get("dueAt") || "");
        setSaving(true);
        setError("");
        try {
            const created = await createTicket({
                machineId: Number(data.get("machineId")),
                title: String(data.get("title")).trim(),
                description: String(data.get("description")).trim(),
                category: String(data.get("category")) as MaintenanceCategory,
                priority: String(data.get("priority")) as TicketPriority,
                dueAt: dueValue ? new Date(dueValue).toISOString() : null,
                assigneeId: data.get("assigneeId")
                    ? Number(data.get("assigneeId"))
                    : null,
            });
            setTickets((current) => [created, ...current]);
            setSelectedId(created.id);
            setCreateOpen(false);
            setNotice(`Ticket #${created.id} created.`);
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Unable to create ticket.");
        } finally {
            setSaving(false);
        }
    };

    const submitRepair = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selectedTicket || !repairText.trim()) return;
        void runAction(
            () => recordTicketRepair(selectedTicket.id, repairText.trim()),
            `Repair result saved for ticket #${selectedTicket.id}.`,
        ).then(() => setRepairText(""));
    };

    const submitAssign = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selectedTicket || !Number.isSafeInteger(Number(assignId)) || Number(assignId) <= 0) {
            setError("Enter a valid technician user ID.");
            return;
        }
        void runAction(
            () => assignTicket(selectedTicket.id, Number(assignId)),
            `Ticket #${selectedTicket.id} assigned.`,
        );
    };

    const filteredTickets = tickets.filter((ticket) => {
        const machine = machineMap.get(ticket.machineId);
        const query = filter.toLowerCase();
        const matchesText =
            !query ||
            String(ticket.id).includes(query) ||
            ticket.title.toLowerCase().includes(query) ||
            ticket.category.toLowerCase().includes(query) ||
            (machine?.deviceIdentity || "").toLowerCase().includes(query);
        return matchesText && (statusFilter === "ALL" || ticket.status === statusFilter);
    });

    const closeCurrentTicket = () => {
        if (!selectedTicket) return;
        void runAction(
            () => closeTicket(selectedTicket.id),
            `Ticket #${selectedTicket.id} closed.`,
        );
    };

    return (
        <main className={styles.container}>
            <section className={styles.heroBannerCard}>
                <header className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Maintenance tickets</h1>
                        <p className={styles.scopeBadge}>
                            Live tickets from the maintenance API · {role || "Unknown role"}
                        </p>
                    </div>
                    <div className={styles.headerActions}>
                        <button
                            className={styles.secondaryGoldBtn}
                            onClick={() => void loadTickets()}
                            disabled={loading || saving}
                        >
                            <RefreshCw size={14} /> Refresh
                        </button>
                        {canAccess && (
                            <button
                                className={styles.primaryGoldBtn}
                                onClick={() => setCreateOpen(true)}
                                disabled={saving || machines.length === 0}
                            >
                                <Plus size={14} /> Create ticket
                            </button>
                        )}
                    </div>
                </header>
                {error && <p role="alert">{error}</p>}
                {notice && <p role="status">{notice}</p>}
                {!canAccess && (
                    <p role="alert">This page requires a maintenance role (PSA, BA, OM, or TE).</p>
                )}
                <div className={styles.kpiGrid6}>
                    {(["OPEN", "ASSIGNED", "IN_PROGRESS", "REPAIRED", "TESTING", "CLOSED"] as const).map((status) => (
                        <button
                            type="button"
                            key={status}
                            className={styles.kpiCard}
                            onClick={() => setStatusFilter(statusFilter === status ? "ALL" : status)}
                        >
                            <span>{status.replaceAll("_", " ")}</span>
                            <strong>{tickets.filter((ticket) => ticket.status === status).length}</strong>
                        </button>
                    ))}
                </div>
                <p>
                    Preventive schedules, checklists, notes, attachments, and timeline entries are not
                    supplied by the current backend API and are not shown as persisted ticket data.
                </p>
            </section>

            <section className={styles.filterBar}>
                <div className={styles.searchWrapper}>
                    <Search className={styles.searchIcon} />
                    <input
                        className={styles.searchInput}
                        value={filter}
                        onChange={(event) => setFilter(event.target.value)}
                        placeholder="Search ticket, machine, or category"
                    />
                </div>
                <select
                    className={styles.selectInput}
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value as "ALL" | TicketStatus)}
                >
                    <option value="ALL">All statuses</option>
                    {(["OPEN", "ASSIGNED", "IN_PROGRESS", "REPAIRED", "TESTING", "CLOSED"] as const).map((status) => (
                        <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
                    ))}
                </select>
            </section>

            <section className={styles.tableCard}>
                <div className={styles.tableScrollContainer}>
                    <table className={styles.table}>
                        <thead className={styles.tableHead}>
                            <tr>
                                <th>ID</th><th>Title / machine</th><th>Category</th>
                                <th>Priority</th><th>Status</th><th>Assignee ID</th><th>Due</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td className={styles.tableCell} colSpan={7}>Loading tickets…</td></tr>
                            ) : filteredTickets.map((ticket) => (
                                <tr
                                    key={ticket.id}
                                    className={styles.tableRow}
                                    onClick={() => {
                                        setSelectedId(ticket.id);
                                        setRepairText(ticket.repairResult || "");
                                        setAssignId(ticket.assignedTo ? String(ticket.assignedTo) : "");
                                    }}
                                >
                                    <td className={styles.tableCell}>#{ticket.id}</td>
                                    <td className={styles.tableCell}>
                                        <strong>{ticket.title}</strong>
                                        <div>{machineMap.get(ticket.machineId)?.deviceIdentity || `Machine #${ticket.machineId}`}</div>
                                    </td>
                                    <td className={styles.tableCell}>{ticket.category}</td>
                                    <td className={styles.tableCell}>{ticket.priority}</td>
                                    <td className={styles.tableCell}>{ticket.status}</td>
                                    <td className={styles.tableCell}>{ticket.assignedTo ?? "Unassigned"}</td>
                                    <td className={styles.tableCell}>{dateLabel(ticket.dueAt)}</td>
                                </tr>
                            ))}
                            {!loading && filteredTickets.length === 0 && (
                                <tr><td className={styles.tableCell} colSpan={7}>No tickets returned by the API.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {selectedTicket && (
                <div className={styles.drawerOverlay} onClick={() => setSelectedId(null)}>
                    <section className={styles.drawerPanel} onClick={(event) => event.stopPropagation()}>
                        <header className={styles.drawerHeader}>
                            <div>
                                <strong>Ticket #{selectedTicket.id} · {selectedTicket.status}</strong>
                                <h2>{selectedTicket.title}</h2>
                                <p>
                                    {machineMap.get(selectedTicket.machineId)?.deviceIdentity || `Machine #${selectedTicket.machineId}`}
                                    {" · "}{selectedTicket.category} · {selectedTicket.priority}
                                </p>
                            </div>
                            <button className={styles.secondaryGoldBtn} onClick={() => setSelectedId(null)} aria-label="Close details">
                                <X size={16} />
                            </button>
                        </header>
                        <div className={styles.drawerBody}>
                            <div className={styles.glassCard}>
                                <p>{selectedTicket.description || "No description provided."}</p>
                                <p>Created: {dateLabel(selectedTicket.createdAt)}</p>
                                <p>Started: {dateLabel(selectedTicket.startedAt)}</p>
                                <p>Repair recorded: {dateLabel(selectedTicket.repairedAt)}</p>
                                <p>Diagnostic test: {selectedTicket.testStatus || "Not requested"} · {selectedTicket.testPassed ? "Passed" : "Not passed"}</p>
                                <p>Closed: {dateLabel(selectedTicket.closedAt)}</p>
                            </div>

                            {supervisor && selectedTicket.status !== "CLOSED" && (
                                <form className={styles.glassCard} onSubmit={submitAssign}>
                                    <h3>Assign technician</h3>
                                    <label>
                                        Technician user ID
                                        <input
                                            type="number"
                                            min="1"
                                            value={assignId}
                                            onChange={(event) => setAssignId(event.target.value)}
                                            required
                                        />
                                    </label>{" "}
                                    <button className={styles.secondaryGoldBtn} disabled={saving}>Assign ticket</button>
                                </form>
                            )}

                            {selectedTicket.status !== "CLOSED" && (
                                <div className={styles.glassCard}>
                                    {selectedTicket.status !== "IN_PROGRESS" && selectedTicket.status !== "REPAIRED" && selectedTicket.status !== "TESTING" && (
                                        <button
                                            className={styles.secondaryGoldBtn}
                                            disabled={saving || (!supervisor && selectedTicket.assignedTo !== userId)}
                                            onClick={() => void runAction(
                                                () => startTicket(selectedTicket.id),
                                                `Ticket #${selectedTicket.id} started.`,
                                            )}
                                        >
                                            <Play size={14} /> Start service
                                        </button>
                                    )}
                                    <form onSubmit={submitRepair}>
                                        <h3>Repair result</h3>
                                        <textarea
                                            value={repairText}
                                            onChange={(event) => setRepairText(event.target.value)}
                                            maxLength={1000}
                                            required
                                            rows={4}
                                            className={styles.searchInput}
                                            placeholder="Describe the repair performed"
                                        />
                                        <button
                                            className={styles.primaryGoldBtn}
                                            disabled={
                                                saving ||
                                                !selectedTicket.startedAt ||
                                                selectedTicket.testStatus === "ISSUED" ||
                                                selectedTicket.testStatus === "ACKNOWLEDGED" ||
                                                (!supervisor && selectedTicket.assignedTo !== userId)
                                            }
                                        >
                                            Save repair result
                                        </button>
                                    </form>
                                </div>
                            )}

                            {selectedTicket.repairedAt && selectedTicket.status !== "CLOSED" && (
                                <div className={styles.glassCard}>
                                    <h3>Post-repair diagnostic</h3>
                                    <p>
                                        This requests a real diagnostic dispense on the selected slot. Confirm
                                        the kiosk is safe and ready; the backend also checks machine state,
                                        connectivity, and active door/leak alerts.
                                    </p>
                                    <label>
                                        Machine slot
                                        <select
                                            className={styles.selectInput}
                                            id={`test-slot-${selectedTicket.id}`}
                                            disabled={machineLoading}
                                            defaultValue=""
                                        >
                                            <option value="">{machineLoading ? "Loading slots…" : "Select slot"}</option>
                                            {slots.map((slot) => (
                                                <option key={slot.id} value={slot.id}>
                                                    Slot {slot.slotNumber} · #{slot.id} · {slot.productName || "No product"}
                                                </option>
                                            ))}
                                        </select>
                                    </label>{" "}
                                    <button
                                        className={styles.secondaryGoldBtn}
                                        disabled={
                                            saving ||
                                            !selectedTicket.repairResult ||
                                            selectedTicket.testStatus === "ISSUED" ||
                                            selectedTicket.testStatus === "ACKNOWLEDGED"
                                        }
                                        onClick={() => {
                                            const field = document.getElementById(`test-slot-${selectedTicket.id}`) as HTMLSelectElement | null;
                                            const testSlotId = Number(field?.value);
                                            if (!Number.isSafeInteger(testSlotId) || testSlotId <= 0) {
                                                setError("Select a valid machine slot.");
                                                return;
                                            }
                                            if (!window.confirm("This sends a diagnostic dispense command to the kiosk. Continue only if it is safe to do so.")) return;
                                            void runAction(
                                                () => requestTicketTest(selectedTicket.id, testSlotId),
                                                `Diagnostic test requested for ticket #${selectedTicket.id}. Refresh after the device reports its result.`,
                                            );
                                        }}
                                    >
                                        <Wrench size={14} /> Request diagnostic test
                                    </button>{" "}
                                    <button
                                        className={styles.secondaryGoldBtn}
                                        disabled={saving}
                                        onClick={() => void loadTickets()}
                                    >
                                        Refresh test result
                                    </button>
                                    {selectedTicket.testPassed && (
                                        <p><CheckCircle2 size={14} /> Diagnostic test passed.</p>
                                    )}
                                    {selectedTicket.testStatus && !selectedTicket.testPassed && (
                                        <p><AlertTriangle size={14} /> Test status: {selectedTicket.testStatus}</p>
                                    )}
                                </div>
                            )}

                            {canActOnSelectedTicket && selectedTicket.status !== "CLOSED" && (
                                <button
                                    className={styles.primaryGoldBtn}
                                    disabled={saving || !selectedTicket.testPassed}
                                    onClick={closeCurrentTicket}
                                >
                                    <CheckCircle2 size={14} /> Close ticket
                                </button>
                            )}
                            <p>
                                Backend validation is authoritative: a successful test after the recorded
                                repair and cleared safety conditions are required to close the ticket.
                            </p>
                        </div>
                    </section>
                </div>
            )}

            {createOpen && (
                <div className={styles.modalOverlay} onClick={() => setCreateOpen(false)}>
                    <section className={styles.modalContent} onClick={(event) => event.stopPropagation()}>
                        <header className={styles.header}>
                            <h2>Create maintenance ticket</h2>
                            <button className={styles.secondaryGoldBtn} onClick={() => setCreateOpen(false)} aria-label="Close">
                                <X size={16} />
                            </button>
                        </header>
                        <form onSubmit={submitCreate}>
                            <label>
                                Machine
                                <select className={styles.selectInput} name="machineId" required defaultValue="">
                                    <option value="" disabled>Select machine</option>
                                    {machines.map((machine) => (
                                        <option key={machine.id} value={machine.id}>
                                            {machine.deviceIdentity} · {machine.locationName || "No location"}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label>Title <input name="title" maxLength={160} required /></label>
                            <label>
                                Category
                                <select className={styles.selectInput} name="category" defaultValue="REPAIR">
                                    {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                                </select>
                            </label>
                            <label>
                                Priority
                                <select className={styles.selectInput} name="priority" defaultValue="NORMAL">
                                    {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
                                </select>
                            </label>
                            <label>Description <textarea name="description" maxLength={1000} rows={3} /></label>
                            <label>Due date <input name="dueAt" type="datetime-local" /></label>
                            {supervisor && (
                                <label>
                                    Technician user ID (optional)
                                    <input name="assigneeId" type="number" min="1" />
                                </label>
                            )}
                            <button className={styles.primaryGoldBtn} disabled={saving || machines.length === 0}>
                                Create ticket
                            </button>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}
