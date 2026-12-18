import { withTransportSignal } from "../../shared/transport/fetch.js";
import { resolveBannerUrl } from "../../shared/storage/bannerUrl.js";
import type { createSupabaseServices } from "../../config/supabase.js";
import type { BannerStorage } from "./service.js";
export function createBannerStorage(
  supabase: ReturnType<typeof createSupabaseServices>,
): BannerStorage {
  return {
    async upload(path, file, signal) {
      const { error } = await withTransportSignal(signal, () => supabase.banners.upload(path, file.bytes, {
        contentType: file.mime,
        upsert: false,
      }));
      if (error) throw new Error("Storage upload failed.");
    },
    async remove(path) {
      const { error } = await supabase.banners.remove([path]);
      if (error) throw new Error("Storage cleanup failed.");
    },
    publicUrl(path) {
      return resolveBannerUrl(path, supabase);
    },
  };
}
