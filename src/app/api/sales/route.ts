import { monthStart } from "@/db/month";
import { currentStore } from "@/db/store";
import { denied, owner } from "@/db/account";
import { and, desc, eq, gte, or } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, onHandSql, text, whole } from "@/db/stock";
import { channels, products, sales } from "@/db/schema";

export const dynamic = "force-dynamic";

class OrderError extends globalThis.Error {}

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const storeId = (await currentStore(request, ownerId)).id;
    const code = text(new URL(request.url).searchParams.get("code"), 80);
    const query = db
      .select({
        id: sales.id,
        orderId: sales.orderId,
        awb: sales.awb,
        productId: sales.productId,
        channelId: sales.channelId,
        product: products.name,
        variant: products.variant,
        channel: channels.name,
        quantity: sales.quantity,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .innerJoin(products, eq(sales.productId, products.id))
      .innerJoin(channels, eq(sales.channelId, channels.id));
    const rows = code
      ? await query.where(and(eq(sales.ownerId, ownerId), eq(sales.storeId, storeId), or(eq(sales.orderId, code), eq(sales.awb, code))))
      : await query.where(and(eq(sales.ownerId, ownerId), eq(sales.storeId, storeId), gte(sales.createdAt, monthStart))).orderBy(desc(sales.createdAt)).limit(100);
    return Response.json({ sales: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
  } catch (error) {
    console.error(error);
    return fail("Could not load sales.", 500);
  }
}

// Record one order with one or more products. All of it saves, or none of it.
export async function POST(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const body = await request.json();
    const orderId = text(body?.orderId, 80);
    const awb = text(body?.awb, 80);
    const channelId = whole(body?.channelId);
    const raw: { productId?: unknown; quantity?: unknown }[] = Array.isArray(body?.items) ? body.items.slice(0, 50) : [];
    const items = raw.map((item) => ({ productId: whole(item?.productId), quantity: whole(item?.quantity) })).sort((a, b) => a.productId - b.productId);
    const valid = items.every((i) => Number.isInteger(i.productId) && Number.isInteger(i.quantity) && i.quantity >= 1 && i.quantity <= 10000);
    if (!orderId || !Number.isInteger(channelId) || !items.length || !valid) {
      return fail("Enter the order ID, channel, and at least one product with a quantity.");
    }
    const storeId = (await currentStore(request, ownerId)).id;
    await db.transaction(async (tx) => {
      const [channel] = await tx.select({ id: channels.id }).from(channels).where(and(eq(channels.id, channelId), eq(channels.ownerId, ownerId), eq(channels.storeId, storeId)));
      if (!channel) throw new OrderError("Unknown channel.");
      for (const item of items) {
        const [product] = await tx.select({ name: products.name, variant: products.variant, onHand: onHandSql(products.id) }).from(products).where(and(eq(products.id, item.productId), eq(products.ownerId, ownerId))).for("update");
        if (!product) throw new OrderError("Product not found.");
        if (product.onHand < item.quantity) throw new OrderError(`Only ${product.onHand} in stock for ${product.name} ${product.variant}.`);
        await tx.insert(sales).values({ ownerId, storeId, orderId, awb, channelId, ...item });
      }
    });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof OrderError) return fail(error.message, 409);
    if (isDuplicate(error)) return fail("This order already has that product recorded.", 409);
    console.error(error);
    return fail("Could not save the order.", 500);
  }
}

// Undo a mistaken sale: the quantity goes back to stock.
export async function DELETE(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const id = whole(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id)) return fail("Invalid sale.");
    await db.delete(sales).where(and(eq(sales.id, id), eq(sales.ownerId, ownerId)));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not undo the sale.", 500);
  }
}