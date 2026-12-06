import { apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import type { ProductStatus } from "@/lib/types";

export interface Product {
  productId: number;
  brandId: number;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  fragranceNotes?: string | null;
  pricePerSpray: number;
  status: ProductStatus;
}

export interface CreateProductRequest {
  brandId?: number;
  name: string;
  description?: string;
  imageUrl?: string;
  fragranceNotes?: string;
  pricePerSpray: number;
  status?: ProductStatus;
}

export interface UpdateProductRequest {
  name: string;
  description?: string;
  imageUrl?: string;
  fragranceNotes?: string;
  pricePerSpray: number;
  status?: ProductStatus;
}

export interface ListProductsParams {
  brandId?: number;
  status?: ProductStatus;
  search?: string;
}

export function listProducts(
  params: ListProductsParams = {},
  signal?: AbortSignal
): Promise<Product[]> {
  const query = new URLSearchParams();
  if (params.brandId !== undefined) {
    query.set("brandId", String(params.brandId));
  }
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.search && params.search.trim().length > 0) {
    query.set("search", params.search.trim());
  }
  const qs = query.toString();
  const path = qs ? `/api/products?${qs}` : "/api/products";
  return apiGet<Product[]>(path, { signal });
}

export function getProduct(
  productId: number,
  signal?: AbortSignal
): Promise<Product> {
  return apiGet<Product>(`/api/products/${productId}`, { signal });
}

export function createProduct(payload: CreateProductRequest): Promise<Product> {
  return apiPost<Product>("/api/products", payload);
}

export function updateProduct(
  productId: number,
  payload: UpdateProductRequest
): Promise<Product> {
  return apiPut<Product>(`/api/products/${productId}`, payload);
}

export function updateProductStatus(
  productId: number,
  status: ProductStatus
): Promise<Product> {
  return apiPatch<Product>(`/api/products/${productId}/status`, { status });
}

export function updateProductPrice(
  productId: number,
  pricePerSpray: number
): Promise<Product> {
  return apiPatch<Product>(`/api/products/${productId}/price`, { pricePerSpray });
}
