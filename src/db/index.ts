import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & { __shelfPool?: Pool };
const local = /@(localhost|127\.0\.0\.1)/.test(databaseUrl);

export const pool =
  globalForDb.__shelfPool ??
  new Pool({
    connectionString: databaseUrl,
    max: 3, // serverless: keep few connections per instance
    // Encrypted; the server certificate is not verified.
    ssl: local ? undefined : { rejectUnauthorized: false },
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__shelfPool = pool;
}

export const db = drizzle(pool);

// Idle connections can be closed by the database; log it instead of crashing.
pool.on("error", (error) => console.error(error));