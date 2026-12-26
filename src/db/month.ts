import { sql } from "drizzle-orm";

// Midnight on the 1st of this month, India time.
export const monthStart = sql.raw("(date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')");
