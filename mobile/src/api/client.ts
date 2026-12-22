import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type {
  GenerateResult, OptimizeGoal, OptimizeResult, Recipe, RecipeContent,
} from "./types";

// Set EXPO_PUBLIC_API_URL to your computer's LAN address when testing on a real phone,
// e.g. http://192.168.1.20:3000. The Android emulator reaches the host at 10.0.2.2.
const defaultUrl = Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? defaultUrl).replace(/\/$/, "");

const TOKEN_KEY = "auth_token";
let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };
export async function loadToken() {
  token = await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}
export async function setToken(t: string | null) {
  token = t;
  if (t) await SecureStore.setItemAsync(TOKEN_KEY, t);
  else await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export const photoSrc = (path: string | null | undefined) =>
  path ? (path.startsWith("http") ? path : `${API_URL}${path}`) : null;

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function request<T>(method: string, path: string, body?: unknown, form?: FormData): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(`Cannot reach the server at ${API_URL}`, 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "/auth/login") onUnauthorized?.();
    const detail = Array.isArray(data.details) ? ` (${data.details.join("; ")})` : "";
    throw new ApiError((data.error ?? `Request failed (${res.status})`) + detail, res.status);
  }
  return data as T;
}

function imageForm(uri: string) {
  const form = new FormData();
  const name = uri.split("/").pop() || "photo.jpg";
  // React Native's FormData accepts this {uri,name,type} shape for file parts.
  form.append("file", { uri, name, type: "image/jpeg" } as unknown as Blob);
  return form;
}

export type AuthResult = { token: string; user: { id: string; email: string; displayName: string } };

export const api = {
  register: (email: string, password: string, displayName: string) =>
    request<AuthResult>("POST", "/auth/register", { email, password, displayName }),
  login: (email: string, password: string) => request<AuthResult>("POST", "/auth/login", { email, password }),
  me: () => request<AuthResult["user"]>("GET", "/me"),

  generateFromPhoto: (uri: string) => request<GenerateResult>("POST", "/recipes/generate", undefined, imageForm(uri)),
  generateFromUrl: (url: string) => request<GenerateResult>("POST", "/recipes/generate-from-url", { url }),

  listRecipes: (p: { q?: string; favorite?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (p.q) qs.set("q", p.q);
    if (p.favorite) qs.set("favorite", "true");
    const s = qs.toString();
    return request<Recipe[]>("GET", `/recipes${s ? `?${s}` : ""}`);
  },
  getRecipe: (id: string) => request<Recipe>("GET", `/recipes/${id}`),
  createRecipe: (r: RecipeContent & { notes?: string; photoIds: string[]; isAiGenerated: boolean }) =>
    request<Recipe>("POST", "/recipes", r),
  updateRecipe: (id: string, patch: Partial<RecipeContent> & { notes?: string; favorite?: boolean }) =>
    request<Recipe>("PATCH", `/recipes/${id}`, patch),
  deleteRecipe: (id: string) => request<void>("DELETE", `/recipes/${id}`),
  revertRecipe: (id: string) => request<Recipe>("POST", `/recipes/${id}/revert`),
  optimizeRecipe: (id: string, p: { goal: OptimizeGoal; servings?: number; instructions?: string }) =>
    request<OptimizeResult>("POST", `/recipes/${id}/optimize`, p),

  addPhoto: (id: string, uri: string) => request<Recipe>("POST", `/recipes/${id}/photos`, undefined, imageForm(uri)),
  addPhotoFromUrl: (id: string, url: string) => request<Recipe>("POST", `/recipes/${id}/photos/from-url`, { url }),
  setCover: (id: string, photoId: string) => request<Recipe>("PUT", `/recipes/${id}/cover`, { photoId }),
  deletePhoto: (id: string, photoId: string) => request<Recipe>("DELETE", `/recipes/${id}/photos/${photoId}`),
};
