import { api } from "@/lib/api";

export type AlertApiStatus = "OPEN" | "ACKNOWLEDGED" | "ASSIGNED" | "RESOLVED";
export type AlertApiSeverity = "INFO" | "WARNING" | "CRITICAL";

export interface AlertResponse {
    id: number;
    alertType: string;
    status: AlertApiStatus;
    bottleId: number | null;
    machineId: number;
    slotId: number | null;
    remainingQuantityMl: number | null;
    thresholdMl: number | null;
    message: string;
    createdAt: string;
    resolvedAt: string | null;
    severity: AlertApiSeverity;
    conditionActive: boolean;
    acknowledgedBy: number | null;
    acknowledgedAt: string | null;
    assignedTo: number | null;
    resolvedBy: number | null;
    resolution: string | null;
    reopenedBy: number | null;
    reopenedAt: string | null;
    reopenCount: number;
    maintenanceTicketId: number | null;
}

export function getAlerts(activeOnly = false): Promise<AlertResponse[]> {
    return api<AlertResponse[]>(
        `/api/alerts?activeOnly=${String(activeOnly)}`,
    );
}

export function acknowledgeAlert(id: number): Promise<AlertResponse> {
    return api<AlertResponse>(`/api/alerts/${id}/acknowledge`, {
        method: "PATCH",
    });
}

export function assignAlert(id: number, assigneeId: number): Promise<AlertResponse> {
    return api<AlertResponse>(`/api/alerts/${id}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ assigneeId }),
    });
}

export function resolveAlert(id: number, reason: string): Promise<AlertResponse> {
    return api<AlertResponse>(`/api/alerts/${id}/resolve`, {
        method: "PATCH",
        body: JSON.stringify({ reason }),
    });
}

export function reopenAlert(id: number, reason: string): Promise<AlertResponse> {
    return api<AlertResponse>(`/api/alerts/${id}/reopen`, {
        method: "PATCH",
        body: JSON.stringify({ reason }),
    });
}
