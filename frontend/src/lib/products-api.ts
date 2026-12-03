import { api } from "@/lib/api";

export type ProductStatus = "ACTIVE" | "INACTIVE" | "DRAFT";

export interface ProductResponse {
    id: number;
    brandId: number;
    brandName: string;
    name: string;
    description: string | null;
    fragranceNotes: string | null;
    imageUrl: string | null;
    pricePerSpray: number;
    status: ProductStatus;
}

export interface ProductRequest {
    brandId: number | null;
    name: string;
    description: string;
    fragranceNotes: string;
    imageUrl: string;
    pricePerSpray: number;
    status: ProductStatus;
}

export function getProducts(params?: {
    status?: ProductStatus;
    keyword?: string;
    brandId?: number;
}): Promise<ProductResponse[]> {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.keyword) query.set("keyword", params.keyword);
    if (params?.brandId !== undefined) query.set("brandId", String(params.brandId));
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    return api<ProductResponse[]>(`/api/products${suffix}`);
}

export const getProduct = (id: number) =>
    api<ProductResponse>(`/api/products/${id}`);

export const createProduct = (request: ProductRequest) =>
    api<ProductResponse>("/api/products", {
        method: "POST",
        body: JSON.stringify(request),
    });

export const updateProduct = (id: number, request: ProductRequest) =>
    api<ProductResponse>(`/api/products/${id}`, {
        method: "PUT",
        body: JSON.stringify(request),
    });

export const updateProductStatus = (id: number, status: ProductStatus) =>
    api<ProductResponse>(`/api/products/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
    });
