import { apiGet } from "@/lib/api";
import type { OrderResponse, PaymentResponse } from "@/lib/kiosk-api";
import type { OrderStatus } from "@/lib/types";

export interface DispenseCommandResponse {
  commandId: number;
  brandId: number | null;
  orderId: number | null;
  machineId: number | null;
  slotId: number;
  commandReference: string;
  idempotencyKey: string;
  status: string;
  purpose: string;
  doseMl: number;
  sprayDurationMs: number;
  expiresAt: string;
  issuedAt: string | null;
  acknowledgedAt: string | null;
  completedAt: string | null;
  resultCode: string | null;
  failureReason: string | null;
  inventoryApplied: boolean;
  createdAt: string;
}

export interface OrderStatusEventResponse {
  id: number;
  orderId: number;
  previousStatus: OrderStatus | null;
  status: OrderStatus;
  occurredAt: string;
}

export interface OrderDetailResponse {
  order: OrderResponse;
  payments: PaymentResponse[];
  commands: DispenseCommandResponse[];
  events: OrderStatusEventResponse[];
}

export function listOrders(
  status?: OrderStatus | "ALL",
  signal?: AbortSignal
): Promise<OrderResponse[]> {
  const query =
    status && status !== "ALL"
      ? `?status=${encodeURIComponent(status)}`
      : "";
  return apiGet<OrderResponse[]>(`/api/orders${query}`, { signal });
}

export function getOrderDetail(
  orderId: number,
  signal?: AbortSignal
): Promise<OrderDetailResponse> {
  return apiGet<OrderDetailResponse>(`/api/orders/${orderId}`, { signal });
}

export function getOrderEvents(
  orderId: number,
  signal?: AbortSignal
): Promise<OrderStatusEventResponse[]> {
  return apiGet<OrderStatusEventResponse[]>(`/api/orders/${orderId}/events`, {
    signal,
  });
}
