import { api } from "@/lib/api";

export type BottleStatus =
    | "AVAILABLE"
    | "INSTALLED"
    | "NEARLY_EMPTY"
    | "EMPTY"
    | "DAMAGED"
    | "EXPIRED";

export interface InventoryBatch {
    id: number;
    brandId: number;
    productId: number;
    batchNumber: string;
    quantity: number;
    receivedDate: string;
    expiryDate: string | null;
}

export interface InventoryBottle {
    id: number;
    batchId: number;
    productId: number;
    bottleCode: string;
    status: BottleStatus;
    initialQuantityMl: number;
    remainingQuantityMl: number;
    machineId: number | null;
    slotId: number | null;
    installedAt: string | null;
    removedAt: string | null;
    expiryDate: string | null;
}

export interface InventoryMovement {
    id: number;
    movementType: string;
    bottleId: number;
    previousBottleId: number | null;
    newBottleId: number | null;
    machineId: number | null;
    slotId: number | null;
    performedBy: number | null;
    performedAt: string;
    quantityMl: number;
    quantityBeforeMl: number;
    quantityAfterMl: number;
    reason: string;
}

export interface ReceiveBatchRequest {
    productId: number;
    batchNumber: string;
    quantity: number;
    receivedDate: string;
    expiryDate: string | null;
}

export interface RegisterBottleRequest {
    batchId: number;
    bottleCode: string;
    initialQuantityMl: number;
}

export interface InstallBottleRequest {
    bottleId: number;
    initialQuantityMl: number;
}

export const getInventoryBatches = () =>
    api<InventoryBatch[]>("/api/inventory/batches");

export const getInventoryBottles = () =>
    api<InventoryBottle[]>("/api/inventory/bottles");

export const getInventoryMovements = (bottleId?: number) => {
    const query = bottleId === undefined ? "" : `?bottleId=${bottleId}`;
    return api<InventoryMovement[]>(`/api/inventory/movements${query}`);
};

export const receiveInventoryBatch = (request: ReceiveBatchRequest) =>
    api<InventoryBatch>("/api/inventory/batches", {
        method: "POST",
        body: JSON.stringify(request),
    });

export const registerInventoryBottle = (request: RegisterBottleRequest) =>
    api<InventoryBottle>("/api/inventory/bottles", {
        method: "POST",
        body: JSON.stringify(request),
    });

export const beginSlotService = (slotId: number) =>
    api<void>(`/api/inventory/slots/${slotId}/service`, { method: "PATCH" });

export const installInventoryBottle = (slotId: number, request: InstallBottleRequest) =>
    api<InventoryBottle>(`/api/inventory/slots/${slotId}/install`, {
        method: "POST",
        body: JSON.stringify(request),
    });

export const replaceInventoryBottle = (slotId: number, request: InstallBottleRequest) =>
    api<InventoryBottle>(`/api/inventory/slots/${slotId}/replace`, {
        method: "POST",
        body: JSON.stringify(request),
    });

export const refillInventoryBottle = (
    slotId: number,
    request: { quantityMl: number; reason: string },
) =>
    api<InventoryBottle>(`/api/inventory/slots/${slotId}/refill`, {
        method: "POST",
        body: JSON.stringify(request),
    });

export const removeInventoryBottle = (slotId: number) =>
    api<InventoryBottle>(`/api/inventory/slots/${slotId}/remove`, {
        method: "POST",
    });

export const adjustInventoryBottle = (
    bottleId: number,
    request: { remainingQuantityMl: number; reason: string },
) =>
    api<InventoryBottle>(`/api/inventory/bottles/${bottleId}/adjust`, {
        method: "PATCH",
        body: JSON.stringify(request),
    });

export const changeInventoryBottleStatus = (
    bottleId: number,
    request: { status: "DAMAGED" | "EXPIRED"; reason: string },
) =>
    api<InventoryBottle>(`/api/inventory/bottles/${bottleId}/status`, {
        method: "PATCH",
        body: JSON.stringify(request),
    });
