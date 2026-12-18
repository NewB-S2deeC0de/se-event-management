import { decodeImage } from "./imageDecoder.js";
process.once("message", async (message: { bytes: Buffer; mime: string }) => {
  let result: { ok: boolean; mime?: string; status?: number };
  try {
    const mime = await decodeImage(message.bytes, message.mime, () => {
      process.send?.({ phase: "decoding" });
    });
    result = { ok: true, mime };
  } catch (error) {
    const status =
      error &&
      typeof error === "object" &&
      "status" in error &&
      error.status === 415
        ? 415
        : 500;
    result = { ok: false, status };
  }
  // No raw native errors, filenames or system information leave this worker.
  if (process.send) process.send(result, () => process.exit(0));
  else process.exit(1);
});
