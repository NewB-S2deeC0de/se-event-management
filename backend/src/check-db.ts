import { createDatabase } from "./config/db.js";

const connectionString = process.env.DATABASE_URL?.trim();

if (!connectionString) {
  console.error("Missing DATABASE_URL in backend/.env.");
  process.exit(1);
}

const db = createDatabase(connectionString);

async function checkRuntime() {
  const expectedId = "9007199254740993";
  const result = await db.query<{ id: string; can_execute: boolean }>(
    "SELECT $1::bigint AS id, pg_catalog.length($2::text) = 3 AS can_execute",
    [expectedId, "wms"],
  );
  const check = result.rows[0];
  if (check?.id !== expectedId || !check.can_execute) {
    console.error("Expected an exact bigint and built-in EXECUTE access.");
    process.exitCode = 1;
    return;
  }

  const tables = await db.query<{ owns_or_can_write: boolean }>(
    `SELECT pg_catalog.pg_has_role(current_user, c.relowner, 'MEMBER')
        OR pg_catalog.has_table_privilege(current_user, c.oid, 'DELETE, TRUNCATE')
        OR pg_catalog.has_any_column_privilege(current_user, c.oid, 'INSERT, UPDATE')
        AS owns_or_can_write
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname = ANY($1::text[])`,
    [["users", "workshops", "registrations", "waiting_list"]],
  );
  if (tables.rows.length !== 4 || tables.rows.some((table) => table.owns_or_can_write)) {
    console.error("Expected four WMS tables with no runtime ownership or direct DML grants.");
    process.exitCode = 1;
    return;
  }

  console.log("OK: PostgreSQL runtime role connected and bigint ID stayed exact.");
  console.log("OK: catalog SELECT and built-in function EXECUTE passed.");
  console.log("OK: no ownership or direct DML privileges on the four WMS tables.");
}

try {
  await checkRuntime();
} catch (error) {
  const code = error instanceof Error && "code" in error ? String(error.code) : "UNKNOWN";
  console.error(`Database check failed (${code}).`);
  process.exitCode = 1;
} finally {
  await db.close();
}
