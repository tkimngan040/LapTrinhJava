import { api } from "@/lib/api";

export type BrandStatus = "ACTIVE" | "SUSPENDED";

export interface BrandResponse {
    id: number;
    name: string;
    status: BrandStatus;
}

export const getBrands = () => api<BrandResponse[]>("/api/brands");

export const createBrand = (name: string) =>
    api<BrandResponse>("/api/brands", {
        method: "POST",
        body: JSON.stringify({ name }),
    });

export const updateBrand = (id: number, name: string) =>
    api<BrandResponse>(`/api/brands/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name }),
    });

export const activateBrand = (id: number) =>
    api<BrandResponse>(`/api/brands/${id}/activate`, { method: "PATCH" });

export const suspendBrand = (id: number) =>
    api<BrandResponse>(`/api/brands/${id}/suspend`, { method: "PATCH" });
