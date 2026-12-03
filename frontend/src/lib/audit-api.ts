import { api } from "@/lib/api";

export interface AuditEntry {
    id: number;
    actorId: number | null;
    actorIdentifier: string;
    brandId: number | null;
    action: string;
    targetType: string | null;
    targetId: number | null;
    machineId: number | null;
    occurredAt: string;
    source: string;
    severity: "INFO" | "WARNING" | "CRITICAL";
    beforeValues: unknown;
    afterValues: unknown;
    reason: string | null;
}

export interface AuditPage {
    content: AuditEntry[];
    totalElements: number;
    page: number;
    size: number;
}

export interface AuditFilters {
    page?: number;
    size?: number;
    action?: string;
    targetType?: string;
    severity?: AuditEntry["severity"];
    from?: string;
    to?: string;
}

export function getAuditLogs(filters: AuditFilters = {}): Promise<AuditPage> {
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== "") query.set(key, String(value));
    });
    const suffix = query.size ? `?${query.toString()}` : "";
    return api<AuditPage>(`/api/audit-logs${suffix}`);
}
