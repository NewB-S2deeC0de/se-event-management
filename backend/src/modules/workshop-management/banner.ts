import { readBoundedBody, closeIncomplete } from "../../shared/transport/body.js";
import { validateImage } from "./imageValidation.js";
import { bannerRequestBudget } from "../../shared/resources/bannerBudget.js";
import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../middleware/errorHandler.js";
export const MAX_BANNER_BYTES = 5242880;
export type BannerFile = {
  bytes: Buffer;
  mime: "image/jpeg" | "image/png" | "image/webp";
  extension: string;
};
export async function inspectBanner(
  bytes: Buffer,
  mime: string,
): Promise<BannerFile> {
  const detected = await validateImage(bytes, mime);
  return {
    bytes,
    mime: detected,
    extension:
      detected === "image/jpeg"
        ? "jpg"
        : detected === "image/png"
          ? "png"
          : "webp",
  };
}
// Bound the entire multipart request before parsing, including framing overhead.
async function readBanner(
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
  bounds?: Parameters<typeof readBoundedBody>[3],
) {
  if (!req.is("multipart/form-data"))
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Yêu cầu multipart/form-data.",
    );
  const body = await readBoundedBody(req, res, MAX_BANNER_BYTES + 65536, bounds);
  let form: FormData;
  try {
    form = await new Response(new Uint8Array(body), {
      headers: { "Content-Type": req.get("Content-Type")! },
    }).formData();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Multipart không hợp lệ.");
  }
  const entries = [...form.entries()];
  if (
    entries.length !== 1 ||
    entries[0][0] !== "file" ||
    typeof entries[0][1] === "string"
  )
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Chỉ nhận một tệp ở field file.",
    );
  const file = entries[0][1];
  if (file.size > MAX_BANNER_BYTES)
    throw new ApiError(413, "FILE_TOO_LARGE", "Ảnh tối đa 5 MiB.");
  res.locals.banner = await inspectBanner(
    Buffer.from(await file.arrayBuffer()),
    file.type,
  );
}

export function newBannerPath(workshop: string, file: BannerFile) {
  return `workshops/${workshop}/${randomUUID()}.${file.extension}`;
}

/** Admission spans body buffering, native decode AND downstream Storage/RPC lifetime. */
export function withBannerInput(
  handler: (
    req: Parameters<RequestHandler>[0],
    res: Parameters<RequestHandler>[1],
  ) => Promise<void>,
  bounds?: Parameters<typeof readBoundedBody>[3],
): RequestHandler {
  return async (req, res) => {
    const controller = new AbortController();
    const closed = () => {
      if (!res.writableFinished) controller.abort();
    };
    req.once("aborted", closed);
    res.once("close", closed);
    try {
      await bannerRequestBudget.run(async () => {
        await readBanner(req, res, bounds);
        if (controller.signal.aborted)
          throw new ApiError(500, "INTERNAL_ERROR", "Yêu cầu đã ngắt.");
        res.locals.bannerSignal = controller.signal;
        await handler(req, res);
      }, controller.signal);
    } catch (error) {
      closeIncomplete(req, res);
      throw error;
    } finally {
      delete res.locals.banner;
      delete res.locals.bannerSignal;
      req.removeListener("aborted", closed);
      res.removeListener("close", closed);
    }
  };
}
