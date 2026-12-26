import { currentStore } from "@/db/store";
import { denied, owner } from "@/db/account";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

type Row = { label: string; units: number; n: number };
const rows = async (query: ReturnType<typeof sql>) => (await db.execute(query)).rows as unknown as Row[];
const label = sql`concat(p.name, case when p.variant <> '' then ' · ' || p.variant else '' end)`;

// Last 30 days.
export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const storeId = (await currentStore(request, ownerId)).id;
    const [salesByChannel, salesByProduct, returnsByChannel, returnsByProduct, orders, low] = await Promise.all([
      rows(sql`select c.name as label, sum(s.quantity)::int as units, count(*)::int as n from sales s join channels c on c.id = s.channel_id where s.store_id = ${storeId} and s.created_at > now() - interval '30 days' group by c.name order by units desc`),
      rows(sql`select ${label} as label, sum(s.quantity)::int as units, count(*)::int as n from sales s join products p on p.id = s.product_id where s.store_id = ${storeId} and s.created_at > now() - interval '30 days' group by p.id order by units desc limit 8`),
      rows(sql`select c.name as label, sum(r.quantity)::int as units, count(*)::int as n from product_returns r join channels c on c.id = r.channel_id where r.store_id = ${storeId} and r.created_at > now() - interval '30 days' group by c.name order by units desc`),
      rows(sql`select ${label} as label, sum(r.quantity)::int as units, count(*)::int as n from product_returns r join products p on p.id = r.product_id where r.store_id = ${storeId} and r.created_at > now() - interval '30 days' group by p.id order by units desc limit 8`),
      rows(sql`select 'orders' as label, count(distinct order_id)::int as units, 0 as n from sales where store_id = ${storeId} and created_at > now() - interval '30 days'`),
      rows(sql`select 'low' as label, count(*)::int as units, 0 as n from products p where p.owner_id = ${ownerId} and (coalesce((select sum(quantity) from stock_entries where product_id = p.id), 0) - coalesce((select sum(quantity) from sales where product_id = p.id), 0)) <= 5`),
    ]);
    const sum = (list: Row[]) => list.reduce((total, row) => total + Number(row.units), 0);
    return Response.json({
      soldUnits: sum(salesByChannel),
      orders: Number(orders[0]?.units ?? 0),
      returnedUnits: sum(returnsByChannel),
      lowStock: Number(low[0]?.units ?? 0),
      salesByChannel, salesByProduct, returnsByChannel, returnsByProduct,
    });
  } catch (error) {
    console.error(error);
    return fail("Could not load the overview.", 500);
  }
}