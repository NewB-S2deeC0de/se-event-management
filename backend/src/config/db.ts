import pg, { type QueryResultRow } from "pg";

export function createDatabase(connectionString: string) {
  if (!connectionString.trim()) {
    throw new Error("DATABASE_URL is required.");
  }

  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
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