import { api } from "@/lib/api";

export type OrderReviewDecision = "DISPENSED" | "FAILED";

export interface ReviewQueueItem {
    orderId: number;
    status: "UNCERTAIN" | "FAILED";
    deviceId: string;
    slotNumber: number;
    productName: string;
    amount: number;
    currency: string;
    failureReason: string | null;
    reviewNote: string | null;
    createdAt: string;
}

export interface OrderReviewResult {
    orderId: number;
    status: string;
    note: string | null;
}

export interface RefundRecord {
    id: number;
    brandId: number;
    orderId: number;
    paymentId: number;
    refundReference: string;
    requestKey: string;
    provider: string;
    amount: number;
    currency: string;
    status: string;
    reason: string;
    requestedBy: number | null;
    attempt: number;
    providerReference: string | null;
    resultCode: string | null;
    createdAt: string;
    completedAt: string | null;
}

export interface ReviewRefundOutcome {
    orderId: number;
    orderStatus: string;
    refundReference: string | null;
    refundStatus: string;
}

export const getReviewQueue = () =>
    api<ReviewQueueItem[]>("/api/review/orders");

export const reviewUncertainOrder = (
    orderId: number,
    body: { decision: OrderReviewDecision; note: string; evidence: string },
) =>
    api<OrderReviewResult>(`/api/orders/${orderId}/review`, {
        method: "POST",
        body: JSON.stringify(body),
    });

export const resolveUncertainOrder = (
    orderId: number,
    body: { outcome: OrderReviewDecision; note: string },
) =>
    api<{ orderId: number; status: string; reviewNote: string }>(
        `/api/review/orders/${orderId}/resolve`,
        {
            method: "POST",
            body: JSON.stringify(body),
        },
    );

export const requestFailedOrderRefund = (
    orderId: number,
    body: { requestKey: string; reason: string },
) =>
    api<RefundRecord>(`/api/orders/${orderId}/refunds`, {
        method: "POST",
        body: JSON.stringify(body),
    });

export const getRefunds = () => api<RefundRecord[]>("/api/refunds");

export const getRefund = (id: number) =>
    api<RefundRecord>(`/api/refunds/${id}`);

export const retryRefund = (id: number) =>
    api<RefundRecord>(`/api/refunds/${id}/retry`, {
        method: "POST",
    });

export const decideReviewRefund = (
    orderId: number,
    reason: string,
) =>
    api<ReviewRefundOutcome>(`/api/review/orders/${orderId}/refund`, {
        method: "POST",
        body: JSON.stringify({ reason }),
    });
