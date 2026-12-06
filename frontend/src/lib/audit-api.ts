import { apiGet } from "@/lib/api";

export type AuditSeverity = "INFO" | "WARNING" | "CRITICAL";

export interface AuditLogItem {
  id: number;
  actorId: number | null;
  actorIdentifier: string;
  brandId: number | null;
  action: string;
  targetType: string;
  targetId: number | null;
  machineId: number | null;
  occurredAt: string;
  source: string;
  severity: AuditSeverity | string;
  beforeValues: string | null;
  afterValues: string | null;
  reason: string | null;
}

export interface AuditLogFilter {
  brandId?: number;
  action?: string;
  targetType?: string;
  targetId?: number;
  machineId?: number;
  actorId?: number;
  from?: string;
  to?: string;
  limit?: number;
}

export function searchAuditLogs(
  filter: AuditLogFilter = {},
  signal?: AbortSignal
): Promise<AuditLogItem[]> {
  const search = new URLSearchParams();
  if (filter.brandId !== undefined) search.set("brandId", String(filter.brandId));
  if (filter.action) search.set("action", filter.action.trim());
  if (filter.targetType) search.set("targetType", filter.targetType.trim());
  if (filter.targetId !== undefined) search.set("targetId", String(filter.targetId));
  if (filter.machineId !== undefined) search.set("machineId", String(filter.machineId));
  if (filter.actorId !== undefined) search.set("actorId", String(filter.actorId));
  if (filter.from) search.set("from", filter.from);
  if (filter.to) search.set("to", filter.to);
  if (filter.limit !== undefined) search.set("limit", String(filter.limit));

  const qs = search.toString();
  return apiGet<AuditLogItem[]>(`/api/audit-logs${qs ? `?${qs}` : ""}`, {
    signal,
  });
}
