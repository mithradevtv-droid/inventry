import { denied, owner } from "@/db/account";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { fail, onHandSql, text, whole } from "@/db/stock";
import { products, stockEntries } from "@/db/schema";

export const dynamic = "force-dynamic";

// Add stock (positive) or correct it (negative).
export async function POST(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const body = await request.json();
    const productId = whole(body?.productId);
    const quantity = whole(body?.quantity);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity === 0 || Math.abs(quantity) > 1000000) {
      return fail("Choose a product and enter a quantity.");
    }
    const result = await db.transaction(async (tx) => {
      const [product] = await tx.select({ id: products.id, onHand: onHandSql(products.id) }).from(products).where(and(eq(products.id, productId), eq(products.ownerId, ownerId))).for("update");
      if (!product) return { error: "Product not found.", status: 404 };
      if (product.onHand + quantity < 0) return { error: `Only ${product.onHand} in stock.`, status: 409 };
      await tx.insert(stockEntries).values({ productId, quantity, note: text(body?.note, 200) });
      return { onHand: product.onHand + quantity };
    });
    return "error" in result ? fail(result.error as string, result.status) : Response.json(result, { status: 201 });
  } catch (error) {
    console.error(error);
    return fail("Could not save the stock.", 500);
  }
}