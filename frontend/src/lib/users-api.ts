import { apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import type { UserProfile } from "@/lib/auth-api";

export interface RoleItem {
  roleId: number;
  roleName: string;
  description: string | null;
}

export interface CreateUserPayload {
  brandId: number | null;
  email: string;
  password: string;
  fullName: string;
  roles: string[];
}

export interface UpdateUserPayload {
  fullName: string;
  email?: string;
}

export interface ChangePasswordPayload {
  currentPassword?: string;
  newPassword: string;
}

export function listUsers(
  brandId?: number,
  signal?: AbortSignal
): Promise<UserProfile[]> {
  const query = brandId !== undefined ? `?brandId=${encodeURIComponent(brandId)}` : "";
  return apiGet<UserProfile[]>(`/api/users${query}`, {
    cache: "no-store",
    signal,
  });
}

export function getUser(userId: number, signal?: AbortSignal): Promise<UserProfile> {
  return apiGet<UserProfile>(`/api/users/${userId}`, {
    cache: "no-store",
    signal,
  });
}

export function createUser(payload: CreateUserPayload): Promise<UserProfile> {
  return apiPost<UserProfile>("/api/users", payload);
}

export function createBrandAdmin(payload: CreateUserPayload): Promise<UserProfile> {
  return apiPost<UserProfile>("/api/users/brand-admin", payload);
}

export function updateUser(
  userId: number,
  payload: UpdateUserPayload
): Promise<UserProfile> {
  return apiPut<UserProfile>(`/api/users/${userId}`, payload);
}

export function lockUser(userId: number): Promise<UserProfile> {
  return apiPatch<UserProfile>(`/api/users/${userId}/lock`);
}

export function unlockUser(userId: number): Promise<UserProfile> {
  return apiPatch<UserProfile>(`/api/users/${userId}/unlock`);
}

export function activateUser(userId: number): Promise<UserProfile> {
  return apiPatch<UserProfile>(`/api/users/${userId}/activate`);
}

export function deactivateUser(userId: number): Promise<UserProfile> {
  return apiPatch<UserProfile>(`/api/users/${userId}/deactivate`);
}

export function changePassword(
  userId: number,
  payload: ChangePasswordPayload
): Promise<void> {
  return apiPatch<void>(`/api/users/${userId}/password`, payload);
}

export function assignUserRoles(
  userId: number,
  roles: string[]
): Promise<UserProfile> {
  return apiPatch<UserProfile>(`/api/users/${userId}/roles`, { roles });
}

export function listRoles(signal?: AbortSignal): Promise<RoleItem[]> {
  return apiGet<RoleItem[]>("/api/roles", {
    cache: "no-store",
    signal,
  });
}
