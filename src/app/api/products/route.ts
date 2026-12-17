import { eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogProducts } from "@/db/schema";

export const dynamic = "force-dynamic";

type ProductPayload = {
  sku: string;
  name: string;
  category: string;
  unitCost: string;
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function readProduct(value: unknown): ProductPayload | null {
  const input = asRecord(value);
  if (!input) return null;

  const sku = typeof input.sku === "string" ? input.sku.trim().toUpperCase() : "";
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const category = typeof input.category === "string" ? input.category.trim() : "";
  const rawCost = input.unitCost;
  const unitCost = typeof rawCost === "number" || typeof rawCost === "string" ? Number(rawCost) : NaN;

  if (!sku || sku.length > 80 || !name || name.length > 180) return null;
  if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 99999999) return null;

  return {
    sku,
    name,
    category: (category || "Uncategorized").slice(0, 80),
    unitCost: unitCost.toFixed(2),
  };
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

export async function POST(request: Request) {
  try {
    const body = asRecord(await request.json());
    const product = readProduct(body?.product);
    if (!product) {
      return Response.json({ error: "Add a valid product name, SKU, category, and unit cost." }, { status: 400 });
    }

    const [created] = await db.insert(catalogProducts).values(product).returning({ id: catalogProducts.id });
    return Response.json({ id: created.id }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "A product with that SKU already exists." }, { status: 409 });
    }
    console.error("Could not create catalog product", error);
    return Response.json({ error: "Could not save the product. Please try again." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = asRecord(await request.json());
    const id = Number(body?.id);
    const product = readProduct(body?.product);
    if (!body || !Number.isInteger(id) || id < 1 || !product) {
      return Response.json({ error: "Check the product details, then try again." }, { status: 400 });
    }

    const [updated] = await db
      .update(catalogProducts)
      .set({ ...product, updatedAt: new Date() })
      .where(eq(catalogProducts.id, id))
      .returning({ id: catalogProducts.id });
    if (!updated) return Response.json({ error: "That product no longer exists." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "A product with that SKU already exists." }, { status: 409 });
    }
    console.error("Could not update catalog product", error);
    return Response.json({ error: "Could not update the product. Please try again." }, { status: 500 });
  }
}
