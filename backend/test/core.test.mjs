import assert from "node:assert/strict";
import { once } from "node:events";
import { request as httpRequest } from "node:http";
import { after, before, test } from "node:test";
import { Router, raw } from "express";
import { z } from "zod";
import { createApp } from "../dist/app.js";
import { ApiError } from "../dist/middleware/errorHandler.js";
import { validateInput } from "../dist/middleware/validateInput.js";

const frontendOrigin = process.env.CORS_ORIGIN?.trim() || "http://localhost:5173";
const json = { "Content-Type": "application/json" };
const protectedPath = "/api/v1/protected/5";
const oversizedJson = JSON.stringify({ description: "a".repeat(256 * 1024) });
let server;
let baseUrl;

before(async () => {
  const router = Router();
  const schema = z.object({ body: z.strictObject({ capacity: z.number().int().positive() }) });

  router.post("/validate", validateInput(schema), (_request, response) => {
    response.json({ data: response.locals.input.body });
  });
  router.post("/optional", (request, response) => {
    response.json({ omitted: request.body === undefined });
  });
  router.post("/protected/:id", (request, response) => {
    response.json({ data: request.body });
  });
  router.post("/workshops/:id/banner", raw({ type: "multipart/form-data" }), (request, response) => {
    if (!request.is("multipart/form-data")) {
      throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Banner phải dùng multipart.");
    }
    response.json({ body: request.body.toString("utf8") });
  });
  router.get("/workshops/:id/registrations/export", (_request, response) => {
    response.type("text/csv").send("id\r\n");
  });

  const prepare = Router();
  const actors = new Map([
    ["Bearer fixture-owner", { role: "organizer", id: "user-1" }],
    ["Bearer fixture-other", { role: "organizer", id: "user-2" }],
    // Keep the owner ID so this actor fails only the role check.
    ["Bearer fixture-student", { role: "student", id: "user-1" }],
  ]);
  const workshop = { id: "5", ownerId: "user-1" };

  prepare.post("/protected/:id", (request, _response, next) => {
    const actor = actors.get(request.get("Authorization"));
    if (!actor) {
      return next(new ApiError(401, "UNAUTHENTICATED", "Cần xác thực."));
    }
    if (actor.role !== "organizer") {
      return next(new ApiError(403, "FORBIDDEN", "Sai vai trò."));
    }
    if (request.params.id !== workshop.id) {
      return next(new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên."));
    }
    if (actor.id !== workshop.ownerId) {
      return next(new ApiError(403, "FORBIDDEN", "Không có quyền với tài nguyên."));
    }
    return next();
  });

  server = createApp(router, prepare).listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

async function assertError(response, status, code) {
  assert.equal(response.status, status);
  assert.equal((await response.json()).error.code, code);
}

function post(path, body, headers = json) {
  return fetch(baseUrl + path, { method: "POST", headers, body });
}

test("public health returns the contract response and rejects query parameters", async () => {
  const response = await fetch(baseUrl + "/health");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: { status: "ok" } });
  await assertError(await fetch(baseUrl + "/health?extra=1"), 400, "VALIDATION_ERROR");
});

test("unknown route returns a JSON 404", async () => {
  await assertError(await fetch(baseUrl + "/api/v1/health"), 404, "NOT_FOUND");
});

test("router receives parsed JSON and the response includes allowed CORS origin", async () => {
  const response = await post("/api/v1/validate", '{"capacity":20}', {
    ...json, Origin: frontendOrigin,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), frontendOrigin);
  assert.deepEqual(await response.json(), { data: { capacity: 20 } });
});

test("Zod rejects unknown fields and wrong field types", async () => {
  for (const body of ['{"capacity":"20"}', '{"capacity":20,"extra":true}']) {
    await assertError(await post("/api/v1/validate", body), 400, "VALIDATION_ERROR");
  }
});

test("malformed, whitespace-only and scalar JSON return 400", async () => {
  for (const body of ['{"capacity":', " \t", "null", "false"]) {
    await assertError(await post("/api/v1/validate", body), 400, "VALIDATION_ERROR");
  }
});

test("oversized JSON returns 413", async () => {
  await assertError(await post("/api/v1/validate", oversizedJson), 413, "PAYLOAD_TOO_LARGE");
});

test("wrong media type, missing media type and non-UTF-8 JSON return 415", async () => {
  for (const headers of [
    { "Content-Type": "text/plain" },
    { "Content-Type": "application/json; charset=utf-16le" },
    {},
  ]) {
    const body = Buffer.from('{"capacity":20}');
    await assertError(await post("/api/v1/validate", body, headers), 415, "UNSUPPORTED_MEDIA_TYPE");
  }
});

test("an omitted body and a zero-byte JSON body are supported", async () => {
  for (const [body, headers] of [[undefined, {}], ["", json]]) {
    const response = await post("/api/v1/optional", body, headers);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { omitted: true });
  }
});

