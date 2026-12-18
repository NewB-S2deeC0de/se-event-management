import assert from "node:assert/strict";
import { test } from "node:test";
import { verifiedTestTarget, integrationConfig } from "./support/targets.mjs";
const project = "abcdefghijklmnopqrst";
const other = "zyxwvutsrqponmlkjihg";
const direct = `postgresql://wms_app_runtime:fixture@db.${project}.supabase.co:5432/postgres?sslmode=verify-full`;
const auth = `https://${project}.supabase.co`;
const config = {
  WMS_TEST_RUNTIME_DB_URL: direct,
  WMS_TEST_PROJECT_REF: project,
  WMS_TEST_SUPABASE_URL: auth,
  WMS_TEST_SUPABASE_ANON_KEY: "fixture",
  WMS_TEST_STUDENT_TOKEN: "fixture-student",
  WMS_TEST_ORGANIZER_TOKEN: "fixture-organizer",
  WMS_TEST_STUDENT_ID: "11111111-1111-4111-8111-111111111111",
  WMS_TEST_ORGANIZER_ID: "22222222-2222-4222-8222-222222222222",
  WMS_ALLOW_TEST_MUTATIONS: "true",
  WMS_TEST_FOUNDATION_VERIFIED: "true",
};
test("F04 accepts only exact supported TEST database/Auth identities", () => {
  assert.equal(
    verifiedTestTarget({ project, databaseUrl: direct, authUrl: auth })
      .transport,
    "direct",
  );
  for (const port of ["5432", "6543"])
    assert.ok(
      verifiedTestTarget({
        project,
        databaseUrl: `postgres://wms_app_runtime.${project}:fixture@aws-0-ap-southeast-1.pooler.supabase.com:${port}/postgres`,
        authUrl: auth,
      }),
    );
  for (const databaseUrl of [
    direct.replace(project, other),
    direct.replace(".supabase.co", ".supabase.co.evil.test"),
    direct.replace(`db.${project}`, `${project}.evil`),
    direct.replace("wms_app_runtime:", "postgres:"),
    direct + "&host=evil.test",
    direct + "&user=postgres",
    direct.replace("/postgres", "/another"),
    `postgres://wms_app_runtime.${other}:x@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`,
  ])
    assert.throws(
      () => verifiedTestTarget({ project, databaseUrl, authUrl: auth }),
      (e) => e.code === "TEST_TARGET_MISMATCH",
    );
  for (const authUrl of [
    auth.replace(project, other),
    auth + ".evil.test",
    auth + "/auth/v1",
    auth + "?project=" + project,
    auth.replace("https:", "http:"),
  ])
    assert.throws(() =>
      verifiedTestTarget({ project, databaseUrl: direct, authUrl }),
    );
});
test("F04 rejects arbitrary localhost backend and missing prerequisites before any mutation", async () => {
  let launches = 0;
  let mutations = 0;
  const run = (env) => {
    integrationConfig(env);
    launches++;
    mutations++;
  };
  for (const env of [
    {},
    { ...config, WMS_TEST_API_URL: "http://localhost:3000/api/v1" },
    { ...config, WMS_TEST_SUPABASE_URL: `https://${other}.supabase.co` },
    { ...config, WMS_TEST_FOUNDATION_VERIFIED: "false" },
    { ...config, WMS_TEST_ORGANIZER_ID: config.WMS_TEST_STUDENT_ID },
  ])
    assert.throws(() => run(env));
  assert.equal(launches, 0);
  assert.equal(mutations, 0);
  assert.ok(integrationConfig(config));
});

test("F04 actual harness exits before contacting arbitrary server or mismatched DB/Auth targets", async () => {
  const { createServer } = await import("node:http");
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  let requests = 0;
  const server = createServer((_req, res) => {
    requests++;
    res.end("{}");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const cases = [
      {
        ...config,
        WMS_TEST_API_URL: `http://127.0.0.1:${server.address().port}/api/v1`,
      },
      { ...config, WMS_TEST_SUPABASE_URL: `https://${other}.supabase.co` },
      { ...config, WMS_TEST_RUNTIME_DB_URL: direct.replace(project, other) },
    ];
    for (const env of cases) {
      await assert.rejects(
        promisify(execFile)(process.execPath, ["test/runtime-issue3.mjs"], {
          cwd: new URL("..", import.meta.url),
          env: { ...process.env, ...env },
          timeout: 5000,
        }),
        (e) => e.code === 2 && JSON.parse(e.stdout.trim()).status === "BLOCKED",
      );
    }
    assert.equal(requests, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
