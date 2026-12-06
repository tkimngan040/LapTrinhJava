import { api } from "@/lib/api";

export type UserStatus = "ACTIVE" | "LOCKED" | "DISABLED";

export type RoleCode = "PSA" | "BA" | "OM" | "TE" | "IS" | "VW";

export interface UserProfile {
    id: number;
    fullName: string;
    email: string;
    brandId: number | null;
    status: UserStatus;
    tokenVersion: number;
    roles: string[];
    createdAt: string | null;
}

export interface LoginResponse {
    token: string;
    user: UserProfile;
}

const ROLE_NAME_TO_CODE: Record<string, RoleCode> = {
    PLATFORM_SUPER_ADMIN: "PSA",
    BRAND_ADMIN: "BA",
    OPERATIONS_MANAGER: "OM",
    TECHNICIAN: "TE",
    INVENTORY_STAFF: "IS",
    VIEWER: "VW",
};

export function toRoleCode(roles: string[]): RoleCode {
    for (const role of roles) {
        const mapped = ROLE_NAME_TO_CODE[role];
        if (mapped) {
            return mapped;
        }
    }
    return "VW";
}

export async function login(
    username: string,
    password: string,
): Promise<LoginResponse> {
    const response = await api<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
    });

    if (typeof window !== "undefined") {
        sessionStorage.setItem("scentstation-token", response.token);
        sessionStorage.setItem("scentstation-user", JSON.stringify(response.user));
    }

    return response;
}

export async function getMe(token?: string): Promise<UserProfile> {
    return api<UserProfile>("/api/auth/me", {
        method: "GET",
        token,
    });
}

export async function logout(): Promise<void> {
    try {
        await api<void>("/api/auth/logout", { method: "POST" });
    } finally {
        if (typeof window !== "undefined") {
            sessionStorage.removeItem("scentstation-token");
            sessionStorage.removeItem("scentstation-user");
        }
    }
}
