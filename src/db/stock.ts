import { sql } from "drizzle-orm";


// Stock on hand = everything added minus everything sold.
// The table names are written out in full on purpose. Drizzle drops the table
// name from columns in single-table queries, which made the old version compare
// against the wrong "id" and always return 0.
// The argument is kept (and ignored) so existing calls like onHandSql(products.id)
// still work without changes. This assumes the outer query reads FROM "products".
export const onHandSql = (_productId?: unknown) =>
  sql<number>`(
    coalesce((select sum(se.quantity) from stock_entries se where se.product_id = "products"."id"), 0)
    - coalesce((select sum(s.quantity) from sales s where s.product_id = "products"."id"), 0)
  )::int`;


export function isDuplicate(error: unknown) {
  const cause = (error as { cause?: { code?: string } })?.cause ?? (error as { code?: string });
  return cause?.code === "23505";
}


export const fail = (error: string, status = 400) => Response.json({ error }, { status });
export const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
export const whole = (value: unknown) => (typeof value === "number" || typeof value === "string" ? Number(value) : NaN);