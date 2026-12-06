import { API_BASE_URL, ApiClientError, apiGet, getStoredToken } from "@/lib/api";

export interface DashboardSummary {
  totalRevenue: number;
  dispensedOrders: number;
  failedOrders: number;
  uncertainOrders: number;
  refundedOrders: number;
  onlineMachines: number;
  totalMachines: number;
  openAlerts: number;
  openMaintenanceTickets: number;
}

export interface RevenueByDay {
  day: string;
  orderCount: number;
  revenue: number;
  currency: string;
}

export interface RevenueReport {
  from: string | null;
  to: string | null;
  brandId: number | null;
  totalRevenue: number;
  totalOrders: number;
  currency: string;
  daily: RevenueByDay[];
}

export interface TopProduct {
  productId: number;
  productName: string;
  orderCount: number;
  revenue: number;
}

export interface MachineUtilization {
  machineId: number;
  serialNumber: string;
  deviceId: string;
  connectivityStatus: string;
  operatingStatus: string;
  totalOrders: number;
  dispensedOrders: number;
  failedOrders: number;
  uncertainOrders: number;
  revenue: number;
}

export interface ReportFilter {
  brandId?: number;
  from?: string;
  to?: string;
  limit?: number;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).trim().length > 0) {
      search.set(key, String(value));
    }
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

export function getDashboardSummary(
  brandId?: number,
  signal?: AbortSignal
): Promise<DashboardSummary> {
  const qs = buildQuery({ brandId });
  return apiGet<DashboardSummary>(`/api/dashboard/summary${qs}`, { signal });
}

export function getRevenueReport(
  filter: ReportFilter = {},
  signal?: AbortSignal
): Promise<RevenueReport> {
  const qs = buildQuery({
    brandId: filter.brandId,
    from: filter.from,
    to: filter.to,
  });
  return apiGet<RevenueReport>(`/api/reports/revenue${qs}`, { signal });
}

export function getTopProducts(
  filter: ReportFilter = {},
  signal?: AbortSignal
): Promise<TopProduct[]> {
  const qs = buildQuery({
    brandId: filter.brandId,
    from: filter.from,
    to: filter.to,
    limit: filter.limit,
  });
  return apiGet<TopProduct[]>(`/api/reports/top-products${qs}`, { signal });
}

export function getMachineUtilization(
  filter: ReportFilter = {},
  signal?: AbortSignal
): Promise<MachineUtilization[]> {
  const qs = buildQuery({
    brandId: filter.brandId,
    from: filter.from,
    to: filter.to,
  });
  return apiGet<MachineUtilization[]>(`/api/reports/machine-utilization${qs}`, {
    signal,
  });
}

export async function downloadRevenueCsv(filter: ReportFilter = {}): Promise<string> {
  const qs = buildQuery({
    brandId: filter.brandId,
    from: filter.from,
    to: filter.to,
  });
  const headers = new Headers({ Accept: "text/csv" });
  const token = getStoredToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}/api/reports/revenue/csv${qs}`, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    throw new ApiClientError({
      timestamp: new Date().toISOString(),
      status: response.status,
      code: `HTTP_${response.status}`,
      message: `Failed to export CSV (${response.status} ${response.statusText})`,
    });
  }

  return response.text();
}
