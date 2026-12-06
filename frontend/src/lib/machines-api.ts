import { apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";

export type ConnectivityStatus = "ONLINE" | "UNSTABLE" | "OFFLINE";
export type OperatingStatus = "ACTIVE" | "MAINTENANCE" | "DISABLED" | "ERROR";
export type SlotStatus = "AVAILABLE" | "EMPTY" | "LOW" | "DISABLED";
export type LocationStatus = "ACTIVE" | "INACTIVE";

export interface LocationItem {
  locationId: number;
  brandId: number;
  name: string;
  address?: string | null;
  status: LocationStatus;
}

export interface CreateLocationRequest {
  brandId?: number;
  name: string;
  address?: string;
  status?: LocationStatus;
}

export interface Machine {
  machineId: number;
  brandId: number;
  locationId?: number | null;
  serialNumber: string;
  deviceId: string;
  firmwareVersion?: string | null;
  connectivityStatus: ConnectivityStatus;
  operatingStatus: OperatingStatus;
  lastSeenAt?: string | null;
  createdAt: string;
  configVersion?: string | null;
}

export interface MachineSlot {
  slotId: number;
  brandId: number;
  machineId: number;
  productId?: number | null;
  productName?: string | null;
  effectivePrice?: number | null;
  slotNumber: number;
  price?: number | null;
  lowStockThreshold: number;
  sprayDurationMs: number;
  status: SlotStatus;
}

export interface MachineDetail extends Machine {
  location?: LocationItem | null;
  slots: MachineSlot[];
}

export interface CreateMachineRequest {
  brandId?: number;
  locationId?: number;
  serialNumber: string;
  deviceId: string;
  firmwareVersion?: string;
  operatingStatus?: OperatingStatus;
  configVersion?: string;
  slotCount?: number;
}

export interface UpdateMachineRequest {
  locationId?: number;
  firmwareVersion?: string;
  operatingStatus?: OperatingStatus;
  configVersion?: string;
}

export interface UpdateSlotRequest {
  productId?: number | null;
  price?: number | null;
  lowStockThreshold?: number;
  sprayDurationMs?: number;
  status?: SlotStatus;
}

export function listMachines(
  brandId?: number,
  signal?: AbortSignal
): Promise<Machine[]> {
  const path =
    brandId !== undefined
      ? `/api/machines?brandId=${encodeURIComponent(String(brandId))}`
      : "/api/machines";
  return apiGet<Machine[]>(path, { signal });
}

export function getMachineDetail(
  machineId: number,
  signal?: AbortSignal
): Promise<MachineDetail> {
  return apiGet<MachineDetail>(`/api/machines/${machineId}`, { signal });
}

export function createMachine(payload: CreateMachineRequest): Promise<Machine> {
  return apiPost<Machine>("/api/machines", payload);
}

export function updateMachine(
  machineId: number,
  payload: UpdateMachineRequest
): Promise<Machine> {
  return apiPut<Machine>(`/api/machines/${machineId}`, payload);
}

export function updateMachineStatus(
  machineId: number,
  operatingStatus: OperatingStatus
): Promise<Machine> {
  return apiPatch<Machine>(`/api/machines/${machineId}/status`, {
    operatingStatus,
  });
}

export function listMachineSlots(
  machineId: number,
  signal?: AbortSignal
): Promise<MachineSlot[]> {
  return apiGet<MachineSlot[]>(`/api/machines/${machineId}/slots`, { signal });
}

export function updateMachineSlot(
  machineId: number,
  slotId: number,
  payload: UpdateSlotRequest
): Promise<MachineSlot> {
  return apiPut<MachineSlot>(`/api/machines/${machineId}/slots/${slotId}`, payload);
}

export function updateMachineSlotStatus(
  machineId: number,
  slotId: number,
  status: SlotStatus
): Promise<MachineSlot> {
  return apiPatch<MachineSlot>(
    `/api/machines/${machineId}/slots/${slotId}/status`,
    { status }
  );
}

export function updateSlotPrice(
  slotId: number,
  price: number | null
): Promise<MachineSlot> {
  return apiPatch<MachineSlot>(`/api/slots/${slotId}/price`, { price });
}

export function updateSlotProduct(
  slotId: number,
  productId: number | null
): Promise<MachineSlot> {
  return apiPatch<MachineSlot>(`/api/slots/${slotId}/product`, { productId });
}

export function listLocations(
  brandId?: number,
  signal?: AbortSignal
): Promise<LocationItem[]> {
  const path =
    brandId !== undefined
      ? `/api/locations?brandId=${encodeURIComponent(String(brandId))}`
      : "/api/locations";
  return apiGet<LocationItem[]>(path, { signal });
}

export function createLocation(
  payload: CreateLocationRequest
): Promise<LocationItem> {
  return apiPost<LocationItem>("/api/locations", payload);
}
