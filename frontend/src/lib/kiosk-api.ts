import { apiGet, apiPost } from "@/lib/api";
import type { OrderStatus } from "@/lib/types";

export interface KioskSlotItem {
  slotId: number;
  slotNumber: number;
  status: string;
  available: boolean;
  productId: number | null;
  productName: string | null;
  description: string | null;
  imageUrl: string | null;
  fragranceNotes: string | null;
  price: number | null;
  currency: string;
  sprayDurationMs: number;
}

export interface KioskMenuResponse {
  machineId: number;
  deviceId: string;
  serialNumber: string;
  connectivityStatus: string;
  operatingStatus: string;
  acceptingOrders: boolean;
  slots: KioskSlotItem[];
}

export interface CreateOrderRequest {
  deviceId: string;
  slotId: number;
}

export interface OrderResponse {
  orderId: number;
  brandId: number;
  machineId: number;
  slotId: number;
  productId: number;
  status: OrderStatus;
  priceSnapshot: number;
  currency: string;
  paymentRef: string;
  qrPayload: string;
  expiresAt: string;
  failureReason: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface PaymentResponse {
  paymentId: number;
  brandId: number;
  orderId: number;
  providerReference: string;
  paymentMethod: string;
  amount: number;
  currency: string;
  status: string;
  paidAt: string | null;
  createdAt: string;
}

export function getKioskMenu(
  deviceId: string,
  signal?: AbortSignal
): Promise<KioskMenuResponse> {
  return apiGet<KioskMenuResponse>(
    `/api/kiosk/machines/${encodeURIComponent(deviceId)}/menu`,
    { skipAuth: true, signal }
  );
}

export function createKioskOrder(
  request: CreateOrderRequest
): Promise<OrderResponse> {
  return apiPost<OrderResponse>("/api/kiosk/orders", request, {
    skipAuth: true,
  });
}

export function getKioskOrderStatus(
  orderId: number,
  signal?: AbortSignal
): Promise<OrderResponse> {
  return apiGet<OrderResponse>(`/api/kiosk/orders/${orderId}/status`, {
    skipAuth: true,
    signal,
  });
}

export function cancelKioskOrder(orderId: number): Promise<OrderResponse> {
  return apiPost<OrderResponse>(
    `/api/kiosk/orders/${orderId}/cancel`,
    undefined,
    { skipAuth: true }
  );
}

export function simulateDevPayment(
  paymentRef: string,
  succeed = true
): Promise<PaymentResponse> {
  return apiPost<PaymentResponse>("/api/payments/dev/simulate", {
    paymentRef,
    succeed,
  });
}
