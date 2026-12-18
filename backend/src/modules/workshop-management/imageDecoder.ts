import { crc32 } from "node:zlib";
import { ApiError } from "../../middleware/errorHandler.js";
export const MAX_IMAGE_PIXELS = 16000000;
const invalid = () =>
  new ApiError(
    415,
    "UNSUPPORTED_MEDIA_TYPE",
    "Ảnh không hợp lệ hoặc vượt giới hạn xử lý ảnh.",
  );
const infrastructure = () =>
  new ApiError(500, "INTERNAL_ERROR", "Không thể kiểm tra ảnh ở máy chủ.");
export function mapDecoderError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    [
      "ENOMEM",
      "EIO",
      "EMFILE",
      "ENOSYS",
      "MODULE_NOT_FOUND",
      "ERR_DLOPEN_FAILED",
    ].includes(String(error.code))
  )
    return infrastructure();
  const text = error instanceof Error ? error.message : "";
  // Only content/decoder budget failures map to 415; unknown runtime faults fail as 500.
  if (
    /corrupt|invalid (?:image|chunk|jpeg|png|webp)|unsupported image|premature|truncat|out of order|crc error|not enough image|bad (?:huffman|scan|iccp|adaptive|header)|unexpected end|exceeds pixel limit|timeout|time limit|vipsjpeg|vipspng|webp.*(?:decode|frame|error)|webp2vips: unable to read pixels|pngload_buffer|jpegload_buffer/i.test(
      text,
    )
  )
    return invalid();
  return infrastructure();
}
// libpng may ignore IEND CRC/trailing truncation even in strict decode mode.
// Validate PNG container integrity in addition to (never instead of) libvips pixel decode.
function pngIntegrity(bytes: Buffer): number {
  if (
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw invalid();
  let position = 8;

  while (position + 12 <= bytes.length) {
    const n = bytes.readUInt32BE(position),
      end = position + 12 + n;
    if (
      end > bytes.length ||
      crc32(bytes.subarray(position + 4, position + 8 + n)) !==
        bytes.readUInt32BE(position + 8 + n)
    )
      throw invalid();
    const kind = bytes.toString("ascii", position + 4, position + 8);
    if (position === 8 && (kind !== "IHDR" || n !== 13)) throw invalid();
    if (["acTL", "fcTL", "fdAT"].includes(kind)) {
      // This libvips PNG loader cannot prove APNG frame decoding, even for
      // one animation frame separate from the default image. Reject all APNG.
      throw invalid();
    }
    if (kind === "IEND") {
      if (n !== 0 || end !== bytes.length) throw invalid();
      return 1;
    }
    position = end;
  }
  throw invalid();
}
export async function decodeImage(
  bytes: Buffer,
  mime: string,
  onReady: () => void = () => {},
): Promise<"image/jpeg" | "image/png" | "image/webp"> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime))
    throw invalid();
  let sharp: typeof import("sharp").default;
  try {
    sharp = (await import("sharp")).default;
  } catch {
    throw infrastructure();
  }
  onReady();
  // Library load is separate from content validation so deployment failures are never mislabeled 415.
  let image: ReturnType<typeof sharp> | undefined;
  try {
    sharp.cache(false);
    sharp.concurrency(1);
    image = sharp(bytes, {
      animated: true,
      failOn: "warning",
      limitInputPixels: MAX_IMAGE_PIXELS,
    }).timeout({ seconds: 5 });
    const metadata = await image.metadata();
    const detected =
      metadata.format === "jpeg"
        ? "image/jpeg"
        : metadata.format === "png"
          ? "image/png"
          : metadata.format === "webp"
            ? "image/webp"
            : null;
    if (detected !== mime) throw invalid();
    const pages = metadata.pages ?? 1;
    if (detected === "image/png" && pngIntegrity(bytes) !== pages)
      throw invalid();
    const height = metadata.pageHeight ?? metadata.height;
    const width = metadata.width;
    if (
      !width ||
      !height ||
      !Number.isSafeInteger(pages) ||
      pages < 1 ||
      !Number.isSafeInteger(width * height * pages) ||
      width * height * pages > MAX_IMAGE_PIXELS
    )
      throw invalid();
    // toBuffer waits for native completion/abort. No Promise.race can release admission early.
    const decoded = await image
      .raw({ depth: "uchar" })
      .toBuffer({ resolveWithObject: true });
    if (decoded.info.width !== width ||
        decoded.info.height !== height * pages ||
        (decoded.info.pages ?? 1) !== pages ||
        decoded.data.length !== width * height * pages * decoded.info.channels ||
        decoded.info.width * decoded.info.height > MAX_IMAGE_PIXELS)
      throw invalid();
    return detected as "image/jpeg" | "image/png" | "image/webp";
  } catch (error) {
    throw mapDecoderError(error);
  } finally {
    image?.destroy();
  }
}
