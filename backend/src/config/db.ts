import { observeConnection, ordinaryServerError, trackConnection } from "./connectionLifecycle.js";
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
      trackConnection(client);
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
      const lifecycle = observeConnection(client);
      const deadline = Date.now() + queryMs;
      let released = false;
      try {
        const result = await client.query<Row>({ text: sql, values: [...params], query_timeout: queryMs } as pg.QueryConfig & { query_timeout: number });
        if (await lifecycle.idleBefore(deadline)) { client.release(); released = true; }
        else { released = true; await lifecycle.retire(); }
        return result;
      } catch (error) {
        if (!released) {
          if (ordinaryServerError(error) && await lifecycle.idleBefore(deadline)) {
            client.release(); released = true;
          } else {
            released = true;
            try { await lifecycle.retire(); } catch { /* preserve original failure */ }
          }
        }
        throw error;
      } finally {
        lifecycle.dispose();
      }
    },

    close() {
      return pool.end();
    },
  };
}