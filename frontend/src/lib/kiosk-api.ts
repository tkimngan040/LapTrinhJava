import { api } from "@/lib/api";

export interface KioskSlot {
    slotNumber: number;
    productId: number | null;
    productName: string;
    notes: string | null;
    imageUrl: string | null;
    price: number;
    available: boolean;
}

export interface KioskMenu {
    deviceId: string;
    status: string;
    slots: KioskSlot[];
}

export interface KioskOrder {
    orderId: number;
    status: string;
    price: number;
    currency: string;
    qrContent: string;
    expiresAt: string;
    failureReason: string | null;
}

export async function getMachineMenu(deviceId: string): Promise<KioskMenu> {
    return api<KioskMenu>(
        `/api/kiosk/machines/${encodeURIComponent(deviceId)}/menu`,
        { method: "GET" },
    );
}

export async function createKioskOrder(
    deviceId: string,
    slotNumber: number,
): Promise<KioskOrder> {
    return api<KioskOrder>("/api/kiosk/orders", {
        method: "POST",
        body: JSON.stringify({ deviceId, slotNumber }),
    });
}

export async function getKioskOrderStatus(orderId: number): Promise<KioskOrder> {
    return api<KioskOrder>(`/api/kiosk/orders/${orderId}/status`, {
        method: "GET",
    });
}

export async function cancelKioskOrder(orderId: number): Promise<void> {
    return api<void>(`/api/kiosk/orders/${orderId}/cancel`, {
        method: "POST",
    });
}

export async function simulateKioskPayment(
    paymentRef: string,
): Promise<unknown> {
    return api<unknown>("/api/dev/payments/simulate", {
        method: "POST",
        body: JSON.stringify({ paymentRef, succeed: true }),
    });
}
