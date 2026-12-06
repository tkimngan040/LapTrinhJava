export interface FieldError {
  field: string;
  message: string;
}

export interface ApiError {
  timestamp: string;
  status: number;
  code: string;
  message: string;
  fieldErrors?: FieldError[];
}

export interface HealthResponse {
  status: string;
}

export interface FoundationInfo {
  service: string;
  version: string;
  status: string;
  profile?: string;
  schemaBaseline?: string;
  timestamp?: string;
}

export type RoleCode =
  | "PLATFORM_SUPER_ADMIN"
  | "BRAND_ADMIN"
  | "OPERATIONS_MANAGER"
  | "TECHNICIAN"
  | "INVENTORY_STAFF"
  | "VIEWER";

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  brandId: number | null;
  roles: RoleCode[];
}

export type OrderStatus =
  | "PENDING"
  | "PAID"
  | "DISPENSING"
  | "DISPENSED"
  | "FAILED"
  | "UNCERTAIN"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED";

export type ProductStatus = "ACTIVE" | "INACTIVE" | "DISCONTINUED";
