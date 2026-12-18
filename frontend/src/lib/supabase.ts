import { DEV_PREVIEW_ROLE } from "../dev/preview";
import { appTokensAllowed, allowedAppActor } from "../auth/policy";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabase: SupabaseClient | null =
  !DEV_PREVIEW_ROLE && supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: { autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;

/** Reads the current Supabase access token without throwing when env vars are omitted in mock mode. */
export async function getAccessToken(): Promise<string | null> {
  if (!supabase || !appTokensAllowed()) return null;
  const { data } = await supabase.auth.getSession();
  return appTokensAllowed() && data.session?.user.id === allowedAppActor()
    ? data.session.access_token
    : null;
}
