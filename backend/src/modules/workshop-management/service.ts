import { compareUtc } from "../../shared/validation/timestamps.js";
import { ApiError } from "../../middleware/errorHandler.js";
import type { CreateWorkshopInput } from "./schemas.js";
import {
  MutationFailure,
  type createWorkshopRepository,
  type WorkshopRow,
} from "./repository.js";
import { newBannerPath, type BannerFile } from "./banner.js";
export interface BannerStorage {
  upload(path: string, file: BannerFile, signal?: AbortSignal): Promise<void>;
  remove(path: string): Promise<void>;
  publicUrl(path: string | null): string | null;
}
export type CleanupNotice = {
  path: string;
  reason: "upload-uncertain" | "commit-uncertain" | "cleanup-failed";
};
export function createWorkshopService(
  repository: ReturnType<typeof createWorkshopRepository>,
  storage: BannerStorage,
  recordCleanup: (notice: CleanupNotice) => void,
) {
  function project(row: WorkshopRow) {
    const { banner_path, ...workshop } = row;
    return { ...workshop, banner_url: storage.publicUrl(banner_path) };
  }
  return {
    async create(actor: string, input: CreateWorkshopInput) {
      if (
        compareUtc(input.registration_deadline, new Date().toISOString()) <=
          0 ||
        compareUtc(input.start_at, new Date().toISOString()) <= 0
      ) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "Hạn đăng ký và giờ bắt đầu phải ở tương lai.",
        );
      }
      try {
        return project(await repository.create(actor, input));
      } catch (error) {
        if (error instanceof MutationFailure) throw error.apiError;
        throw error;
      }
    },
    async banner(actor: string, workshop: string, file: BannerFile, signal?: AbortSignal) {
      if (signal?.aborted) throw new ApiError(500, "INTERNAL_ERROR", "Yêu cầu đã ngắt.");
      const path = newBannerPath(workshop, file);
      try {
        await storage.upload(path, file, signal);
      } catch {
        recordCleanup({ path, reason: "upload-uncertain" });
        throw new ApiError(500, "INTERNAL_ERROR", "Không thể tải ảnh.");
      }
      if (signal?.aborted) {
        recordCleanup({ path, reason: "upload-uncertain" });
        throw new ApiError(500, "INTERNAL_ERROR", "Yêu cầu đã ngắt sau khi tải ảnh.");
      }
      let row: WorkshopRow;
      try {
        row = await repository.setBanner(actor, workshop, path);
      } catch (error) {
        if (error instanceof MutationFailure && error.rolledBack) {
          try {
            await storage.remove(path);
          } catch {
            recordCleanup({ path, reason: "cleanup-failed" });
          }
        } else {
          // No trusted reference/reconciliation routine is frozen yet. Retain object:
          // timeouts, output parse errors and lost responses may follow a successful commit.
          recordCleanup({ path, reason: "commit-uncertain" });
        }
        throw error instanceof MutationFailure
          ? error.apiError
          : new ApiError(500, "INTERNAL_ERROR", "Không thể lưu ảnh.");
      }
      // URL resolution is outside compensation: the transaction has already committed.
      let url: string | null;
      try {
        url = storage.publicUrl(row.banner_path);
        if (
          !row.banner_path ||
          !url?.trim() ||
          !/^https?:$/.test(new URL(url).protocol)
        )
          throw new Error("Invalid committed URL.");
      } catch {
        recordCleanup({ path, reason: "commit-uncertain" });
        throw new ApiError(
          500,
          "INTERNAL_ERROR",
          "Không thể xác nhận URL banner đã lưu.",
        );
      }
      return { workshop_id: row.id, banner_url: url };
    },
  };
}
