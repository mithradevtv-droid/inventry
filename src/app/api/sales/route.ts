import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, onHandSql, text, whole } from "@/db/stock";
import { channels, products, sales } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const order = text(new URL(request.url).searchParams.get("order"), 80);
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
    const rows = order ? await query.where(eq(sales.orderId, order)) : await query.orderBy(desc(sales.createdAt)).limit(100);
    return Response.json({ sales: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
  } catch (error) {
    console.error(error);
    return fail("Could not load sales.", 500);
  }
}

// Record a sale: the quantity leaves the single stock.
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = text(body?.orderId, 80);
    const productId = whole(body?.productId);
    const channelId = whole(body?.channelId);
    const quantity = whole(body?.quantity);
    if (!orderId || !Number.isInteger(productId) || !Number.isInteger(channelId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      return fail("Enter the order ID, product, channel and quantity.");
    }
    const result = await db.transaction(async (tx) => {
      const [product] = await tx.select({ id: products.id, onHand: onHandSql(products.id) }).from(products).where(eq(products.id, productId)).for("update");
      if (!product) return { error: "Product not found.", status: 404 };
      if (product.onHand < quantity) return { error: `Only ${product.onHand} in stock.`, status: 409 };
      await tx.insert(sales).values({ orderId, awb: text(body?.awb, 80), productId, channelId, quantity });
      return { onHand: product.onHand - quantity };
    });
    return "error" in result ? fail(result.error as string, result.status) : Response.json(result, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("This order and product are already recorded.", 409);
    console.error(error);
    return fail("Could not save the sale.", 500);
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