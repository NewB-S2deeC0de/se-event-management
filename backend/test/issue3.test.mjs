import imageFixtures from "./fixtures/banner-images.json" with { type: "json" };
import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { createIssue3App } from "../dist/application.js";
import {
  createWorkshopRepository,
  MutationFailure,
} from "../dist/modules/workshop-management/repository.js";
import { createWorkshopService } from "../dist/modules/workshop-management/service.js";
import { createProfileRepository } from "../dist/modules/auth/repository.js";
import { createBannerStorage } from "../dist/modules/workshop-management/storage.js";
import {
  createWorkshopSchema,
  validEligibility,
} from "../dist/modules/workshop-management/schemas.js";
import { bigintIdSchema } from "../dist/shared/validation/ids.js";
import {
  databaseErrors,
  mapDatabaseError,
} from "../dist/shared/errors/databaseErrors.js";
import { ApiError } from "../dist/middleware/errorHandler.js";
import { composeRoutes } from "../dist/routes/manifest.js";
import { createApp } from "../dist/app.js";
const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const input = {
  title: "Workshop",
  description: "Plain text",
  location: "Room",
  category: "Free category",
  capacity: 2,
  start_at: "2099-01-02T00:00:00Z",
  end_at: "2099-01-02T01:00:00Z",
  registration_deadline: "2099-01-01T00:00:00Z",
};
const row = {
  ...input,
  id: "9007199254740993",
  organizer_id: owner,
  speaker: null,
  eligibility_notes: null,
  banner_path: null,
  confirmed_count: 0,
  remaining_slots: 2,
  waitlist_count: 0,
  registration_status: "open",
  event_status: "active",
  is_registration_available: true,
  created_at: "2026-12-17T00:00:00Z",
  updated_at: "2026-12-17T00:00:00Z",
};
const png = Buffer.from(imageFixtures.png, "base64");
function form(bytes = png, type = "image/png", extra = false) {
  const f = new FormData();
  f.append("file", new Blob([bytes], { type }), "client-name.png");
  if (extra) f.append("file", new Blob([png]), "duplicate.png");
  return f;
}
function fixtures() {
  const state = {
    creates: 0,
    uploads: [],
    deletes: [],
    notices: [],
    saved: [],
    failure: null,
  };
  const deps = {
    auth: {
      async getUser(token) {
        return {
          data: {
            user: ["owner", "student", "other", "missing"].includes(token)
              ? {
                  id: token === "other" ? other : owner,
                  email: "trusted@example.test",
                  user_metadata: { role: "organizer" },
                }
              : null,
          },
          error: null,
        };
      },
      async getProfile(id) {
        return { id, display_name: "Trusted", role: state.role ?? "organizer" };
      },
    },
    workshops: {
      async create(actor, data) {
        state.creates++;
        state.saved.push({ actor, data });
        return row;
      },
      async setBanner(_actor, id, path) {
        if (state.failure) throw state.failure;
        return { ...row, id, banner_path: path };
      },
      async assertOwner(_actor, id) {
        if (id === "2") throw new ApiError(404, "NOT_FOUND", "Missing");
        if (id === "3") throw new ApiError(403, "FORBIDDEN", "Other owner");
      },
    },
    storage: {
      async upload(path, file) {
        state.uploads.push({ path, file });
      },
      async remove(path) {
        state.deletes.push(path);
      },
      publicUrl(path) {
        return path ? `https://banners.example.test/${path}` : null;
      },
    },
    recordCleanup: (n) => state.notices.push(n),
  };
  return { state, deps };
}
async function withServer(app, fn) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });
async function error(response, status, code) {
  assert.equal(response.status, status);
  assert.equal((await response.json()).error.code, code);
}
test("protected auth precedence, trusted identity, absent profile and private projection", async () => {
  const { deps, state } = fixtures();
  await withServer(createIssue3App(deps), async (base) => {
    for (const token of [undefined, "invalid", "expired"])
      await error(
        await fetch(base + "/api/v1/auth/me", {
          headers: token ? auth(token) : {},
        }),
        401,
        "UNAUTHENTICATED",
      );
    const me = await fetch(base + "/api/v1/auth/me", {
      headers: auth("owner"),
    });
    assert.equal(me.status, 200);
    assert.equal(me.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await me.json(), {
      data: {
        id: owner,
        email: "trusted@example.test",
        display_name: "Trusted",
        role: "organizer",
      },
    });
    await error(
      await fetch(base + "/api/v1/auth/me?user_id=forged", {
        headers: auth("owner"),
      }),
      400,
      "VALIDATION_ERROR",
    );
    state.role = "student";
    await error(
      await fetch(base + "/api/v1/workshops", {
        method: "POST",
        headers: { ...auth("student"), "Content-Type": "text/plain" },
        body: "invalid",
      }),
      403,
      "FORBIDDEN",
    );
    assert.equal(state.creates, 0);
  });
  deps.auth.getProfile = async () => null;
  await withServer(createIssue3App(deps), async (base) =>
    error(
      await fetch(base + "/api/v1/auth/me", { headers: auth("owner") }),
      403,
      "FORBIDDEN",
    ),
  );
});
test("JSON create validates before service and projects 201 without internal path", async () => {
  const { deps, state } = fixtures();
  await withServer(createIssue3App(deps), async (base) => {
    const post = (body) =>
      fetch(base + "/api/v1/workshops", {
        method: "POST",
        headers: { ...auth("owner"), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const response = await post(input);
    assert.equal(response.status, 201);
    const data = (await response.json()).data;
    assert.equal(data.id, "9007199254740993");
    assert.equal(data.banner_url, null);
    assert.equal("banner_path" in data, false);
    assert.equal(state.saved[0].actor, owner);
    for (const bad of [
      { ...input, organizer_id: other },
      { ...input, role: "organizer" },
      { ...input, status: "active" },
      { ...input, capacity: 2147483648 },
      { ...input, speaker: "" },
      { ...input, category: "" },
      { ...input, title: "😀".repeat(201) },
      { ...input, end_at: input.start_at },
      { ...input, registration_deadline: "2020-01-01T00:00:00Z" },
    ])
      await error(await post(bad), 400, "VALIDATION_ERROR");
    const unicode = await post({ ...input, title: "😀".repeat(200) });
    assert.equal(unicode.status, 201);
    assert.equal(state.creates, 2);
    await error(
      await fetch(base + "/api/v1/workshops", {
        method: "POST",
        headers: { ...auth("owner"), "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, description: "a".repeat(262144) }),
      }),
      413,
      "PAYLOAD_TOO_LARGE",
    );
  });
});
test("banner ownership/ID guard precedes multipart, size, MIME and strict field validation", async () => {
  const { deps, state } = fixtures();
  await withServer(createIssue3App(deps), async (base) => {
    const upload = (id, body, headers = auth("owner")) =>
      fetch(base + `/api/v1/workshops/${id}/banner`, {
        method: "POST",
        headers,
        body,
      });
    for (const id of ["0", "abc", "9223372036854775808", "2"])
      await error(await upload(id, "invalid"), 404, "NOT_FOUND");
    await error(await upload("3", "invalid"), 403, "FORBIDDEN");
    await error(await upload("1", "invalid", {}), 401, "UNAUTHENTICATED");
    await error(
      await upload("1", form(png, "image/jpeg")),
      415,
      "UNSUPPORTED_MEDIA_TYPE",
    );
    await error(
      await upload("1", form(Buffer.from("not-an-image"))),
      415,
      "UNSUPPORTED_MEDIA_TYPE",
    );
    await error(
      await upload("1", form(png, "image/png", true)),
      400,
      "VALIDATION_ERROR",
    );
    await error(await upload("1", new FormData()), 400, "VALIDATION_ERROR");
    await error(
      await upload("1", form(Buffer.alloc(5242881))),
      413,
      "FILE_TOO_LARGE",
    );
    const good = await upload("9223372036854775807", form());
    assert.equal(good.status, 201);
    const result = await good.json();
    assert.deepEqual(Object.keys(result.data).sort(), [
      "banner_url",
      "workshop_id",
    ]);
    assert.equal(result.data.workshop_id, "9223372036854775807");
    assert.match(
      state.uploads[0].path,
      /^workshops\/9223372036854775807\/[0-9a-f-]+\.png$/,
    );
    assert.equal(state.deletes.length, 0);
  });
});
test("compensation deletes only a unique upload after confirmed rollback; unknown commit is retained", async () => {
  const { deps, state } = fixtures();
  const service = createWorkshopService(
    deps.workshops,
    deps.storage,
    deps.recordCleanup,
  );
  const file = { bytes: png, mime: "image/png", extension: "png" };
  state.failure = new MutationFailure(
    new ApiError(409, "WORKSHOP_STARTED", "Started"),
    true,
  );
  await assert.rejects(
    service.banner(owner, "1", file),
    (e) => e.code === "WORKSHOP_STARTED",
  );
  assert.equal(state.deletes.length, 1);
  state.failure = new MutationFailure(
    new ApiError(500, "INTERNAL_ERROR", "Unknown"),
    false,
  );
  await assert.rejects(service.banner(owner, "1", file));
  assert.equal(state.deletes.length, 1);
  assert.equal(state.notices.at(-1).reason, "commit-uncertain");
  state.failure = null;
  deps.storage.publicUrl = () => {
    throw new Error("resolver failed after commit");
  };
  await assert.rejects(service.banner(owner, "1", file));
  assert.equal(state.deletes.length, 1);
});
test("cleanup failures and storage uncertainty never report success or expose provider secrets", async () => {
  const { deps, state } = fixtures();
  deps.storage.remove = async () => {
    throw new Error("secret");
  };
  state.failure = new MutationFailure(
    new ApiError(409, "WORKSHOP_CANCELLED", "Cancelled"),
    true,
  );
  const service = createWorkshopService(
    deps.workshops,
    deps.storage,
    deps.recordCleanup,
  );
  await assert.rejects(
    service.banner(owner, "1", {
      bytes: png,
      mime: "image/png",
      extension: "png",
    }),
    (e) => e.code === "WORKSHOP_CANCELLED",
  );
  assert.equal(state.notices[0].reason, "cleanup-failed");
  deps.storage.upload = async () => {
    throw new Error("secret");
  };
  await assert.rejects(
    service.banner(owner, "1", {
      bytes: png,
      mime: "image/png",
      extension: "png",
    }),
    (e) => e.message === "Không thể tải ảnh.",
  );
  assert.equal(state.notices.at(-1).reason, "upload-uncertain");
});
test("SQL repositories use only frozen parameterized RPCs; malformed post-commit output remains uncertain", async () => {
  const calls = [];
  let output = row;
  let failure;
  const db = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (failure) throw failure;
      return { rows: [{ data: output }] };
    },
    async close() {},
  };
  const repo = createWorkshopRepository(db);
  const result = await repo.create(owner, input);
  assert.equal(result.id, row.id);
  assert.equal(
    calls[0].sql,
    "SELECT wms.create_workshop($1::uuid,$2::jsonb) AS data",
  );
  assert.deepEqual(calls[0].params, [owner, JSON.stringify(input)]);
  output = { ...row, banner_path: "workshops/unique.png" };
  await repo.setBanner(owner, "9007199254740993", "workshops/unique.png");
  assert.equal(calls[1].params[1], "9007199254740993");
  output = { ...row, created_at: "2026-12-17T07:00:00.123456+07:00" };
  assert.equal(
    (await repo.create(owner, input)).created_at,
    "2026-12-17T00:00:00.123456Z",
  );
  output = { ...row, organizer_id: other };
  await assert.rejects(
    repo.create(owner, input),
    (e) => e instanceof MutationFailure && !e.rolledBack,
  );
  output = { ...row, id: 9007199254740992 };
  await assert.rejects(
    repo.create(owner, input),
    (e) => e instanceof MutationFailure && !e.rolledBack,
  );
  failure = { code: "W1002", message: "secret SQL" };
  await assert.rejects(
    repo.create(owner, input),
    (e) =>
      e.rolledBack &&
      e.apiError.code === "WORKSHOP_STARTED" &&
      !e.apiError.message.includes("secret"),
  );
  failure = { code: "08006" };
  await assert.rejects(repo.create(owner, input), (e) => !e.rolledBack);
  assert.ok(calls.every((c) => c.sql.startsWith("SELECT wms.")));
});
test("profile SQL NULL stays read-only, unexpected errors map generic, projection mismatch fails closed", async () => {
  let data = null;
  const calls = [];
  const repo = createProfileRepository({
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [{ data }] };
    },
    async close() {},
  });
  assert.equal(await repo.getProfile(owner), null);
  data = { id: owner, display_name: "Name", role: "student" };
  assert.equal((await repo.getProfile(owner)).role, "student");
  data = { ...data, role: "admin" };
  await assert.rejects(
    repo.getProfile(owner),
    (e) => e.code === "INTERNAL_ERROR",
  );
  assert.equal(calls[0].sql, "SELECT wms.get_my_profile($1::uuid) AS data");
});
test("optional auth verifies supplied token without requiring profile; manifest rejects unsafe definitions", async () => {
  const deps = {
    getUser: async (token) => ({
      data: {
        user:
          token === "valid" ? { id: owner, email: "auth@example.test" } : null,
      },
      error: null,
    }),
    getProfile: async () => {
      throw new Error("must not lookup public profile");
    },
  };
  const spec = {
    method: "GET",
    path: "/public",
    auth: "optional",
    handler: [(_r, res) => res.json({ guest: res.locals.actor === null })],
  };
  const routes = composeRoutes([spec], deps);
  await withServer(createApp(routes.router, routes.prepare), async (base) => {
    assert.equal((await fetch(base + "/api/v1/public")).status, 200);
    assert.equal(
      (await fetch(base + "/api/v1/public", { headers: auth("valid") })).status,
      200,
    );
    await error(
      await fetch(base + "/api/v1/public", { headers: auth("bad") }),
      401,
      "UNAUTHENTICATED",
    );
    assert.equal((await fetch(base + "/api/v1/not-an-api")).status, 404);
    assert.equal(
      (
        await fetch(base + "/api/v1/public", {
          method: "OPTIONS",
          headers: {
            Origin: "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
          },
        })
      ).status,
      204,
    );
  });
  await withServer(createApp(routes.router, routes.prepare), async (base) => {
    await error(
      await fetch(base + "/api/v1/public", { headers: { Authorization: "" } }),
      401,
      "UNAUTHENTICATED",
    );
  });
  const unavailable = {
    ...deps,
    getUser: async () => ({
      data: { user: null },
      error: {
        status: 503,
        name: "AuthRetryableFetchError",
        message: "provider internals",
      },
    }),
  };
  const down = composeRoutes([spec], unavailable);
  await withServer(createApp(down.router, down.prepare), async (base) => {
    await error(
      await fetch(base + "/api/v1/public", { headers: auth("valid") }),
      500,
      "INTERNAL_ERROR",
    );
  });
  assert.throws(() => composeRoutes([spec, spec], deps));
  assert.throws(() => composeRoutes([{ ...spec, role: "organizer" }], deps));
});
test("eligibility, bigint and SQLSTATE boundaries", () => {
  for (const value of [
    "",
    "ALL",
    "FACULTY=CNTT;STUDENT_PREFIX=24",
    "STUDENT_PREFIX=aB;FACULTY=Khoa học",
  ])
    assert.ok(validEligibility(value));
  for (const value of [
    "ALL;FACULTY=A",
    "FACULTY=",
    "ROLE=organizer",
    "FACULTY=A;FACULTY=B",
    "faculty=A",
    "STUDENT_PREFIX=x;",
  ])
    assert.equal(validEligibility(value), false);
  for (const id of ["9007199254740993", "9223372036854775807"])
    assert.ok(bigintIdSchema.safeParse(id).success);
  for (const id of ["0", "-1", "01", "9223372036854775808", "1e3", "1.0"])
    assert.equal(bigintIdSchema.safeParse(id).success, false);
  assert.ok(
    createWorkshopSchema.safeParse({
      ...input,
      title: "  😀  ",
      speaker: null,
      eligibility_notes: "",
    }).success,
  );
  for (const [state, { status, code }] of Object.entries(databaseErrors)) {
    const e = mapDatabaseError({ code: state, message: "password" });
    assert.equal(e.status, status);
    assert.equal(e.code, code);
    assert.ok(!e.message.includes("password"));
  }
  for (const code of ["23505", "23514", "W9999", "constructor", "toString"])
    assert.equal(mapDatabaseError({ code }).code, "INTERNAL_ERROR");
});
test("create rejects NUL and unpaired surrogates in every text field before RPC", async () => {
  const {deps,state}=fixtures();
  await withServer(createIssue3App(deps),async base=>{
    for(const key of ['title','description','location','category','speaker','eligibility_notes']){
      for(const invalid of ['x\0y','x\ud800y','x\udfffy','\ud800','\udc00']){
        const value=key==='eligibility_notes'?'FACULTY='+invalid:invalid;
        const body={...input,[key]:value};assert.equal(createWorkshopSchema.safeParse(body).success,false,`${key}: invalid Unicode`);
        await error(await fetch(base+'/api/v1/workshops',{method:'POST',headers:{...auth('owner'),'Content-Type':'application/json'},body:JSON.stringify(body)}),400,'VALIDATION_ERROR');
      }
    }
    assert.equal(state.creates,0);
    const valid={...input,title:'  😀 Tiếng Việt  ',speaker:null,eligibility_notes:'FACULTY=😀'};
    assert.ok(createWorkshopSchema.safeParse(valid).success);
    const response=await fetch(base+'/api/v1/workshops',{method:'POST',headers:{...auth('owner'),'Content-Type':'application/json'},body:JSON.stringify(valid)});
    assert.equal(response.status,201);await response.json();assert.equal(state.creates,1);assert.equal(state.saved[0].data.title,'😀 Tiếng Việt');
  });
});

