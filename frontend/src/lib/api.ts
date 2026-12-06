import type { ApiError, FieldError } from "./types";

export const TOKEN_STORAGE_KEY = "scentstation-token";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080"
).replace(/\/+$/, "");

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly timestamp: string;
  readonly fieldErrors?: FieldError[];

  constructor(payload: ApiError) {
    super(payload.message);
    this.name = "ApiClientError";
    this.status = payload.status;
    this.code = payload.code;
    this.timestamp = payload.timestamp;
    this.fieldErrors = payload.fieldErrors;
  }

  isUnauthorized(): boolean {
    return this.status === 401;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return (
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ??
      window.localStorage.getItem(TOKEN_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors in restricted browser contexts.
  }
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browser contexts.
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipAuth?: boolean;
}

function isApiErrorPayload(value: unknown): value is Partial<ApiError> {
  return typeof value === "object" && value !== null;
}

function parseFieldErrors(raw: unknown): FieldError[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const parsed = raw.filter(
    (item): item is FieldError =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as FieldError).field === "string" &&
      typeof (item as FieldError).message === "string"
  );
  return parsed.length > 0 ? parsed : undefined;
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  const fallback: ApiError = {
    timestamp: new Date().toISOString(),
    status: response.status,
    code: response.status === 401 ? "UNAUTHORIZED" : `HTTP_${response.status}`,
    message: response.statusText || `Request failed with status ${response.status}`,
  };

  try {
    const text = await response.text();
    if (!text) {
      return new ApiClientError(fallback);
    }

    const parsed: unknown = JSON.parse(text);
    if (!isApiErrorPayload(parsed)) {
      return new ApiClientError(fallback);
    }

    return new ApiClientError({
      timestamp:
        typeof parsed.timestamp === "string" ? parsed.timestamp : fallback.timestamp,
      status: typeof parsed.status === "number" ? parsed.status : response.status,
      code: typeof parsed.code === "string" ? parsed.code : fallback.code,
      message:
        typeof parsed.message === "string" && parsed.message.trim().length > 0
          ? parsed.message
          : fallback.message,
      fieldErrors: parseFieldErrors(parsed.fieldErrors),
    });
  } catch {
    return new ApiClientError(fallback);
  }
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, headers: customHeaders, skipAuth = false, ...rest } = options;

  const headers = new Headers(customHeaders);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  let requestBody: BodyInit | undefined;
  if (body !== undefined) {
    if (
      typeof body === "string" ||
      body instanceof FormData ||
      body instanceof URLSearchParams ||
      body instanceof Blob
    ) {
      requestBody = body;
    } else {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      requestBody = JSON.stringify(body);
    }
  }

  const token = skipAuth ? null : getStoredToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...rest,
      headers,
      body: requestBody,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? `Unable to reach backend at ${API_BASE_URL}: ${error.message}`
        : `Unable to reach backend at ${API_BASE_URL}`;
    throw new ApiClientError({
      timestamp: new Date().toISOString(),
      status: 0,
      code: "NETWORK_ERROR",
      message,
    });
  }

  if (response.status === 401 && !skipAuth && token) {
    clearStoredToken();
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}

export function apiGet<T>(
  path: string,
  options?: Omit<ApiRequestOptions, "method" | "body">
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "GET" });
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  options?: Omit<ApiRequestOptions, "method" | "body">
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "POST", body });
}

export function apiPut<T>(
  path: string,
  body?: unknown,
  options?: Omit<ApiRequestOptions, "method" | "body">
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "PUT", body });
}

export function apiPatch<T>(
  path: string,
  body?: unknown,
  options?: Omit<ApiRequestOptions, "method" | "body">
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "PATCH", body });
}

export function apiDelete<T = void>(
  path: string,
  options?: Omit<ApiRequestOptions, "method" | "body">
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: "DELETE" });
}
