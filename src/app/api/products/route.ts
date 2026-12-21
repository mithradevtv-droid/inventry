import { asc } from "drizzle-orm";
import { db } from "@/db";
import { onHandSql, fail, isDuplicate, text, whole } from "@/db/stock";
import { products, stockEntries } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
      .select({ id: products.id, name: products.name, variant: products.variant, sku: products.sku, onHand: onHandSql(products.id) })
      .from(products)
      .orderBy(asc(products.name), asc(products.variant));
    return Response.json({ products: rows });
  } catch (error) {
    console.error(error);
    return fail("Could not load products.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = text(body?.name, 180);
    const variant = text(body?.variant, 60);
    const sku = text(body?.sku, 80).toUpperCase();
    const opening = body?.openingStock === "" || body?.openingStock == null ? 0 : whole(body.openingStock);
    if (!name || !Number.isInteger(opening) || opening < 0 || opening > 1000000) {
      return fail("Enter a product name and a valid opening stock.");
    }
    await db.transaction(async (tx) => {
      const [created] = await tx.insert(products).values({ name, variant, sku }).returning({ id: products.id });
      if (opening > 0) await tx.insert(stockEntries).values({ productId: created.id, quantity: opening, note: "Opening stock" });
    });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("That product, variant or SKU already exists.", 409);
    console.error(error);
    return fail("Could not save the product.", 500);
  }
}