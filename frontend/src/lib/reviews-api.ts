import { apiGet, apiPost } from "@/lib/api";

export type ReviewDecision = "DISPENSED" | "FAILED";
export type RefundStatus = "PENDING" | "SUCCEEDED" | "FAILED";

export interface ReviewQueueItem {
  orderId: number;
  brandId: number;
  machineId: number;
  slotId: number;
  productId: number;
  status: string;
  priceSnapshot: number;
  currency: string;
  paymentRef: string;
  failureReason: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewId: number | null;
  reviewDecision: ReviewDecision | null;
  reviewEvidence: string | null;
  reviewedAt: string | null;
  refundId: number | null;
  refundStatus: RefundStatus | null;
}

export interface ResolveReviewPayload {
  decision: ReviewDecision;
  evidence: string;
  note: string;
}

export interface RefundDispatchItem {
  id: number;
  refundId: number;
  attempt: number;
  status: string;
  deliveredAt: string | null;
}

export interface RefundItem {
  id: number;
  brandId: number;
  orderId: number;
  paymentId: number;
  refundReference: string;
  requestKey: string;
  provider: string;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason: string;
  requestedBy: number;
  attempt: number;
  providerReference: string | null;
  resultCode: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  dispatches: RefundDispatchItem[];
}

export interface CreateRefundPayload {
  requestKey?: string;
  provider?: string;
  reason: string;
}

export interface SimulateRefundPayload {
  outcome?: "SUCCEEDED" | "FAILED";
  resultCode?: string;
}

export function getReviewQueue(signal?: AbortSignal): Promise<ReviewQueueItem[]> {
  return apiGet<ReviewQueueItem[]>("/api/review/orders", { signal });
}

export function resolveUncertainOrder(
  orderId: number,
  payload: ResolveReviewPayload
): Promise<ReviewQueueItem> {
  return apiPost<ReviewQueueItem>(`/api/orders/${orderId}/review`, payload);
}

export function listRefunds(signal?: AbortSignal): Promise<RefundItem[]> {
  return apiGet<RefundItem[]>("/api/refunds", { signal });
}

export function requestOrderRefund(
  orderId: number,
  payload: CreateRefundPayload
): Promise<RefundItem> {
  return apiPost<RefundItem>(`/api/orders/${orderId}/refunds`, payload);
}

export function retryRefund(refundId: number): Promise<RefundItem> {
  return apiPost<RefundItem>(`/api/refunds/${refundId}/retry`);
}

export function simulateRefundOutcome(
  refundId: number,
  payload: SimulateRefundPayload
): Promise<RefundItem> {
  return apiPost<RefundItem>(`/api/dev/refunds/${refundId}/simulate`, payload);
}
