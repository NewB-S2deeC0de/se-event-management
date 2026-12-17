import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { crc32 } from "node:zlib";
import fixtures from "./fixtures/banner-images.json" with { type: "json" };
import {
  validateImage,
  validateImageWithWorker,
  mapDecoderError,
} from "../dist/modules/workshop-management/imageValidation.js";
import { BoundedScheduler } from "../dist/shared/resources/bannerBudget.js";
const png = Buffer.from(fixtures.png, "base64");
const rejectsImage = (promise) =>
  assert.rejects(
    promise,
    (e) => e.status === 415 && e.code === "UNSUPPORTED_MEDIA_TYPE",
  );
function pngChunk(buffer, kind) {
  let p = 8;
  while (p + 12 <= buffer.length) {
    const n = buffer.readUInt32BE(p);
    if (buffer.toString("ascii", p + 4, p + 8) === kind)
      return { start: p, length: n };
    p += 12 + n;
  }
  throw Error("Missing PNG chunk");
}
function webpChunks(buffer) {
  const chunks = [];
  let p = 12;
  while (p + 8 <= buffer.length) {
    const n = buffer.readUInt32LE(p + 4);
    chunks.push({
      start: p,
      length: n,
      kind: buffer.toString("ascii", p, p + 4),
    });
    p += 8 + n + (n % 2);
  }
  return chunks;
}
async function animation() {
  const frames = await Promise.all(
    ["red", "blue"].map((background) =>
      sharp({ create: { width: 2, height: 2, channels: 3, background } })
        .png()
        .toBuffer(),
    ),
  );
  return sharp(frames, { join: { animated: true } })
    .webp({ lossless: true, delay: [100, 100] })
    .toBuffer();
}
test("F05 valid PNG/JPEG/WebP decode completely; MIME mismatch/truncation rejected", async () => {
  for (const [format, mime] of [
    ["png", "image/png"],
    ["jpeg", "image/jpeg"],
    ["webp", "image/webp"],
  ]) {
    const buffer = Buffer.from(fixtures[format], "base64");
    assert.equal(await validateImage(buffer, mime), mime);
    await rejectsImage(
      validateImage(buffer.subarray(0, buffer.length - 8), mime),
    );
  }
  await rejectsImage(validateImage(png, "image/jpeg"));
});
test("F05 corrupt PNG CRC and IDAT pixel stream rejected despite valid header/chunk framing", async () => {
  const badCRC = Buffer.from(png);
  const chunk = pngChunk(badCRC, "IDAT");
  badCRC[chunk.start + 8 + chunk.length] ^= 255;
  await rejectsImage(validateImage(badCRC, "image/png"));
  const badPixels = Buffer.from(png);
  badPixels[chunk.start + 8] ^= 255;
  badPixels.writeUInt32BE(
    crc32(badPixels.subarray(chunk.start + 4, chunk.start + 8 + chunk.length)),
    chunk.start + 8 + chunk.length,
  );
  await rejectsImage(validateImage(badPixels, "image/png"));
  // The original baseline's purported valid PNG was itself corrupt and is retained as a negative fixture.
  await rejectsImage(
    validateImage(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aMFkAAAAASUVORK5CYII=",
        "base64",
      ),
      "image/png",
    ),
  );
});
test("F05 JPEG scan and WebP pixel corruption rejected, not just metadata checks", async () => {
  const jpeg = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  const sos = jpeg.indexOf(Buffer.from([255, 218]));
  assert.ok(sos >= 0);
  const start = sos + 2 + jpeg.readUInt16BE(sos + 2);
  const corrupt = Buffer.concat([
    jpeg.subarray(0, start),
    Buffer.from([0, 255, 217]),
  ]);
  await rejectsImage(validateImage(corrupt, "image/jpeg"));
  const webp = await sharp({
    create: { width: 32, height: 32, channels: 3, background: "orange" },
  })
    .webp({ lossless: true })
    .toBuffer();
  const frame = webpChunks(webp).find(
    (c) => c.kind === "VP8L" || c.kind === "VP8 ",
  );
  assert.ok(frame);
  webp.fill(
    0,
    frame.start + 8 + (frame.kind === "VP8L" ? 5 : 10),
    frame.start + 8 + frame.length,
  );
  await rejectsImage(validateImage(webp, "image/webp"));
});
test("F05 exact 16,000,000 pixel image accepted, larger image rejected before raw allocation", async () => {
  const exact = await sharp({
    create: { width: 4000, height: 4000, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  assert.equal(await validateImage(exact, "image/png"), "image/png");
  const above = await sharp({
    create: { width: 4001, height: 4000, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await rejectsImage(validateImage(above, "image/png"));
});
test("F05 all animated WebP frames and total canvas pixel budget are validated", async () => {
  const animated = await animation();
  assert.equal((await sharp(animated, { animated: true }).metadata()).pages, 2);
  assert.equal(await validateImage(animated, "image/webp"), "image/webp");
  const over = Buffer.from(animated);
  const extended = webpChunks(over).find((c) => c.kind === "VP8X");
  assert.ok(extended);
  over.writeUIntLE(3999, extended.start + 8 + 4, 3);
  over.writeUIntLE(2000, extended.start + 8 + 7, 3);
  const meta = await sharp(over, { animated: true }).metadata();
  assert.equal(meta.width * meta.pageHeight * meta.pages, 16008000);
  await rejectsImage(validateImage(over, "image/webp"));
  const corrupt = Buffer.from(animated);
  const second = webpChunks(corrupt).filter((c) => c.kind === "ANMF")[1];
  assert.ok(second);
  const inner = second.start + 8 + 16;
  assert.ok(
    ["VP8L", "VP8 "].includes(corrupt.toString("ascii", inner, inner + 4)),
  );
  const frameLength = corrupt.readUInt32LE(inner + 4);
  corrupt.fill(0, inner + 8 + 1, inner + 8 + frameLength);
  await rejectsImage(validateImage(corrupt, "image/webp"));
});
test("F05 hard decode timeout waits for worker process exit; infrastructure faults remain generic 500", async () => {
  const budget = new BoundedScheduler(1, 0, 50);
  await rejectsImage(
    budget.run(() =>
      validateImageWithWorker(png, "image/png", {
        workerUrl: new URL("./support/image-hang.mjs", import.meta.url),
        timeoutMs: 500,
      }),
    ),
  );
  assert.deepEqual(budget.snapshot(), { active: 0, queued: 0 });
  await assert.rejects(
    validateImageWithWorker(png, "image/png", {
      workerUrl: new URL("./support/image-crash.mjs", import.meta.url),
      timeoutMs: 1000,
    }),
    (e) => e.status === 500,
  );
  assert.equal(
    mapDecoderError(
      Object.assign(Error("native memory failed"), { code: "ENOMEM" }),
    ).status,
    500,
  );
  assert.equal(mapDecoderError(Error("unexpected infrastructure")).status, 500);
});
test("F05 scheduler bounds two live jobs, queue length/wait, cancellation and cleanup", async () => {
  const budget = new BoundedScheduler(2, 2, 30);
  const first = await budget.acquire();
  const second = await budget.acquire();
  const waitA = budget.acquire();
  const waitB = budget.acquire();
  await assert.rejects(budget.acquire(), (e) => e.status === 500);
  assert.deepEqual(budget.snapshot(), { active: 2, queued: 2 });
  first();
  const third = await waitA;
  assert.deepEqual(budget.snapshot(), { active: 2, queued: 1 });
  await assert.rejects(waitB, (e) => e.status === 500);
  third();
  second();
  assert.deepEqual(budget.snapshot(), { active: 0, queued: 0 });
  await assert.rejects(
    budget.run(async () => {
      throw Error("failed job");
    }),
  );
  assert.equal(budget.snapshot().active, 0);
  const held = await budget.acquire();
  const held2 = await budget.acquire();
  const controller = new AbortController();
  const waiting = budget.acquire(controller.signal);
  controller.abort();
  await assert.rejects(waiting);
  held();
  held2();
  assert.deepEqual(budget.snapshot(), { active: 0, queued: 0 });
});

test("R25-04 reject one-frame APNG separate default image, corrupt animation and multi-frame APNG", async () => {
  function chunk(kind, data) {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length);
    out.write(kind, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, out.length - 4)), out.length - 4);
    return out;
  }
  const end = pngChunk(png, "IEND").start;
  const idat = pngChunk(png, "IDAT");
  for (const frames of [1, 2]) {
    for (const corrupt of [false, true]) {
      const control = Buffer.alloc(8); control.writeUInt32BE(frames);
      const animationChunks = [];
      for (let frame = 0; frame < frames; frame++) {
        const fc = Buffer.alloc(26); fc.writeUInt32BE(frame * 2);
        fc.writeUInt32BE(png.readUInt32BE(16), 4);
        fc.writeUInt32BE(png.readUInt32BE(20), 8);
        fc.writeUInt16BE(1, 20); fc.writeUInt16BE(10, 22);
        const data = Buffer.concat([Buffer.alloc(4), png.subarray(idat.start + 8, idat.start + 8 + idat.length)]);
        data.writeUInt32BE(frame * 2 + 1);
        if (corrupt && frame === frames - 1) data[4] ^= 255;
        animationChunks.push(chunk("fcTL", fc), chunk("fdAT", data));
      }
      // Default IDAT precedes fcTL: it is distinct from the animated frames.
      const apng = Buffer.concat([png.subarray(0, 33), chunk("acTL", control), png.subarray(33, end), ...animationChunks, png.subarray(end)]);
      await rejectsImage(validateImage(apng, "image/png"));
    }
  }
});
