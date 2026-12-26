import { denied, owner } from "@/db/account";
import { movements } from "@/db/movements";
import { currentStore } from "@/db/store";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

const day = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00+05:30").getTime() : NaN);

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const query = new URL(request.url).searchParams;
    const start = day(query.get("from")) || 0;
    const last = day(query.get("to"));
    const end = Number.isNaN(last) ? Infinity : last + 86400000;
    const productId = Number(query.get("productId")) || 0;
    const storeId = (await currentStore(request, ownerId)).id;
    const { items, events } = await movements(ownerId, storeId);
    const rows = new Map(items.filter((p) => !productId || p.id === productId).map((p) => [p.id, { id: p.id, product: p.variant ? p.name + " · " + p.variant : p.name, sku: p.sku, opening: 0, added: 0, sold: 0, other: 0, returned: 0, closing: 0 }]));
    const byChannel = new Map<string, { name: string; sold: number; returned: number }>();
    const list = [];
    for (const e of events) {
      const row = rows.get(e.productId);
      const at = e.at.getTime();
      if (!row || at >= end) continue;
      if (e.type !== "return") row.closing = e.balance;
      if (at < start) { if (e.type !== "return") row.opening = e.balance; continue; }
      if (e.type === "stock") row.added += e.quantity;
      else if (!e.mine) row.other += e.quantity;
      else {
        const channel = byChannel.get(e.channel) ?? { name: e.channel, sold: 0, returned: 0 };
        if (e.type === "sale") { row.sold += e.quantity; channel.sold += e.quantity; }
        else { row.returned += e.quantity; channel.returned += e.quantity; }
        byChannel.set(e.channel, channel);
      }
      if (e.mine) list.push({ ...e, at: e.at.toISOString(), product: row.product, sku: row.sku, balance: e.type === "return" ? null : e.balance });
    }
    return Response.json({ products: [...rows.values()], channels: [...byChannel.values()], events: list.reverse().slice(0, 2000) });
  } catch (error) {
    console.error(error);
    return fail("Could not load the history.", 500);
  }
}
