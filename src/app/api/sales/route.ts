import { desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, onHandSql, text, whole } from "@/db/stock";
import { channels, products, sales } from "@/db/schema";

export const dynamic = "force-dynamic";

class OrderError extends globalThis.Error {}

export async function GET(request: Request) {
  try {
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
    const rows = code ? await query.where(or(eq(sales.orderId, code), eq(sales.awb, code))) : await query.orderBy(desc(sales.createdAt)).limit(100);
    return Response.json({ sales: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
  } catch (error) {
    console.error(error);
    return fail("Could not load sales.", 500);
  }
}

// Record one order with one or more products. All of it saves, or none of it.
export async function POST(request: Request) {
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
    await db.transaction(async (tx) => {
      for (const item of items) {
        const [product] = await tx.select({ name: products.name, variant: products.variant, onHand: onHandSql(products.id) }).from(products).where(eq(products.id, item.productId)).for("update");
        if (!product) throw new OrderError("Product not found.");
        if (product.onHand < item.quantity) throw new OrderError(`Only ${product.onHand} in stock for ${product.name} ${product.variant}.`);
        await tx.insert(sales).values({ orderId, awb, channelId, ...item });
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
  try {
    const id = whole(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id)) return fail("Invalid sale.");
    await db.delete(sales).where(eq(sales.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not undo the sale.", 500);
  }
}