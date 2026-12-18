import { DEV_PREVIEW_ROLE } from "../dev/preview";
import { logoutSuspended } from "../auth/policy";
import type { ApiErrorBody, ApiErrorDetail } from "../types/api";
import { getAccessToken } from "./supabase";

const rawBaseUrl =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:3000/api/v1";

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, "");
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === "true";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

/** Builds a full API URL from a relative path and optional query parameters. */
export function buildUrl(path: string, query?: QueryParams): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const baseOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost";
  const url = new URL(`${API_BASE_URL}${normalizedPath}`, baseOrigin);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: QueryParams;
  body?: unknown;
  idempotencyKey?: string;
  skipAuth?: boolean;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

/**
 * Fetches JSON from the WMS backend, attaching Bearer JWT and Idempotency-Key when provided
 * and normalizing error envelopes into ApiError.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {
    method = "GET",
    query,
    body,
    idempotencyKey,
    skipAuth = false,
    signal,
    headers = {},
  } = options;

  if (DEV_PREVIEW_ROLE)
    throw new ApiError(403, "FORBIDDEN", "DEV preview chỉ dùng fixture; HTTP thật đã bị khóa.");
  const requestHeaders = new Headers(headers);
  if (logoutSuspended()) {
    requestHeaders.delete("Authorization");
    const publicRead =
      method === "GET" && /^\/workshops(?:\/[1-9]\d*)?$/.test(path);
    if (!publicRead)
      throw new ApiError(
        401,
        "UNAUTHENTICATED",
        "Phiên đang bị khóa để hoàn tất đăng xuất.",
      );
  }
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  if (
    body !== undefined &&
    !isFormData &&
    !requestHeaders.has("Content-Type")
  ) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (idempotencyKey) {
    requestHeaders.set("Idempotency-Key", idempotencyKey);
  }

  if (!skipAuth && !requestHeaders.has("Authorization")) {
    const token = await getAccessToken();
    if (token) {
      requestHeaders.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(buildUrl(path, query), {
    method,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let parsed: Partial<ApiErrorBody> | null = null;
    try {
      parsed = (await response.json()) as Partial<ApiErrorBody>;
    } catch {
      parsed = null;
    }

    const code = parsed?.error?.code ?? "INTERNAL_ERROR";
    const message =
      parsed?.error?.message ?? `Yêu cầu thất bại (HTTP ${response.status}).`;
    const details = parsed?.error?.details;
    throw new ApiError(response.status, code, message, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
