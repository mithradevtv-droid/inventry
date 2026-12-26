import { asc, eq } from "drizzle-orm";
import { db } from "./index";
import { channels, productReturns, products, sales, stockEntries } from "./schema";

export type Movement = { type: "stock" | "sale" | "return"; at: Date; productId: number; quantity: number; orderId: string; awb: string; channel: string; note: string; kind: string; mine: boolean; balance: number };

// Stock is shared by all stores. "mine" marks what belongs to the current store.
export async function movements(ownerId: string, storeId: number) {
  const [items, entries, saleRows, returnRows] = await Promise.all([
    db.select({ id: products.id, name: products.name, variant: products.variant, sku: products.sku }).from(products).where(eq(products.ownerId, ownerId)).orderBy(asc(products.name), asc(products.variant)),
    db.select({ productId: stockEntries.productId, quantity: stockEntries.quantity, note: stockEntries.note, at: stockEntries.createdAt })
      .from(stockEntries).innerJoin(products, eq(stockEntries.productId, products.id)).where(eq(products.ownerId, ownerId)),
    db.select({ productId: sales.productId, quantity: sales.quantity, orderId: sales.orderId, awb: sales.awb, channel: channels.name, at: sales.createdAt, storeId: sales.storeId })
      .from(sales).innerJoin(channels, eq(sales.channelId, channels.id)).where(eq(sales.ownerId, ownerId)),
    db.select({ productId: productReturns.productId, quantity: productReturns.quantity, orderId: productReturns.orderId, awb: productReturns.rmpNumber, channel: channels.name, kind: productReturns.kind, at: productReturns.createdAt, storeId: productReturns.storeId })
      .from(productReturns).innerJoin(channels, eq(productReturns.channelId, channels.id)).where(eq(productReturns.ownerId, ownerId)),
  ]);
  const events: Movement[] = [
    ...entries.map((e) => ({ type: "stock" as const, at: e.at, productId: e.productId, quantity: e.quantity, orderId: "", awb: "", channel: "", note: e.note, kind: "", mine: true, balance: 0 })),
    ...saleRows.map((e) => ({ type: "sale" as const, at: e.at, productId: e.productId, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: "", mine: e.storeId === storeId, balance: 0 })),
    ...returnRows.filter((e) => e.storeId === storeId).map((e) => ({ type: "return" as const, at: e.at, productId: e.productId, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: e.kind, mine: true, balance: 0 })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const stock = new Map<number, number>();
  for (const e of events) {
    const change = e.type === "stock" ? e.quantity : e.type === "sale" ? -e.quantity : 0;
    e.balance = (stock.get(e.productId) ?? 0) + change;
    stock.set(e.productId, e.balance);
  }
  return { items, events };
}
