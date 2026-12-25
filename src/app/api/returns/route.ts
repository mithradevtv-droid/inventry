import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, text, whole } from "@/db/stock";
import { channels, productReturns, products, sales } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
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
    const sold = await db.select({ productId: sales.productId, quantity: sales.quantity }).from(sales).where(eq(sales.orderId, orderId));
    if (items.some((i) => sold.some((row) => row.productId === i.productId && i.quantity > row.quantity))) {
      return fail("Return quantity is more than the quantity sold.");
    }
    // One statement, so either every product is saved or none.
    await db.insert(productReturns).values(items.map((item) => ({ ...item, orderId, rmpNumber, kind })));
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("A return is already recorded for this order and product.", 409);
    console.error(error);
    return fail("Could not save the return.", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const id = whole(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id)) return fail("Invalid return.");
    await db.delete(productReturns).where(eq(productReturns.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not delete the return.", 500);
  }
}