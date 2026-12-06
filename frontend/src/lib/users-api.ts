import { api } from "@/lib/api";
import type { UserProfile } from "@/lib/auth-api";

export interface RoleItem {
    id: number;
    roleName: string;
    description: string | null;
}

export interface CreateUserPayload {
    brandId?: number | null;
    email: string;
    fullName: string;
    password: string;
    roles: string[];
}

export interface CreateBrandAdminPayload {
    brandId: number;
    email: string;
    fullName: string;
    password: string;
}

export interface UpdateUserPayload {
    email: string;
    fullName: string;
}

export interface ChangePasswordPayload {
    currentPassword?: string;
    password?: string;
    newPassword?: string;
}

export async function listUsers(
    brandId?: number,
    token?: string,
): Promise<UserProfile[]> {
    const query = brandId !== undefined ? `?brandId=${brandId}` : "";
    return api<UserProfile[]>(`/api/users${query}`, {
        method: "GET",
        token,
    });
}

export async function getUser(
    userId: number,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}`, {
        method: "GET",
        token,
    });
}

export async function createUser(
    payload: CreateUserPayload,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>("/api/users", {
        method: "POST",
        body: JSON.stringify(payload),
        token,
    });
}

export async function createBrandAdmin(
    payload: CreateBrandAdminPayload,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>("/api/users/brand-admin", {
        method: "POST",
        body: JSON.stringify(payload),
        token,
    });
}

export async function updateUser(
    userId: number,
    payload: UpdateUserPayload,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
        token,
    });
}

export async function lockUser(
    userId: number,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}/lock`, {
        method: "PATCH",
        token,
    });
}

export async function unlockUser(
    userId: number,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}/unlock`, {
        method: "PATCH",
        token,
    });
}

export async function activateUser(
    userId: number,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}/activate`, {
        method: "PATCH",
        token,
    });
}

export async function deactivateUser(
    userId: number,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}/deactivate`, {
        method: "PATCH",
        token,
    });
}

export async function changePassword(
    userId: number,
    payload: ChangePasswordPayload,
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}/password`, {
        method: "PATCH",
        body: JSON.stringify(payload),
        token,
    });
}

export async function updateUserRoles(
    userId: number,
    roles: string[],
    token?: string,
): Promise<UserProfile> {
    return api<UserProfile>(`/api/users/${userId}/roles`, {
        method: "PATCH",
        body: JSON.stringify({ roles }),
        token,
    });
}

export async function listRoles(token?: string): Promise<RoleItem[]> {
    return api<RoleItem[]>("/api/roles", {
        method: "GET",
        token,
    });
}
