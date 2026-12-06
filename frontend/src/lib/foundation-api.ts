import { apiGet } from "./api";
import type { FoundationInfo, HealthResponse } from "./types";

export function getHealthStatus(signal?: AbortSignal): Promise<HealthResponse> {
  return apiGet<HealthResponse>("/actuator/health", {
    skipAuth: true,
    cache: "no-store",
    signal,
  });
}

export function getFoundationInfo(
  signal?: AbortSignal
): Promise<FoundationInfo> {
  return apiGet<FoundationInfo>("/api/foundation/info", {
    skipAuth: true,
    cache: "no-store",
    signal,
  });
}
