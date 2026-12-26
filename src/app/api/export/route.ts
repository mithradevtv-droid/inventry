import { denied, owner } from "@/db/account";
import { currentStore } from "@/db/store";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { fail } from "@/db/stock";


export const dynamic = "force-dynamic";


// Works with both node-postgres ({ rows }) and postgres-js (plain array) drivers.
async function rowsOf<T>(query: ReturnType<typeof sql>) {
  const result = await db.execute(query);
  return (Array.isArray(result) ? result : (result as unknown as { rows: T[] }).rows) as T[];
}


// Quote every cell, and stop spreadsheets from running text that starts with = + - @ as a formula.
function cell(value: string | number) {
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}


export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  const storeId = (await currentStore(request, ownerId)).id;
  try {
    const items = await rowsOf<{ id: number; name: string; variant: string; sku: string; added: number; sold: number; returned: number; available: number }>(sql`
      select p.id, p.name, p.variant, p.sku,
        coalesce((select sum(se.quantity) from stock_entries se where se.product_id = p.id), 0)::int as added,
        coalesce((select sum(s.quantity) from sales s where s.product_id = p.id and s.store_id = ${storeId}), 0)::int as sold,
        coalesce((select sum(r.quantity) from product_returns r where r.product_id = p.id and r.store_id = ${storeId}), 0)::int as returned,
        (coalesce((select sum(quantity) from stock_entries where product_id = p.id), 0) - coalesce((select sum(quantity) from sales where product_id = p.id), 0))::int as available
      from products p where p.owner_id = ${ownerId}
      order by p.name, p.variant`);
    const channels = await rowsOf<{ id: number; name: string }>(sql`select id, name from channels where store_id = ${storeId} order by name`);
    const soldBy = await rowsOf<{ product_id: number; channel_id: number; units: number }>(
      sql`select product_id, channel_id, sum(quantity)::int as units from sales where store_id = ${storeId} group by product_id, channel_id`);
    const returnedBy = await rowsOf<{ product_id: number; channel_id: number; units: number }>(
      sql`select product_id, channel_id, sum(quantity)::int as units from product_returns where store_id = ${storeId} group by product_id, channel_id`);


    const key = (p: number, c: number) => `${p}:${c}`;
    const sold = new Map(soldBy.map((r) => [key(r.product_id, r.channel_id), Number(r.units)]));
    const returned = new Map(returnedBy.map((r) => [key(r.product_id, r.channel_id), Number(r.units)]));


    const header = [
      "Product", "Variant", "SKU", "Total units (stock added)", "Units sold", "Units available", "Units returned",
      ...channels.map((c) => `Sold - ${c.name}`),
      ...channels.map((c) => `Returned - ${c.name}`),
    ];


    const totals = new Array(header.length - 3).fill(0) as number[];
    const lines = items.map((p) => {
      const nums = [
        Number(p.added), Number(p.sold), Number(p.available), Number(p.returned),
        ...channels.map((c) => sold.get(key(p.id, c.id)) ?? 0),
        ...channels.map((c) => returned.get(key(p.id, c.id)) ?? 0),
      ];
      nums.forEach((n, i) => (totals[i] += n));
      return [cell(p.name), cell(p.variant), cell(p.sku), ...nums.map(cell)].join(",");
    });


    const csv = [header.map(cell).join(","), ...lines, [cell("TOTAL"), cell(""), cell(""), ...totals.map(cell)].join(",")].join("\r\n");
    const date = new Date().toISOString().slice(0, 10);
    return new Response("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sreevel-inventory-${date}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(error);
    return fail("Could not export the data.", 500);
  }
}