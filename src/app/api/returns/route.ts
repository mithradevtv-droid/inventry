import { and, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { catalogProducts, marketplaceListings, platformReturns } from "@/db/schema";

export const dynamic = "force-dynamic";

const TYPES = ["rto", "platform_return"];
const STATUSES = ["in_transit", "received", "damaged", "claim_filed", "restocked"];
const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET() {
  try {
    const returns = await db
      .select({
        id: platformReturns.id,
        orderId: platformReturns.orderId,
        awb: platformReturns.awb,
        type: platformReturns.type,
        quantity: platformReturns.quantity,
        status: platformReturns.status,
        platform: marketplaceListings.platform,
        productName: catalogProducts.name,
        sku: catalogProducts.sku,
      })
      .from(platformReturns)
      .innerJoin(marketplaceListings, eq(platformReturns.listingId, marketplaceListings.id))
      .innerJoin(catalogProducts, eq(marketplaceListings.productId, catalogProducts.id))
      .orderBy(desc(platformReturns.createdAt));
    return Response.json({ returns });
  } catch (error) {
    console.error(error);
    return fail("Could not load returns.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const listingId = Number(body?.listingId);
    const quantity = Number(body?.quantity);
    const orderId = String(body?.orderId ?? "").trim();
    const awb = String(body?.awb ?? "").trim();
    const type = String(body?.type);
    if (!Number.isInteger(listingId) || listingId < 1 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000
      || !orderId || orderId.length > 80 || awb.length > 80 || !TYPES.includes(type)) {
      return fail("Check the listing, order ID, type and quantity.");
    }
    await db.insert(platformReturns).values({ listingId, quantity, orderId, awb, type });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error(error);
    return fail("Could not save. This order may already be logged.", 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const id = Number(body?.id);
    const status = String(body?.status);
    if (!Number.isInteger(id) || id < 1 || !STATUSES.includes(status)) return fail("Invalid return update.");

    const changed = await db.transaction(async (tx) => {
      // A restocked return is final, so stock can only be added once.
      const [row] = await tx
        .update(platformReturns)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(platformReturns.id, id), ne(platformReturns.status, "restocked")))
        .returning();
      if (row && status === "restocked") {
        await tx
          .update(marketplaceListings)
          .set({ stock: sql`${marketplaceListings.stock} + ${row.quantity}`, updatedAt: new Date() })
          .where(eq(marketplaceListings.id, row.listingId));
      }
      return Boolean(row);
    });
    return changed ? Response.json({ ok: true }) : fail("Return not found or already restocked.", 409);
  } catch (error) {
    console.error(error);
    return fail("Could not update the return.", 500);
  }
}
