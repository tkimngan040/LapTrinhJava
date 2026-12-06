import { apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";

export interface BrandItem {
  brandId: number;
  name: string;
  logoUrl: string | null;
  description: string | null;
  status: "ACTIVE" | "SUSPENDED" | string;
  createdAt: string;
}

export interface CreateBrandPayload {
  name: string;
  logoUrl?: string | null;
  description?: string | null;
}

export interface UpdateBrandPayload {
  name: string;
  logoUrl?: string | null;
  description?: string | null;
}

export function listBrands(signal?: AbortSignal): Promise<BrandItem[]> {
  return apiGet<BrandItem[]>("/api/brands", {
    cache: "no-store",
    signal,
  });
}

export function getBrand(brandId: number, signal?: AbortSignal): Promise<BrandItem> {
  return apiGet<BrandItem>(`/api/brands/${brandId}`, {
    cache: "no-store",
    signal,
  });
}

export function createBrand(payload: CreateBrandPayload): Promise<BrandItem> {
  return apiPost<BrandItem>("/api/brands", payload);
}

export function updateBrand(
  brandId: number,
  payload: UpdateBrandPayload
): Promise<BrandItem> {
  return apiPut<BrandItem>(`/api/brands/${brandId}`, payload);
}

export function activateBrand(brandId: number): Promise<BrandItem> {
  return apiPatch<BrandItem>(`/api/brands/${brandId}/activate`);
}

export function suspendBrand(brandId: number): Promise<BrandItem> {
  return apiPatch<BrandItem>(`/api/brands/${brandId}/suspend`);
}
