import { sql } from "drizzle-orm";

// Stock on hand = everything added minus everything sold.
export const onHandSql = (productId: unknown) =>
  sql<number>`(coalesce((select sum(quantity) from stock_entries where product_id = ${productId}), 0)
    - coalesce((select sum(quantity) from sales where product_id = ${productId}), 0))::int`;

export function isDuplicate(error: unknown) {
  const cause = (error as { cause?: { code?: string } })?.cause ?? (error as { code?: string });
  return cause?.code === "23505";
}

export const fail = (error: string, status = 400) => Response.json({ error }, { status });
export const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
export const whole = (value: unknown) => (typeof value === "number" || typeof value === "string" ? Number(value) : NaN);