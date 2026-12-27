import { File } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type {
  Course, FeedRecipe, FeedScope, GenerateResult, OptimizeGoal, OptimizeResult, Plan, PlanIngredient, PriceTier,
  PurchasedRecipe, Recipe, RecipeContent, UserProfile, Visibility,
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

// Plain requests fail fast; AI calls (photo analysis) are allowed longer.
const DEFAULT_TIMEOUT_MS = 15_000;
const AI_TIMEOUT_MS = 90_000;
// Picture generation can take up to about a minute.
const IMAGE_TIMEOUT_MS = 150_000;

async function request<T>(
  method: string, path: string, body?: unknown, form?: FormData, timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const headers: Record<string, string> = {};
  // The in-memory copy can be lost when this module is re-evaluated (e.g. Fast Refresh),
  // so fall back to secure storage instead of sending an unauthenticated request.
  if (token === null) token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    res = await fetch(`${API_URL}${path}`, {
      method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: controller.signal,
    });
  } catch (e: any) {
    if (e?.name === "TimeoutError" || e?.name === "AbortError") {
      throw new ApiError(`The server at ${API_URL} did not respond in time`, 0);
    }
    console.warn(`[api] ${method} ${path} failed:`, e?.name, e?.message);
    throw new ApiError(`Cannot reach the server at ${API_URL} (${e?.message ?? "network error"})`, 0);
  } finally {
    clearTimeout(timer);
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
  // Expo's fetch (the global fetch since SDK 52) rejects React Native's old
  // {uri, name, type} file parts. expo-file-system's File implements Blob.
  form.append("file", new File(uri) as unknown as Blob);
  return form;
}

export type AuthResult = { token: string; user: { id: string; email: string; displayName: string } };

export const api = {
  register: (email: string, password: string, displayName: string) =>
    request<AuthResult>("POST", "/auth/register", { email, password, displayName }),
  login: (email: string, password: string) => request<AuthResult>("POST", "/auth/login", { email, password }),
  me: () => request<AuthResult["user"]>("GET", "/me"),

  generateFromPhoto: (uri: string) => request<GenerateResult>("POST", "/recipes/generate", undefined, imageForm(uri), AI_TIMEOUT_MS),
  generateFromUrl: (url: string) => request<GenerateResult>("POST", "/recipes/generate-from-url", { url }, undefined, AI_TIMEOUT_MS),

  generateFromText: (p: { title: string; description?: string }) =>
    request<Recipe>("POST", "/recipes/generate-from-text", p, undefined, AI_TIMEOUT_MS),

  listRecipes: (p: { q?: string; favorite?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (p.q) qs.set("q", p.q);
    if (p.favorite) qs.set("favorite", "true");
    const s = qs.toString();
    return request<Recipe[]>("GET", `/recipes${s ? `?${s}` : ""}`);
  },
  getRecipe: (id: string) => request<Recipe>("GET", `/recipes/${id}`),
  createRecipe: (
    r: RecipeContent & { notes?: string; photoIds: string[]; isAiGenerated: boolean; visibility?: Visibility; priceTier?: PriceTier },
  ) => request<Recipe>("POST", "/recipes", r),
  updateRecipe: (
    id: string,
    patch: Partial<RecipeContent> & { notes?: string; favorite?: boolean; visibility?: Visibility; priceTier?: PriceTier },
  ) => request<Recipe>("PATCH", `/recipes/${id}`, patch),
  deleteRecipe: (id: string) => request<void>("DELETE", `/recipes/${id}`),
  revertRecipe: (id: string) => request<Recipe>("POST", `/recipes/${id}/revert`),
  optimizeRecipe: (id: string, p: { goal: OptimizeGoal; servings?: number; instructions?: string }) =>
    request<OptimizeResult>("POST", `/recipes/${id}/optimize`, p, undefined, AI_TIMEOUT_MS),

  addPhoto: (id: string, uri: string) => request<Recipe>("POST", `/recipes/${id}/photos`, undefined, imageForm(uri), AI_TIMEOUT_MS),
  addPhotoFromUrl: (id: string, url: string) => request<Recipe>("POST", `/recipes/${id}/photos/from-url`, { url }, undefined, AI_TIMEOUT_MS),
  generatePicture: (id: string) =>
    request<Recipe>("POST", `/recipes/${id}/photos/generate`, undefined, undefined, IMAGE_TIMEOUT_MS),
  setCover: (id: string, photoId: string) => request<Recipe>("PUT", `/recipes/${id}/cover`, { photoId }),
  deletePhoto: (id: string, photoId: string) => request<Recipe>("DELETE", `/recipes/${id}/photos/${photoId}`),
  estimateCalories: (id: string) => request<Recipe>("POST", `/recipes/${id}/calories`, undefined, undefined, AI_TIMEOUT_MS),

  listPlans: () => request<Plan[]>("GET", "/plans"),
  getPlan: (id: string) => request<Plan>("GET", `/plans/${id}`),
  createPlan: (p: { name: string; date: string | null; notes?: string }) => request<Plan>("POST", "/plans", p),
  updatePlan: (id: string, p: { name?: string; date?: string | null; notes?: string }) =>
    request<Plan>("PATCH", `/plans/${id}`, p),
  deletePlan: (id: string) => request<void>("DELETE", `/plans/${id}`),
  planIngredients: (id: string) => request<PlanIngredient[]>("GET", `/plans/${id}/ingredients`),
  setIngredientHave: (id: string, key: string, have: boolean) =>
    request<PlanIngredient[]>("PUT", `/plans/${id}/ingredients/have`, { key, have }),
  addToPlan: (planId: string, recipeId: string, course: Course) =>
    request<Plan>("POST", `/plans/${planId}/items`, { recipeId, course }),
  setItemCourse: (planId: string, itemId: string, course: Course) =>
    request<Plan>("PATCH", `/plans/${planId}/items/${itemId}`, { course }),
  removeFromPlan: (planId: string, itemId: string) => request<Plan>("DELETE", `/plans/${planId}/items/${itemId}`),
  generateForPlan: (planId: string, p: { title: string; description?: string; course: Course }) =>
    request<{ plan: Plan; recipeId: string }>("POST", `/plans/${planId}/items/generate`, p, undefined, AI_TIMEOUT_MS),
  plansForRecipe: (recipeId: string) => request<{ planId: string; id: string }[]>("GET", `/recipes/${recipeId}/plans`),

  getFeed: (scope: FeedScope = "explore") => request<FeedRecipe[]>("GET", `/feed?scope=${scope}`),

  getUserProfile: (id: string) => request<UserProfile>("GET", `/users/${id}`),
  followUser: (id: string) => request<void>("POST", `/users/${id}/follow`),
  unfollowUser: (id: string) => request<void>("DELETE", `/users/${id}/follow`),

  getPurchaseIntent: (recipeId: string) =>
    request<{ intentId: string; appleProductId: string | null; priceCents: number }>("POST", `/recipes/${recipeId}/purchase-intent`),
  completePurchase: (recipeId: string, p: { intentId: string; signedTransactionInfo: string }) =>
    request<Recipe>("POST", `/recipes/${recipeId}/purchase`, p),
  getPurchases: () => request<PurchasedRecipe[]>("GET", "/purchases"),
};
