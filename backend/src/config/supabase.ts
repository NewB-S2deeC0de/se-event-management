import { deadlineFetch } from "../shared/transport/fetch.js";
import { createClient } from "@supabase/supabase-js";
import { readSupabaseConfig } from "./env.js";

type SupabaseConfig = {
  url: string;
  serverKey: string;
  bannerBucket?: string;
  transportBounds?: { upload: number; cleanup: number; auth: number };
};

export function createSupabaseServices(config: SupabaseConfig = readSupabaseConfig()) {
  const client = createClient(config.url, config.serverKey, {
    global: { fetch: deadlineFetch(config.transportBounds) },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

    return {
        auth: {
            getUser(accessToken: string) {
                return client.auth.getUser(accessToken);
            },
        },

        get banners() {
            if (!config.bannerBucket) {
                throw new Error("SUPABASE_BANNER_BUCKET is required for banner storage.");
            }

            return client.storage.from(config.bannerBucket);
        },
    };
}
