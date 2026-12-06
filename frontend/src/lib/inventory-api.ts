import { apiGet, apiPatch, apiPost } from "@/lib/api";

export interface BatchResponse {
  batchId: number;
  brandId: number;
  productId: number;
  batchNumber: string;
  quantity: number;
  receivedAt: string | null;
  receivedDate: string;
  expiryDate: string | null;
  status: string;
}

export interface CreateBatchRequest {
  brandId?: number;
  productId: number;
  batchNumber: string;
  quantity: number;
  receivedDate?: string;
  expiryDate?: string;
}

export interface BottleResponse {
  bottleId: number;
  brandId: number | null;
  batchId: number | null;
  productId: number | null;
  slotId: number | null;
  bottleCode: string;
  initialQuantityMl: number;
  remainingQuantityMl: number;
  status: string;
  installedAt: string | null;
  removedAt: string | null;
}

export interface CreateBottleRequest {
  brandId?: number;
  batchId?: number;
  productId?: number;
  bottleCode: string;
  initialQuantityMl: number;
}

export interface MovementResponse {
  movementId: number;
  brandId: number | null;
  bottleId: number;
  performedBy: number | null;
  commandId: number | null;
  movementType: string;
  quantityMl: number;
  quantityBeforeMl: number | null;
  quantityAfterMl: number | null;
  reason: string | null;
  createdAt: string;
  machineId: number | null;
  slotId: number | null;
  previousBottleId: number | null;
  newBottleId: number | null;
}

export interface StockLevelResponse {
  machineId: number;
  machineSerial: string;
  deviceId: string;
  slotId: number;
  slotNumber: number;
  slotStatus: string;
  productId: number | null;
  productName: string | null;
  bottleId: number | null;
  bottleCode: string | null;
  bottleStatus: string | null;
  initialQuantityMl: number;
  remainingQuantityMl: number;
  lowStockThresholdMl: number;
  fillPercentage: number;
  lowStock: boolean;
}

export interface RefillRequest {
  bottleId?: number;
  addedMl?: number;
  reason?: string;
}

export interface RecordMovementRequest {
  deltaMl?: number;
  reason?: string;
  status?: string;
}

export function listBatches(): Promise<BatchResponse[]> {
  return apiGet<BatchResponse[]>("/api/inventory/batches");
}

export function createBatch(payload: CreateBatchRequest): Promise<BatchResponse> {
  return apiPost<BatchResponse>("/api/inventory/batches", payload);
}

export function listBottles(params?: {
  status?: string;
  productId?: number;
  slotId?: number;
}): Promise<BottleResponse[]> {
  const query = new URLSearchParams();
  if (params?.status) query.set("status", params.status);
  if (params?.productId !== undefined) query.set("productId", String(params.productId));
  if (params?.slotId !== undefined) query.set("slotId", String(params.slotId));
  const qs = query.toString();
  return apiGet<BottleResponse[]>(`/api/inventory/bottles${qs ? `?${qs}` : ""}`);
}

export function createBottle(payload: CreateBottleRequest): Promise<BottleResponse> {
  return apiPost<BottleResponse>("/api/inventory/bottles", payload);
}

export function listMovements(bottleId?: number): Promise<MovementResponse[]> {
  const qs = bottleId !== undefined ? `?bottleId=${bottleId}` : "";
  return apiGet<MovementResponse[]>(`/api/inventory/movements${qs}`);
}

export function listStockLevels(params?: {
  machineId?: number;
  lowStockOnly?: boolean;
}): Promise<StockLevelResponse[]> {
  const query = new URLSearchParams();
  if (params?.machineId !== undefined) query.set("machineId", String(params.machineId));
  if (params?.lowStockOnly) query.set("lowStockOnly", "true");
  const qs = query.toString();
  return apiGet<StockLevelResponse[]>(`/api/inventory/stock-levels${qs ? `?${qs}` : ""}`);
}

export function installBottle(slotId: number, payload: RefillRequest): Promise<BottleResponse> {
  return apiPost<BottleResponse>(`/api/inventory/slots/${slotId}/install`, payload);
}

export function refillSlot(slotId: number, payload: RefillRequest): Promise<BottleResponse> {
  return apiPost<BottleResponse>(`/api/inventory/slots/${slotId}/refill`, payload);
}

export function replaceBottle(slotId: number, payload: RefillRequest): Promise<BottleResponse> {
  return apiPost<BottleResponse>(`/api/inventory/slots/${slotId}/replace`, payload);
}

export function removeBottle(slotId: number, payload?: RefillRequest): Promise<BottleResponse> {
  return apiPost<BottleResponse>(`/api/inventory/slots/${slotId}/remove`, payload ?? {});
}

export function adjustBottle(
  bottleId: number,
  payload: RecordMovementRequest
): Promise<BottleResponse> {
  return apiPatch<BottleResponse>(`/api/inventory/bottles/${bottleId}/adjust`, payload);
}

export function updateBottleStatus(
  bottleId: number,
  payload: RecordMovementRequest
): Promise<BottleResponse> {
  return apiPatch<BottleResponse>(`/api/inventory/bottles/${bottleId}/status`, payload);
}
