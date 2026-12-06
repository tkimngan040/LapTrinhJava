import { api } from "@/lib/api";

export type BrandStatus = "ACTIVE" | "SUSPENDED";

export interface BrandItem {
    id: number;
    name: string;
    logoUrl: string | null;
    description: string | null;
    status: BrandStatus;
    createdAt: string | null;
}

export interface BrandPayload {
    name: string;
    logoUrl?: string | null;
    description?: string | null;
}

export async function listBrands(token?: string): Promise<BrandItem[]> {
    return api<BrandItem[]>("/api/brands", {
        method: "GET",
        token,
    });
}

export async function getBrand(
    brandId: number,
    token?: string,
): Promise<BrandItem> {
    return api<BrandItem>(`/api/brands/${brandId}`, {
        method: "GET",
        token,
    });
}

export async function createBrand(
    payload: BrandPayload,
    token?: string,
): Promise<BrandItem> {
    return api<BrandItem>("/api/brands", {
        method: "POST",
        body: JSON.stringify(payload),
        token,
    });
}

export async function updateBrand(
    brandId: number,
    payload: BrandPayload,
    token?: string,
): Promise<BrandItem> {
    return api<BrandItem>(`/api/brands/${brandId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
        token,
    });
}

export async function activateBrand(
    brandId: number,
    token?: string,
): Promise<BrandItem> {
    return api<BrandItem>(`/api/brands/${brandId}/activate`, {
        method: "PATCH",
        token,
    });
}

export async function suspendBrand(
    brandId: number,
    token?: string,
): Promise<BrandItem> {
    return api<BrandItem>(`/api/brands/${brandId}/suspend`, {
        method: "PATCH",
        token,
    });
}