test("chunked requests distinguish a zero-byte body from wrong media with content", async () => {
  async function send(tags, body) {
    const incoming = await new Promise((resolve, reject) => {
      const request = httpRequest(baseUrl + "/api/v1/optional", {
        method: "POST",
        headers: { "Transfer-Encoding": "chunked", ...tags },
      }, resolve);
      request.once("error", reject);
      request.end(body);
    });
    let data = "";
    for await (const chunk of incoming) {
      data += chunk;
    }
    return { status: incoming.statusCode, data: JSON.parse(data) };
  }

  for (const headers of [{}, json]) {
    assert.deepEqual(await send(headers), { status: 200, data: { omitted: true } });
  }
  const wrongMedia = await send({}, '{"capacity":20}');
  assert.equal(wrongMedia.status, 415);
  assert.equal(wrongMedia.data.error.code, "UNSUPPORTED_MEDIA_TYPE");
});

test("allowed CORS preflight responds ahead of the API router", async () => {
  const response = await fetch(baseUrl + "/api/v1/validate", {
    method: "OPTIONS",
    headers: {
      Origin: frontendOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type, authorization, idempotency-key",
    },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), frontendOrigin);
  const headers = response.headers.get("access-control-allow-headers").toLowerCase();
  assert.deepEqual(headers.split(",").map((header) => header.trim()), [
    "content-type", "authorization", "idempotency-key",
  ]);
});

test("auth and lookup errors precede media and size errors for protected routes", async () => {
  await assertError(await post(protectedPath, "wrong", {
    "Content-Type": "text/plain",
  }), 401, "UNAUTHENTICATED");

  await assertError(await post("/api/v1/protected/999", oversizedJson, {
    ...json, Authorization: "Bearer fixture-owner",
  }), 404, "NOT_FOUND");
});

for (const [scenario, authorization] of [
  ["wrong role", "Bearer fixture-student"],
  ["wrong ownership", "Bearer fixture-other"],
]) {
  test(`${scenario} returns 403 before media or size validation`, async () => {
    await assertError(await post(protectedPath, "wrong media", {
      "Content-Type": "text/plain",
      Authorization: authorization,
    }), 403, "FORBIDDEN");

    await assertError(await post(protectedPath, oversizedJson, {
      ...json, Authorization: authorization,
    }), 403, "FORBIDDEN");
  });
}

test("successful preparation passes parsed JSON to the protected router", async () => {
  const body = { capacity: 20 };
  const response = await post(protectedPath, JSON.stringify(body), {
    ...json, Authorization: "Bearer fixture-owner",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: body });
});

test("successful preparation allows the parser to reject oversized JSON", async () => {
  await assertError(await post(protectedPath, oversizedJson, {
    ...json, Authorization: "Bearer fixture-owner",
  }), 413, "PAYLOAD_TOO_LARGE");
});

test("multipart banner route receives its raw body and owns its media errors", async () => {
  const path = "/api/v1/workshops/5/banner";
  const body = "--fixture--\r\n";
  const response = await post(path, body, {
    "Content-Type": "multipart/form-data; boundary=fixture",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { body: "--fixture--\r\n" });
  await assertError(await post(path, "{}", json), 415, "UNSUPPORTED_MEDIA_TYPE");
});

test("CSV export keeps its response media type", async () => {
  const response = await fetch(baseUrl + "/api/v1/workshops/5/registrations/export");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/csv\b/);
  assert.equal(await response.text(), "id\r\n");
});