test("DEC-04 canonical timestamps reject before RPC and preserve microsecond order", async()=>{
 const {validUtcTimestamp,compareUtc}=await import('../dist/shared/validation/timestamps.js');
 const bad=['2099-01-02T00:00Z','2099-01-02T00:00:00+00:00','2099-01-02T00:00:00-00:00','2099-01-02T00:00:00z','2099-01-02T00:00:00.1234567Z','2099-01-02T00:00:00.Z','2099-02-30T00:00:00Z','2100-02-29T00:00:00Z','2099-01-02T24:00:00Z','2099-01-02T00:60:00Z','2099-01-02T00:00:60Z','0000-01-01T00:00:00Z','10000-01-01T00:00:00Z',' 2099-01-02T00:00:00Z','2099-01-02T00:00:00Z\n',null,42];
 const {deps,state}=fixtures();await withServer(createIssue3App(deps),async base=>{
  for(const field of ['start_at','end_at','registration_deadline'])for(const value of bad){
   assert.equal(validUtcTimestamp(value),false);const body={...input,[field]:value};assert.equal(createWorkshopSchema.safeParse(body).success,false);
   await error(await fetch(base+'/api/v1/workshops',{method:'POST',headers:{...auth('owner'),'Content-Type':'application/json'},body:JSON.stringify(body)}),400,'VALIDATION_ERROR');
  }
  assert.equal(state.creates,0);
  for(const value of ['0001-01-01T00:00:00Z','9999-12-31T23:59:59.999999Z','2400-02-29T00:00:00Z',...['','.1','.123','.123456'].map(f=>'2099-01-02T00:00:00'+f+'Z')])assert.equal(validUtcTimestamp(value),true,value);
  assert.equal(compareUtc('2099-01-02T00:00:00.1Z','2099-01-02T00:00:00.100000Z'),0);
  assert.equal(compareUtc('2099-01-02T00:00:00.123456Z','2099-01-02T00:00:00.123457Z'),-1);
  const body={...input,start_at:'2099-01-02T00:00:00.123456Z',end_at:'2099-01-02T00:00:00.123457Z',registration_deadline:'2099-01-02T00:00:00.123456Z'};
  const response=await fetch(base+'/api/v1/workshops',{method:'POST',headers:{...auth('owner'),'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,201);await response.json();assert.equal(state.creates,1);assert.equal(state.saved[0].data.end_at,body.end_at);
  assert.equal(createWorkshopSchema.safeParse({...body,end_at:body.start_at}).success,false);
 });
});

test("null banner URL short-circuits SDK getter", () => {
  const adapter = createBannerStorage({
    get banners() {
      throw new Error("must not access missing bucket");
    },
  });
  assert.equal(adapter.publicUrl(null), null);
  assert.equal(adapter.publicUrl(""), null);
});

async function multipartUpload(base, body, label, path="1", headers=auth("owner")) {
 const [id,query]=path.split('?');
 try { return await fetch(base+`/api/v1/workshops/${id}/banner${query?'?'+query:''}`,{method:'POST',headers,body}); }
 catch(cause){throw new Error(`multipart ${label} transport failed on ${process.platform} ${process.version}: ${cause.cause?.code??cause.code??cause.name}`,{cause});}
}
test("multipart media and query precedence",async()=>{
 const {deps}=fixtures();await withServer(createIssue3App(deps),async base=>{
  await error(await multipartUpload(base,'invalid','media precedence','1?unknown=true'),415,'UNSUPPORTED_MEDIA_TYPE');
  await error(await multipartUpload(base,form(),'query precedence','1?unknown=true'),400,'VALIDATION_ERROR');
 });
});
for(const [format,mime] of [['jpeg','image/jpeg'],['webp','image/webp']])test(`multipart valid ${format} consumes complete response`,async()=>{
 const {deps}=fixtures();await withServer(createIssue3App(deps),async base=>{
  const response=await multipartUpload(base,form(Buffer.from(imageFixtures[format],'base64'),mime),format);assert.equal(response.status,201);await response.json();
 });
});
test("multipart truncated PNG and JPEG return 415",async()=>{
 const {deps}=fixtures();await withServer(createIssue3App(deps),async base=>{
  for(const [bytes,mime,label] of [[png.subarray(0,24),'image/png','truncated PNG'],[Buffer.from([255,216,255,217]),'image/jpeg','truncated JPEG']])await error(await multipartUpload(base,form(bytes,mime),label),415,'UNSUPPORTED_MEDIA_TYPE');
 });
});
test("multipart exact 5 MiB image is accepted",async()=>{
 const {deps,state}=fixtures();await withServer(createIssue3App(deps),async base=>{
    // Valid ancillary PNG text chunk extends a real 1px PNG to exactly the contract limit.
    const { crc32 } = await import("node:zlib");
    const length = 5242880 - png.length - 12;
    const chunk = Buffer.alloc(length + 12);
    chunk.writeUInt32BE(length, 0);
    chunk.write("tEXt", 4);
    chunk.fill(97, 8, 8 + length);
    chunk.write("Note\0", 8);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + length)), 8 + length);
    const exact = Buffer.concat([
      png.subarray(0, png.length - 12),
      chunk,
      png.subarray(-12),
    ]);
    assert.equal(exact.length, 5242880);
    const accepted = await multipartUpload(base,form(exact),"exact-5MiB");
    assert.equal(accepted.status, 201);
    assert.equal(state.uploads.at(-1).file.bytes.length, 5242880);
    await accepted.json();
 });
});
test("multipart oversized complete file and over-framing return 413",async()=>{
 const {deps,state}=fixtures();await withServer(createIssue3App(deps),async base=>{
  for(const [bytes,label] of [[Buffer.alloc(5242881),'file-5MiB-plus-one'],[Buffer.alloc(6*1024*1024),'body-over-framing']])await error(await multipartUpload(base,form(bytes),label),413,'FILE_TOO_LARGE');
  assert.equal(state.uploads.length,0);
 });
});

