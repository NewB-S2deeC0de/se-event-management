import type { createSupabaseServices } from "../../config/supabase.js";

/** Shared by every Workshop/WorkshopSummary mapper, including nested projections. */
export function resolveBannerUrl(
  path: string | null | undefined,
  supabase: Pick<ReturnType<typeof createSupabaseServices>, "banners">,
): string | null {
  if (!path) return null;
  return supabase.banners.getPublicUrl(path).data.publicUrl;
}
