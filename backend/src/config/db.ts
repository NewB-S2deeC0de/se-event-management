import { deadlines, milliseconds } from "./deadlines.js";
import pg, { type QueryResultRow } from "pg";

export function createDatabase(connectionString: string, queryMs = deadlines.database) {
  if (!connectionString.trim()) {
    throw new Error("DATABASE_URL is required.");
  }

  milliseconds(queryMs, 10000);
  const pool = new pg.Pool({
    query_timeout: queryMs,
    connectionString,
    connectionTimeoutMillis: 5000,
    async onConnect(client) {
      const { rows } = await client.query<{ runtime: boolean }>({
        query_timeout: queryMs,
        text: `SELECT current_user = 'wms_app_runtime' AND session_user = 'wms_app_runtime'
            AND NOT EXISTS (
              SELECT 1 FROM pg_catalog.pg_roles
              WHERE (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)
                AND pg_catalog.pg_has_role(current_user, oid, 'MEMBER')
            ) AS runtime`,
      } as pg.QueryConfig & { query_timeout: number });
      if (!rows[0]?.runtime) {
        throw Object.assign(new Error("DATABASE_URL must use the wms_app_runtime login."), {
          code: "INVALID_DATABASE_ROLE",
        });
      }
    },
  });

  pool.on("error", () => {
    console.error("An idle PostgreSQL connection was lost.");
  });

  return {
    async query<Row extends QueryResultRow>(
      sql: string,
      params: readonly unknown[] = [],
    ) {
      const client = await pool.connect();
      let retired = false;
      try {
        return await client.query<Row>({ text: sql, values: [...params], query_timeout: queryMs } as pg.QueryConfig & { query_timeout: number });
      } catch (error) {
        // A client-side deadline is NOT proof of server rollback. Retire and
        // await local socket termination before releasing this operation.
        retired = true;
        try { await client.end(); } finally { client.release(true); }
        throw error;
      } finally {
        if (!retired) client.release();
      }
    },

    close() {
      return pool.end();
    },
  };
}