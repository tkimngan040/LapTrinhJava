import { api } from "@/lib/api";

export interface MachineResponse {
    id: number;
    brandId: number;
    brandName: string;
    locationId: number | null;
    locationName: string | null;
    serialNumber: string;
    deviceIdentity: string;
    firmwareVersion: string | null;
    connectionStatus: string;
    operatingStatus: string;
}

export interface MachineSlotResponse {
    id: number;
    machineId: number;
    slotNumber: number;
    productId: number | null;
    productName: string | null;
    price: number;
    effectivePrice: number;
    lowStockThreshold: number;
    sprayDurationMs: number;
    status: string;
}

export const getMachines = () => api<MachineResponse[]>("/api/machines");

export const getMachine = (id: number) =>
    api<MachineResponse>(`/api/machines/${id}`);

export const getMachineSlots = (machineId: number) =>
    api<MachineSlotResponse[]>(`/api/machines/${machineId}/slots`);
