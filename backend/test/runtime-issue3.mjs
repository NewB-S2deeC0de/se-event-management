// Opt-in Issue #3 integration scaffold. Requires approved Foundation + isolated TEST actors.
// Run only after POC-01–04 and relevant POC-06 subchecks have evidence.
import assert from "node:assert/strict";
import { createDatabase } from "../dist/config/db.js";
const required = [
  "WMS_TEST_RUNTIME_DB_URL",
  "WMS_TEST_PROJECT_REF",
  "WMS_TEST_API_URL",
  "WMS_TEST_STUDENT_TOKEN",
  "WMS_TEST_ORGANIZER_TOKEN",
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length || process.env.WMS_ALLOW_TEST_MUTATIONS !== "true") {
  console.log(
    JSON.stringify({
      status: "BLOCKED",
      missing,
      reason:
        "Requires approved test fixtures, runtime login, and explicit mutation opt-in.",
    }),
  );
  process.exit(2);
}
const connection = new URL(process.env.WMS_TEST_RUNTIME_DB_URL);
const project = process.env.WMS_TEST_PROJECT_REF;
if (
  !connection.hostname.includes(project) &&
  !decodeURIComponent(connection.username).includes(project)
)
  throw Error("Test project target mismatch.");
const base = process.env.WMS_TEST_API_URL.replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+\/api\/v1$/.test(base))
  throw Error(
    "Integration scaffold expects a local backend connected to TEST.",
  );
const db = createDatabase(process.env.WMS_TEST_RUNTIME_DB_URL);
const token = {
  student: process.env.WMS_TEST_STUDENT_TOKEN,
  organizer: process.env.WMS_TEST_ORGANIZER_TOKEN,
};
async function request(path, role, options = {}) {
  const headers = new Headers(options.headers);
  if (role) headers.set("Authorization", `Bearer ${token[role]}`);
  return fetch(base + path, {
    ...options,
    headers,
    signal: AbortSignal.timeout(15000),
  });
}
let createdId;
try {
  await db.query("SELECT 1"); // createDatabase verifies current_user AND session_user and privileged memberships.
  for (const table of ["users", "workshops", "registrations", "waiting_list"]) {
    await assert.rejects(
      db.query(`SELECT 1 FROM public.${table} LIMIT 0`),
      (e) => e.code === "42501",
    );
  }
  for (const role of ["student", "organizer"]) {
    const response = await request("/auth/me", role);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.role, role);
    assert.ok(data.id && data.email);
  }
  assert.equal((await request("/auth/me", null)).status, 401);
  const input = {
    title: "Issue3 TEST acceptance fixture",
    description:
      "Isolated test fixture; cleanup through approved maintenance procedure.",
    location: "Test",
    category: "Test",
    capacity: 1,
    start_at: new Date(Date.now() + 86400000).toISOString(),
    end_at: new Date(Date.now() + 90000000).toISOString(),
    registration_deadline: new Date(Date.now() + 3600000).toISOString(),
  };
  const post = (role, body) =>
    request("/workshops", role, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await post("student", input)).status, 403);
  assert.equal(
    (
      await post("organizer", {
        ...input,
        organizer_id: "11111111-1111-4111-8111-111111111111",
      })
    ).status,
    400,
  );
  const created = await post("organizer", input);
  assert.equal(created.status, 201);
  const { data } = await created.json();
  createdId = data.id;
  assert.equal(typeof createdId, "string");
  assert.equal(data.confirmed_count, 0);
  assert.equal(data.remaining_slots, 1);
  assert.equal(data.banner_url, null);
  assert.equal(data.event_status, "active");
  assert.equal(data.registration_status, "open");
  assert.equal("banner_path" in data, false);
  // Record only non-secret fixture ID for authorized cleanup; never print profiles or tokens.
  console.log(
    JSON.stringify({
      status: "PASS",
      scope: "Issue3 runtime HTTP subset; NOT full G2/G3",
      createdFixtureId: createdId,
      cleanup:
        "Retain fixture for review; approved maintenance owner must clean up. Banner/provisioning/concurrency still require separate evidence.",
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      status: "FAIL",
      code:
        typeof error?.code === "string"
          ? error.code
          : "RUNTIME_ASSERTION_FAILED",
      createdFixtureId: createdId,
    }),
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
