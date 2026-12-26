import { monthStart } from "@/db/month";
import { currentStore } from "@/db/store";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { denied, owner } from "@/db/account";
import { fail, isDuplicate, text, whole } from "@/db/stock";
import { channels, productReturns, products, sales } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const rows = await db
      .select({
        id: productReturns.id,
        rmpNumber: productReturns.rmpNumber,
        orderId: productReturns.orderId,
        product: products.name,
        variant: products.variant,
        channel: channels.name,
        quantity: productReturns.quantity,
        kind: productReturns.kind,
        createdAt: productReturns.createdAt,
      })
      .from(productReturns)
      .innerJoin(products, eq(productReturns.productId, products.id))
      .innerJoin(channels, eq(productReturns.channelId, channels.id))
      .where(and(eq(productReturns.ownerId, ownerId), eq(productReturns.storeId, (await currentStore(request, ownerId)).id), gte(productReturns.createdAt, monthStart)))
      .orderBy(desc(productReturns.createdAt))
      .limit(2000);
    return Response.json({ returns: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
  } catch (error) {
    console.error(error);
    return fail("Could not load returns.", 500);
  }
}

// Records a return for one or more products of an order. Stock is never changed.
export async function POST(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const body = await request.json();
    const orderId = text(body?.orderId, 80);
    const rmpNumber = text(body?.awb, 80);
    const kind = text(body?.kind, 16);
    const raw: { productId?: unknown; channelId?: unknown; quantity?: unknown }[] = Array.isArray(body?.items) ? body.items.slice(0, 50) : [];
    const items = raw.map((item) => ({ productId: whole(item?.productId), channelId: whole(item?.channelId), quantity: whole(item?.quantity) }));
    const valid = items.every((i) => Number.isInteger(i.productId) && Number.isInteger(i.channelId) && Number.isInteger(i.quantity) && i.quantity >= 1 && i.quantity <= 10000);
    if (!orderId || !items.length || !valid || !["rto", "refund", "exchange", "cancelled"].includes(kind)) {
      return fail("Check the products, quantities and return type.");
    }

    // The products and channels must belong to this user.
    const storeId = (await currentStore(request, ownerId)).id;
    const productIds = [...new Set(items.map((i) => i.productId))];
    const channelIds = [...new Set(items.map((i) => i.channelId))];
    const ownProducts = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.ownerId, ownerId), inArray(products.id, productIds)));
    const ownChannels = await db
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.ownerId, ownerId), eq(channels.storeId, storeId), inArray(channels.id, channelIds)));
    if (ownProducts.length !== productIds.length || ownChannels.length !== channelIds.length) {
      return fail("Unknown product or channel.");
    }

    const sold = await db
      .select({ productId: sales.productId, quantity: sales.quantity })
      .from(sales)
      .where(and(eq(sales.ownerId, ownerId), eq(sales.orderId, orderId), eq(sales.storeId, storeId)));
    if (items.some((i) => sold.some((row) => row.productId === i.productId && i.quantity > row.quantity))) {
      return fail("Return quantity is more than the quantity sold.");
    }

    // One statement, so either every product is saved or none.
    await db.insert(productReturns).values(items.map((item) => ({ ...item, ownerId, storeId, orderId, rmpNumber, kind })));
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("A return is already recorded for this order and product.", 409);
    console.error(error);
    return fail("Could not save the return.", 500);
  }
}

export async function DELETE(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const id = whole(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id)) return fail("Invalid return.");
    await db.delete(productReturns).where(and(eq(productReturns.id, id), eq(productReturns.ownerId, ownerId)));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not delete the return.", 500);
  }
}