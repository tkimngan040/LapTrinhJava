import { apiGet, apiPatch } from "@/lib/api";

export interface AlertResponse {
  alertId: number;
  brandId: number;
  machineId: number;
  incidentId: number | null;
  assignedTo: number | null;
  alertType: string;
  severity: string;
  status: string;
  message: string | null;
  createdAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  slotId: number | null;
  bottleId: number | null;
  remainingQuantityMl: number | null;
  thresholdMl: number | null;
  incidentKey: string;
  conditionActive: boolean;
  acknowledgedBy: number | null;
  resolvedBy: number | null;
  resolution: string | null;
  reopenedBy: number | null;
  reopenedAt: string | null;
  reopenCount: number;
  maintenanceTicketId: number | null;
}

export interface IncidentResponse {
  incidentId: number;
  brandId: number;
  orderId: number | null;
  machineId: number;
  assignedUserId: number | null;
  incidentType: string;
  severity: string;
  status: string;
  description: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface NotificationResponse {
  notificationId: number;
  brandId: number;
  userId: number;
  alertId: number | null;
  notificationType: string;
  message: string | null;
  status: string;
  createdAt: string;
  readAt: string | null;
}

export interface AlertActionPayload {
  note?: string;
  assignedTo?: number;
  resolution?: string;
  reason?: string;
}

export function listAlerts(params?: {
  status?: string;
  severity?: string;
  alertType?: string;
  machineId?: number;
}): Promise<AlertResponse[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.severity) query.set("severity", params.severity);
  if (params?.alertType) query.set("alertType", params.alertType);
  if (params?.machineId !== undefined) query.set("machineId", String(params.machineId));
  const qs = query.toString();
  return apiGet<AlertResponse[]>(`/api/alerts${qs ? `?${qs}` : ""}`);
}

export function acknowledgeAlert(
  alertId: number,
  payload?: AlertActionPayload
): Promise<AlertResponse> {
  return apiPatch<AlertResponse>(`/api/alerts/${alertId}/acknowledge`, payload ?? {});
}

export function assignAlert(alertId: number, assignedTo: number): Promise<AlertResponse> {
  return apiPatch<AlertResponse>(`/api/alerts/${alertId}/assign`, { assignedTo });
}

export function resolveAlert(
  alertId: number,
  resolution?: string
): Promise<AlertResponse> {
  return apiPatch<AlertResponse>(`/api/alerts/${alertId}/resolve`, { resolution });
}

export function reopenAlert(alertId: number, reason?: string): Promise<AlertResponse> {
  return apiPatch<AlertResponse>(`/api/alerts/${alertId}/reopen`, { reason });
}

export function listIncidents(): Promise<IncidentResponse[]> {
  return apiGet<IncidentResponse[]>("/api/alerts/incidents");
}

export function listNotifications(): Promise<NotificationResponse[]> {
  return apiGet<NotificationResponse[]>("/api/alerts/notifications");
}