test("concurrent authenticated requests retain distinct request-scoped identities", async () => {
  const { deps } = fixtures();
  await withServer(createIssue3App(deps), async (base) => {
    const responses = await Promise.all(
      ["owner", "other"].map(
        async (name) =>
          (
            await (
              await fetch(base + "/api/v1/auth/me", { headers: auth(name) })
            ).json()
          ).data,
      ),
    );
    assert.deepEqual(
      responses.map((p) => p.id),
      [owner, other],
    );
  });
});

test("review: committed banner output must contain a URL; never compensate a committed object", async () => {
  const { deps, state } = fixtures();
  for (const value of [null, "", " ", "not-a-url"]) {
    deps.storage.publicUrl = () => value;
    const service = createWorkshopService(
      deps.workshops,
      deps.storage,
      deps.recordCleanup,
    );
    await assert.rejects(
      service.banner(owner, "1", {
        bytes: png,
        mime: "image/png",
        extension: "png",
      }),
      (e) => e.code === "INTERNAL_ERROR",
    );
  }
  assert.equal(state.deletes.length, 0);
  assert.equal(
    state.notices.filter((n) => n.reason === "commit-uncertain").length,
    4,
  );
});

test("DEC-04 preserve microsecond ordering and reject precision beyond six digits", () => {
  const start = "2099-01-02T00:00:00.123456Z";
  assert.ok(
    createWorkshopSchema.safeParse({
      ...input,
      start_at: start,
      end_at: "2099-01-02T00:00:00.123457Z",
      registration_deadline: "2099-01-02T00:00:00.123455Z",
    }).success,
  );
  assert.equal(
    createWorkshopSchema.safeParse({
      ...input,
      start_at: start,
      end_at: "2099-01-02T00:00:00.123455Z",
    }).success,
    false,
  );
  assert.equal(
    createWorkshopSchema.safeParse({
      ...input,
      start_at: start,
      registration_deadline: "2099-01-02T00:00:00.123457Z",
    }).success,
    false,
  );
  assert.equal(
    createWorkshopSchema.safeParse({
      ...input,
      start_at: start,
      registration_deadline: "2099-01-02T00:00:00.1234560Z",
    }).success,
    false,
  );
});

