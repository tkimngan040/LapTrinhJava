import {
  apiGet,
  apiPost,
  clearStoredToken,
  setStoredToken,
} from "@/lib/api";

export interface UserProfile {
  userId: number;
  brandId: number | null;
  email: string;
  fullName: string;
  status: string;
  tokenVersion: number;
  createdAt: string;
  roles: string[];
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResult {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserProfile;
}

export async function login(payload: LoginPayload): Promise<LoginResult> {
  const result = await apiPost<LoginResult>("/api/auth/login", payload, {
    skipAuth: true,
  });
  setStoredToken(result.accessToken);
  return result;
}

export async function logout(): Promise<void> {
  try {
    await apiPost<void>("/api/auth/logout");
  } finally {
    clearStoredToken();
  }
}

export function getMe(signal?: AbortSignal): Promise<UserProfile> {
  return apiGet<UserProfile>("/api/auth/me", {
    cache: "no-store",
    signal,
  });
}
