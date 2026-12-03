import { api } from "@/lib/api";

export type UserStatus = "ACTIVE" | "LOCKED" | "DISABLED";

export type UserRole =
    | "PLATFORM_SUPER_ADMIN"
    | "BRAND_ADMIN"
    | "OPERATIONS_MANAGER"
    | "TECHNICIAN"
    | "INVENTORY_STAFF"
    | "VIEWER"
    | "CUSTOMER";

export interface UserResponse {
    id: number;
    email: string;
    fullName: string;
    brandId: number | null;
    status: UserStatus;
    roles: UserRole[];
}

export interface CreateUserRequest {
    brandId: number | null;
    email: string;
    fullName: string;
    password: string;
    roles: UserRole[];
}

export interface UpdateUserRequest {
    email: string;
    fullName: string;
}

export const getUsers = () => api<UserResponse[]>("/api/users");

export const getUser = (id: number) => api<UserResponse>(`/api/users/${id}`);

export const createUser = (request: CreateUserRequest) =>
    api<UserResponse>("/api/users", {
        method: "POST",
        body: JSON.stringify(request),
    });

export const createBrandAdmin = (request: {
    brandId: number;
    email: string;
    fullName: string;
    password: string;
}) =>
    api<UserResponse>("/api/users/brand-admin", {
        method: "POST",
        body: JSON.stringify(request),
    });

export const updateUser = (id: number, request: UpdateUserRequest) =>
    api<UserResponse>(`/api/users/${id}`, {
        method: "PUT",
        body: JSON.stringify(request),
    });

export const lockUser = (id: number) =>
    api<UserResponse>(`/api/users/${id}/lock`, { method: "PATCH" });

export const activateUser = (id: number) =>
    api<UserResponse>(`/api/users/${id}/unlock`, { method: "PATCH" });

export const deactivateUser = (id: number) =>
    api<UserResponse>(`/api/users/${id}/deactivate`, { method: "PATCH" });

export const resetUserPassword = (id: number, password: string) =>
    api<UserResponse>(`/api/users/${id}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password }),
    });

export const updateUserRoles = (id: number, roles: UserRole[]) =>
    api<UserResponse>(`/api/users/${id}/roles`, {
        method: "PATCH",
        body: JSON.stringify({ roles }),
    });