test("F01 activation handshake is minimal/no-store and does not change health semantics", async () => {
  await withServer(createApp(), async (base) => {
    const response = await fetch(base + "/config/issue3");
    assert.deepEqual(await response.json(), { enabled: false });
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await (await fetch(base + "/health")).json(), {
      data: { status: "ok" },
    });
  });
  const { deps } = fixtures();
  await withServer(createIssue3App(deps), async (base) => {
    assert.deepEqual(await (await fetch(base + "/config/issue3")).json(), {
      enabled: true,
    });
  });
});

test("F05 corrupt image rejection never uploads or calls mutation RPC; bounded HTTP admission cleans up", async () => {
  const { deps, state } = fixtures();
  let mutations = 0;
  const original = deps.workshops.setBanner;
  deps.workshops.setBanner = async (...args) => {
    mutations++;
    return original(...args);
  };
  const { bannerRequestBudget } =
    await import("../dist/shared/resources/bannerBudget.js");
  await withServer(createIssue3App(deps), async (base) => {
    const upload = (bytes) =>
      fetch(base + "/api/v1/workshops/1/banner", {
        method: "POST",
        headers: auth("owner"),
        body: form(bytes),
      });
    const corrupt = Buffer.from(png);
    corrupt[corrupt.length - 1] ^= 255;
    await error(await upload(corrupt), 415, "UNSUPPORTED_MEDIA_TYPE");
    assert.equal(state.uploads.length, 0);
    assert.equal(mutations, 0);
    const releases = [];
    deps.storage.upload = async () => {
      state.uploads.push({});
      await new Promise((resolve) => releases.push(resolve));
    };
    const finished = [];
    const requests = Array.from({ length: 5 }, () =>
      upload(png).then((response) => {
        finished.push(response.status);
        return response.status;
      }),
    );
    try {
      const deadline = Date.now() + 8000;
      while (finished.length < 3 && Date.now() < deadline)
        await new Promise((r) => setTimeout(r, 10));
      assert.equal(finished.length, 3);
      assert.ok(finished.every((status) => status === 500));
      assert.equal(state.uploads.length, 2);
      assert.equal(bannerRequestBudget.snapshot().active, 2);
    } finally {
      releases.forEach((resolve) => resolve());
    }
    const statuses = await Promise.all(requests);
    assert.equal(statuses.filter((s) => s === 201).length, 2);
    assert.equal(statuses.filter((s) => s === 500).length, 3);
    assert.equal(mutations, 2);
    assert.deepEqual(bannerRequestBudget.snapshot(), { active: 0, queued: 0 });
  });
});
