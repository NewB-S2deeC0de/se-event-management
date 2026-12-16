import pg, { type QueryResultRow } from "pg";

export function createDatabase(connectionString: string) {
  if (!connectionString.trim()) {
    throw new Error("DATABASE_URL is required.");
  }

  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    async onConnect(client) {
      const { rows } = await client.query<{ runtime: boolean }>(
        `SELECT current_user = 'wms_app_runtime' AND session_user = 'wms_app_runtime'
            AND NOT EXISTS (
              SELECT 1 FROM pg_catalog.pg_roles
              WHERE (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)
                AND pg_catalog.pg_has_role(current_user, oid, 'MEMBER')
            ) AS runtime`,
      );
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
    query<Row extends QueryResultRow>(
      sql: string,
      params: readonly unknown[] = [],
    ) {
      return pool.query<Row>(sql, [...params]);
    },

    close() {
      return pool.end();
    },
  };
}