import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { denied, owner } from "@/db/account";
import { channels, productReturns, products, sales, stockEntries } from "@/db/schema";
import { currentStore } from "@/db/store";
import { fail, whole } from "@/db/stock";

export const dynamic = "force-dynamic";

type Event = { type: "stock" | "sale" | "return"; at: Date; quantity: number; orderId: string; awb: string; channel: string; note: string; kind: string; mine: boolean };

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const id = whole(new URL(request.url).searchParams.get("productId"));
    if (!Number.isInteger(id)) return fail("Choose a product.");
    const [product] = await db.select({ id: products.id, name: products.name, variant: products.variant, sku: products.sku }).from(products).where(and(eq(products.id, id), eq(products.ownerId, ownerId)));
    if (!product) return fail("Product not found.", 404);
    const storeId = (await currentStore(request, ownerId)).id;
    const [entries, saleRows, returnRows] = await Promise.all([
      db.select({ quantity: stockEntries.quantity, note: stockEntries.note, at: stockEntries.createdAt }).from(stockEntries).where(eq(stockEntries.productId, id)),
      db.select({ quantity: sales.quantity, orderId: sales.orderId, awb: sales.awb, channel: channels.name, at: sales.createdAt, storeId: sales.storeId })
        .from(sales).innerJoin(channels, eq(sales.channelId, channels.id)).where(eq(sales.productId, id)),
      db.select({ quantity: productReturns.quantity, orderId: productReturns.orderId, awb: productReturns.rmpNumber, channel: channels.name, kind: productReturns.kind, at: productReturns.createdAt })
        .from(productReturns).innerJoin(channels, eq(productReturns.channelId, channels.id)).where(and(eq(productReturns.productId, id), eq(productReturns.storeId, storeId))),
    ]);
    const events: Event[] = [
      ...entries.map((e) => ({ type: "stock" as const, at: e.at, quantity: e.quantity, orderId: "", awb: "", channel: "", note: e.note, kind: "", mine: true })),
      ...saleRows.map((e) => ({ type: "sale" as const, at: e.at, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: "", mine: e.storeId === storeId })),
      ...returnRows.map((e) => ({ type: "return" as const, at: e.at, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: e.kind, mine: true })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());

    // Stock counts every store. The list and totals show only this store's orders.
    let balance = 0;
    const totals = { added: 0, removed: 0, sold: 0, returned: 0, inStock: 0 };
    const byChannel = new Map<string, { name: string; sold: number; returned: number }>();
    const timeline = events.map((e) => {
      if (e.type === "stock") { balance += e.quantity; if (e.quantity > 0) totals.added += e.quantity; else totals.removed -= e.quantity; }
      if (e.type === "sale") balance -= e.quantity;
      if (e.type !== "stock" && e.mine) {
        const row = byChannel.get(e.channel) ?? { name: e.channel, sold: 0, returned: 0 };
        if (e.type === "sale") { row.sold += e.quantity; totals.sold += e.quantity; } else { row.returned += e.quantity; totals.returned += e.quantity; }
        byChannel.set(e.channel, row);
      }
      return { ...e, at: e.at.toISOString(), balance: e.type === "return" ? null : balance };
    }).filter((e) => e.mine);
    totals.inStock = balance;
    return Response.json({ product, totals, channels: [...byChannel.values()].sort((a, b) => b.sold - a.sold), events: timeline.reverse().slice(0, 1000) });
  } catch (error) {
    console.error(error);
    return fail("Could not load the history.", 500);
  }
}
