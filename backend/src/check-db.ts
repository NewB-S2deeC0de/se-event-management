import { createDatabase } from "./config/db.js";

const connectionString = process.env.DATABASE_URL?.trim();

if (!connectionString) {
  console.error("Missing DATABASE_URL in backend/.env.");
  process.exit(1);
}

const db = createDatabase(connectionString);
const expectedId = "9007199254740993";

try {
  const result = await db.query<{ id: string }>(
    "SELECT $1::bigint AS id",
    [expectedId],
  );

  if (result.rows[0]?.id !== expectedId) {
    throw new Error("PostgreSQL bigint was not returned as an exact string.");
  }

  console.log("OK: PostgreSQL connected and bigint ID stayed exact.");
} catch (error) {
  const code = error instanceof Error && "code" in error
    ? String(error.code)
    : "UNKNOWN";

  console.error(`Database check failed (${code}).`);
  process.exitCode = 1;
} finally {
  await db.close();
}