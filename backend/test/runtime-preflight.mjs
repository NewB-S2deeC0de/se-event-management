// Read-only TEST catalog inventory, never a substitute for actual runtime-login PoCs.
import pg from "pg";
const url = process.env.WMS_TEST_DB_URL;
const project = process.env.WMS_TEST_PROJECT_REF;
if (!url || !project || process.env.WMS_ALLOW_TEST_INVENTORY !== "true") {
  console.log(
    "BLOCKED: explicit test inventory opt-in, test project ref and DB URL required.",
  );
  process.exit(2);
}
let connection;
try {
  const parsed = new URL(url);
  if (
    !parsed.hostname.includes(project) &&
    !decodeURIComponent(parsed.username).includes(project)
  )
    throw Object.assign(new Error("Target not matched to test project."), {
      code: "TEST_TARGET_MISMATCH",
    });
  connection = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
  });
  await connection.connect();
  await connection.query("BEGIN READ ONLY");
  const identity = await connection.query(
    "SELECT current_user='wms_app_runtime' AND session_user='wms_app_runtime' AS runtime, current_setting('server_version') AS version",
  );
  const roles = await connection.query(
    "SELECT rolname, rolcanlogin, rolbypassrls, rolsuper FROM pg_catalog.pg_roles WHERE rolname IN ('wms_app_runtime','wms_read_owner','wms_mutation_owner','wms_auth_provision_owner') ORDER BY rolname",
  );
  const routines = await connection.query(
    "SELECT p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) AS args, p.prosecdef, p.provolatile FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='wms' ORDER BY p.proname",
  );
  const tables = await connection.query(
    "SELECT c.relname,c.relrowsecurity FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('users','workshops','registrations','waiting_list') ORDER BY c.relname",
  );
  const provisioning = await connection.query(
    "SELECT t.tgname FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='auth' AND c.relname='users' AND NOT t.tgisinternal ORDER BY t.tgname",
  );
  await connection.query("ROLLBACK");
  console.log(
    JSON.stringify(
      {
        scope: "TEST read-only catalog, no application data",
        identity: identity.rows[0],
        roles: roles.rows,
        routines: routines.rows,
        tables: tables.rows,
        authTriggers: provisioning.rows,
        conclusion: "Inventory only. POC-01–04/06 NOT VERIFIED.",
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      status: "BLOCKED",
      code:
        typeof error?.code === "string"
          ? error.code
          : /timeout/i.test(error?.message ?? "")
            ? "TEST_CONNECTION_TIMEOUT"
            : "TEST_INVENTORY_FAILED",
    }),
  );
  process.exitCode = 2;
} finally {
  await connection?.end().catch(() => {});
}
