import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, text, whole } from "@/db/stock";
import { channels, productReturns, products } from "@/db/schema";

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

// Records a return or cancelled order. Stock is never changed.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = text(body?.orderId, 80);
    const productId = whole(body?.productId);
    const channelId = whole(body?.channelId);
    const quantity = whole(body?.quantity);
    const kind = text(body?.kind, 16);
    if (!orderId || !Number.isInteger(productId) || !Number.isInteger(channelId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000 || !["return", "cancelled"].includes(kind)) {
      return fail("Enter the order ID, product, channel, quantity and type.");
    }
    await db.insert(productReturns).values({ rmpNumber: text(body?.rmpNumber, 80), orderId, productId, channelId, quantity, kind });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("This order and product already have a return recorded.", 409);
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
