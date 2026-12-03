import { api } from "@/lib/api";

export type TicketStatus =
    | "OPEN"
    | "ASSIGNED"
    | "IN_PROGRESS"
    | "REPAIRED"
    | "TESTING"
    | "CLOSED";

export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "CRITICAL";

export type MaintenanceCategory =
    | "REPAIR"
    | "INSPECTION"
    | "REFILL"
    | "LEAK"
    | "DISPENSING"
    | "OFFLINE"
    | "OTHER";

export interface TicketResponse {
    id: number;
    brandId: number;
    machineId: number;
    title: string;
    description: string | null;
    category: MaintenanceCategory;
    priority: TicketPriority;
    severity: string;
    status: TicketStatus;
    assignedTo: number | null;
    dueAt: string | null;
    createdBy: number | null;
    createdAt: string;
    startedAt: string | null;
    repairResult: string | null;
    repairedAt: string | null;
    repairedBy: number | null;
    testCommandId: number | null;
    testStatus: string | null;
    testPassed: boolean;
    closedAt: string | null;
    closedBy: number | null;
}

export interface CreateTicketRequest {
    machineId: number;
    title: string;
    description: string;
    category: MaintenanceCategory;
    priority: TicketPriority;
    dueAt: string | null;
    assigneeId: number | null;
}

export const getTickets = () => api<TicketResponse[]>("/api/maintenance/tickets");

export const getTicket = (id: number) =>
    api<TicketResponse>(`/api/maintenance/tickets/${id}`);

export const createTicket = (request: CreateTicketRequest) =>
    api<TicketResponse>("/api/maintenance/tickets", {
        method: "POST",
        body: JSON.stringify(request),
    });

export const assignTicket = (id: number, assigneeId: number) =>
    api<TicketResponse>(`/api/maintenance/tickets/${id}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ assigneeId }),
    });

export const startTicket = (id: number) =>
    api<TicketResponse>(`/api/maintenance/tickets/${id}/start`, {
        method: "POST",
    });

export const recordTicketRepair = (id: number, repairResult: string) =>
    api<TicketResponse>(`/api/maintenance/tickets/${id}/repair`, {
        method: "PATCH",
        body: JSON.stringify({ repairResult }),
    });

export const requestTicketTest = (id: number, slotId: number) =>
    api<TicketResponse>(`/api/maintenance/tickets/${id}/test`, {
        method: "POST",
        body: JSON.stringify({ slotId }),
    });

export const closeTicket = (id: number) =>
    api<TicketResponse>(`/api/maintenance/tickets/${id}/close`, {
        method: "POST",
    });
