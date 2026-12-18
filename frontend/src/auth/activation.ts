import { API_BASE_URL } from "../lib/api";
export const FRONTEND_ENABLED =
  import.meta.env.VITE_WMS_ISSUE3_ENABLED === "true";
export async function activationStatus(
  enabled = FRONTEND_ENABLED,
  request: typeof fetch = fetch,
): Promise<boolean> {
  if (!enabled) return false;
  try {
    const url = new URL(API_BASE_URL, window.location.origin);
    if (!/\/api\/v1$/.test(url.pathname)) return false;
    url.pathname = url.pathname.replace(/\/api\/v1$/, "/config/issue3");
    const result = await request(url.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!result.ok) return false;
    const value: unknown = await result.json();
    return (
      !!value &&
      typeof value === "object" &&
      Object.keys(value).length === 1 &&
      "enabled" in value &&
      value.enabled === true
    );
  } catch {
    return false;
  }
}
