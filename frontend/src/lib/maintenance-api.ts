import { apiGet, apiPatch, apiPost } from "@/lib/api";

export interface TicketResponse {
  ticketId: number;
  brandId: number;
  machineId: number;
  alertId: number | null;
  assignedTo: number | null;
  category: string | null;
  priority: string;
  severity: string;
  status: string;
  title: string;
  description: string | null;
  correctiveAction: string | null;
  repairResult: string | null;
  createdBy: number | null;
  createdAt: string;
  dueAt: string | null;
  startedAt: string | null;
  repairedAt: string | null;
  repairedBy: number | null;
  testCommandId: number | null;
  completedAt: string | null;
  closedAt: string | null;
  closedBy: number | null;
  previousOperatingStatus: string;
}

export interface TaskResponse {
  taskId: number;
  brandId: number;
  ticketId: number;
  assignedUserId: number | null;
  sortOrder: number;
  taskName: string;
  taskResult: string | null;
  status: string;
  completedAt: string | null;
}

export interface CreateTicketRequest {
  machineId: number;
  alertId?: number;
  assignedTo?: number;
  title: string;
  category?: string;
  priority?: string;
  severity?: string;
  description?: string;
  dueAt?: string;
  tasks?: string[];
}

export interface UpdateTicketPayload {
  status?: string;
  assignedTo?: number;
  repairResult?: string;
  correctiveAction?: string;
  slotId?: number;
  note?: string;
}

export function listTickets(params?: {
  status?: string;
  machineId?: number;
  assignedTo?: number;
}): Promise<TicketResponse[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.machineId !== undefined) query.set("machineId", String(params.machineId));
  if (params?.assignedTo !== undefined) query.set("assignedTo", String(params.assignedTo));
  const qs = query.toString();
  return apiGet<TicketResponse[]>(`/api/maintenance/tickets${qs ? `?${qs}` : ""}`);
}

export function getTicket(ticketId: number): Promise<TicketResponse> {
  return apiGet<TicketResponse>(`/api/maintenance/tickets/${ticketId}`);
}

export function createTicket(payload: CreateTicketRequest): Promise<TicketResponse> {
  return apiPost<TicketResponse>("/api/maintenance/tickets", payload);
}

export function assignTicket(ticketId: number, assignedTo: number): Promise<TicketResponse> {
  return apiPatch<TicketResponse>(`/api/maintenance/tickets/${ticketId}/assign`, {
    assignedTo,
  });
}

export function startTicket(ticketId: number): Promise<TicketResponse> {
  return apiPost<TicketResponse>(`/api/maintenance/tickets/${ticketId}/start`, {});
}

export function recordRepair(
  ticketId: number,
  payload: { repairResult: string; correctiveAction?: string }
): Promise<TicketResponse> {
  return apiPatch<TicketResponse>(`/api/maintenance/tickets/${ticketId}/repair`, payload);
}

export function triggerDiagnosticTest(
  ticketId: number,
  slotId?: number
): Promise<TicketResponse> {
  return apiPost<TicketResponse>(`/api/maintenance/tickets/${ticketId}/test`, { slotId });
}

export function closeTicket(ticketId: number, note?: string): Promise<TicketResponse> {
  return apiPost<TicketResponse>(`/api/maintenance/tickets/${ticketId}/close`, { note });
}

export function updateTicketStatus(
  ticketId: number,
  payload: UpdateTicketPayload
): Promise<TicketResponse> {
  return apiPatch<TicketResponse>(`/api/maintenance/tickets/${ticketId}/status`, payload);
}

export function listTicketTasks(ticketId: number): Promise<TaskResponse[]> {
  return apiGet<TaskResponse[]>(`/api/maintenance/tickets/${ticketId}/tasks`);
}

export function updateTaskStatus(
  ticketId: number,
  taskId: number,
  payload: { status: string; note?: string }
): Promise<TaskResponse> {
  return apiPatch<TaskResponse>(
    `/api/maintenance/tickets/${ticketId}/tasks/${taskId}`,
    payload
  );
}
