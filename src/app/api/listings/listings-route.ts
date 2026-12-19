import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { catalogProducts, customChannels, marketplaceListings } from "@/db/schema";

export const dynamic = "force-dynamic";

const platforms = ["Amazon", "Flipkart", "Meesho", "Myntra", "JioMart"] as const;
const statuses = ["live", "draft", "review", "paused"] as const;

type Platform = string;
type ListingStatus = (typeof statuses)[number];
type ProductInput = { sku: string; name: string; category: string; unitCost: string };
type ListingInput = {
  platform: Platform;
  title: string;
  price: string;
  stock: number;
  status: ListingStatus;
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function readProduct(value: unknown): ProductInput | null {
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

function readListing(value: unknown): ListingInput | null {
  const input = asRecord(value);
  if (!input) return null;

  const platform = typeof input.platform === "string" ? input.platform.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const rawPrice = input.price;
  const rawStock = input.stock;
  const price = typeof rawPrice === "number" || typeof rawPrice === "string" ? Number(rawPrice) : NaN;
  const stock = typeof rawStock === "number" || typeof rawStock === "string" ? Number(rawStock) : NaN;
  const status = input.status;

  if (!platform || platform.length > 32 || !title || title.length > 240) return null;
  if (!Number.isFinite(price) || price < 0 || price > 99999999) return null;
  if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) return null;
  if (!statuses.includes(status as ListingStatus)) return null;

  return {
    platform,
    title,
    price: price.toFixed(2),
    stock,
    status: status as ListingStatus,
  };
}

async function channelExists(name: string) {
  if (platforms.includes(name as (typeof platforms)[number])) return true;
  const [row] = await db.select({ id: customChannels.id }).from(customChannels).where(eq(customChannels.name, name)).limit(1);
  return Boolean(row);
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

async function seedExampleCatalog() {
  if (process.env.SEED_SAMPLE !== "true") return;
  const [existingProduct] = await db
    .select({ id: catalogProducts.id })
    .from(catalogProducts)
    .limit(1);
  if (existingProduct) return;

  const productSeeds = [
    { sku: "CLD-2048", name: "Cloud Knit Throw", category: "Home & Living", unitCost: "720.00" },
    { sku: "GLS-1180", name: "Ribbed Glass Set", category: "Kitchen", unitCost: "360.00" },
    { sku: "LMP-3206", name: "Arc Desk Lamp", category: "Lighting", unitCost: "1440.00" },
    { sku: "TTE-0072", name: "Everyday Canvas Tote", category: "Accessories", unitCost: "240.00" },
    { sku: "CND-4419", name: "Cedarwood Candle Trio", category: "Home & Living", unitCost: "480.00" },
    { sku: "CER-5133", name: "Scalloped Serving Bowl", category: "Kitchen", unitCost: "420.00" },
    { sku: "MUG-8861", name: "Stoneware Mug Set", category: "Kitchen", unitCost: "330.00" },
  ];

  await db.insert(catalogProducts).values(productSeeds).onConflictDoNothing({ target: catalogProducts.sku });
  const products = await db.select({ id: catalogProducts.id, sku: catalogProducts.sku }).from(catalogProducts);
  const productIds = new Map(products.map((product) => [product.sku, product.id]));
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60 * 1000);
  const listingSeeds = [
    { sku: "CLD-2048", platform: "Amazon", title: "Cloud Knit Throw Blanket · Oatmeal", price: "2040.00", stock: 12, status: "live", minutes: 18 },
    { sku: "CLD-2048", platform: "Flipkart", title: "The Cloud Knit Throw", price: "2160.00", stock: 9, status: "live", minutes: 56 },
    { sku: "GLS-1180", platform: "Meesho", title: "Hand-finished Ribbed Glassware, Set of 4", price: "1140.00", stock: 24, status: "live", minutes: 128 },
    { sku: "GLS-1180", platform: "Amazon", title: "Ribbed Glass Tumbler Set · Set of 4", price: "1260.00", stock: 7, status: "review", minutes: 242 },
    { sku: "LMP-3206", platform: "Flipkart", title: "Arc Desk Lamp in Warm Brass", price: "3870.00", stock: 5, status: "live", minutes: 395 },
    { sku: "TTE-0072", platform: "Meesho", title: "Everyday Cotton Canvas Tote Bag", price: "840.00", stock: 18, status: "live", minutes: 510 },
    { sku: "TTE-0072", platform: "Amazon", title: "Everyday Canvas Tote · Natural", price: "930.00", stock: 3, status: "paused", minutes: 680 },
    { sku: "CND-4419", platform: "Meesho", title: "Cedarwood Candle Gift Set of Three", price: "1380.00", stock: 0, status: "draft", minutes: 910 },
    { sku: "CER-5133", platform: "Flipkart", title: "Scalloped Stoneware Serving Bowl", price: "1020.00", stock: 14, status: "live", minutes: 1120 },
    { sku: "MUG-8861", platform: "Myntra", title: "Handmade Stoneware Mug Pair · Sand", price: "960.00", stock: 21, status: "review", minutes: 1520 },
  ];

  const values = listingSeeds.flatMap((listing) => {
    const productId = productIds.get(listing.sku);
    return productId
      ? [{
          productId,
          platform: listing.platform,
          title: listing.title,
          price: listing.price,
          stock: listing.stock,
          status: listing.status,
          updatedAt: minutesAgo(listing.minutes),
        }]
      : [];
  });
  if (values.length) {
    await db.insert(marketplaceListings).values(values).onConflictDoNothing();
  }
}

export async function GET() {
  try {
    await seedExampleCatalog();
    const [rows, productRows] = await Promise.all([
      db
        .select({
          id: marketplaceListings.id,
          productId: catalogProducts.id,
          sku: catalogProducts.sku,
          productName: catalogProducts.name,
          category: catalogProducts.category,
          unitCost: catalogProducts.unitCost,
          platform: marketplaceListings.platform,
          title: marketplaceListings.title,
          price: marketplaceListings.price,
          stock: marketplaceListings.stock,
          status: marketplaceListings.status,
          updatedAt: marketplaceListings.updatedAt,
        })
        .from(marketplaceListings)
        .innerJoin(catalogProducts, eq(marketplaceListings.productId, catalogProducts.id))
        .orderBy(desc(marketplaceListings.updatedAt)),
      db
        .select({
          id: catalogProducts.id,
          sku: catalogProducts.sku,
          name: catalogProducts.name,
          category: catalogProducts.category,
          unitCost: catalogProducts.unitCost,
        })
        .from(catalogProducts)
        .orderBy(catalogProducts.name),
    ]);

    return Response.json({
      listings: rows.map((row) => ({
        ...row,
        unitCost: Number(row.unitCost),
        price: Number(row.price),
        updatedAt: row.updatedAt.toISOString(),
      })),
      products: productRows.map((product) => ({ ...product, unitCost: Number(product.unitCost) })),
    });
  } catch (error) {
    console.error("Could not load marketplace listings", error);
    return Response.json({ error: "Could not load your listings. Please try again." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = asRecord(await request.json());
    if (!body) return Response.json({ error: "Please provide listing details." }, { status: 400 });

    const listing = readListing(body.listing);
    if (!listing) {
      return Response.json({ error: "Check the marketplace, title, price, stock, and status." }, { status: 400 });
    }
    if (!(await channelExists(listing.platform))) {
      return Response.json({ error: "Unknown channel. Add it on the Channels page first." }, { status: 400 });
    }

    let productId = Number(body.productId);
    if (Number.isInteger(productId) && productId > 0) {
      const [product] = await db
        .select({ id: catalogProducts.id })
        .from(catalogProducts)
        .where(eq(catalogProducts.id, productId))
        .limit(1);
      if (!product) return Response.json({ error: "That catalog product could not be found." }, { status: 404 });
    } else {
      const product = readProduct(body.product);
      if (!product) {
        return Response.json({ error: "Add a valid product name, SKU, category, and unit cost." }, { status: 400 });
      }
      const [createdProduct] = await db.insert(catalogProducts).values(product).returning({ id: catalogProducts.id });
      productId = createdProduct.id;
    }

    const [existing] = await db
      .select({ id: marketplaceListings.id })
      .from(marketplaceListings)
      .where(and(eq(marketplaceListings.productId, productId), eq(marketplaceListings.platform, listing.platform)))
      .limit(1);
    if (existing) {
      return Response.json({ error: `This product already has a ${listing.platform} listing.` }, { status: 409 });
    }

    const [createdListing] = await db
      .insert(marketplaceListings)
      .values({ productId, ...listing })
      .returning({ id: marketplaceListings.id });

    return Response.json({ id: createdListing.id }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "That SKU or marketplace listing is already in use." }, { status: 409 });
    }
    console.error("Could not create marketplace listing", error);
    return Response.json({ error: "Could not save the listing. Please try again." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = asRecord(await request.json());
    const id = Number(body?.id);
    if (!body || !Number.isInteger(id) || id < 1) {
      return Response.json({ error: "A valid listing is required." }, { status: 400 });
    }

    const listing = readListing(body.listing);
    const productInput = asRecord(body.product);
    const product = productInput ? readProduct(productInput) : null;
    const productId = Number(productInput?.id);
    if (!listing || !product || !Number.isInteger(productId) || productId < 1) {
      return Response.json({ error: "Check the product and listing details, then try again." }, { status: 400 });
    }
    if (!(await channelExists(listing.platform))) {
      return Response.json({ error: "Unknown channel. Add it on the Channels page first." }, { status: 400 });
    }

    const [existingListing] = await db
      .select({ id: marketplaceListings.id, productId: marketplaceListings.productId })
      .from(marketplaceListings)
      .where(eq(marketplaceListings.id, id))
      .limit(1);
    if (!existingListing) return Response.json({ error: "That listing no longer exists." }, { status: 404 });
    if (existingListing.productId !== productId) {
      return Response.json({ error: "A listing cannot be moved to a different catalog product." }, { status: 400 });
    }

    const [duplicateChannel] = await db
      .select({ id: marketplaceListings.id })
      .from(marketplaceListings)
      .where(and(
        eq(marketplaceListings.productId, productId),
        eq(marketplaceListings.platform, listing.platform),
        ne(marketplaceListings.id, id),
      ))
      .limit(1);
    if (duplicateChannel) {
      return Response.json({ error: `This product already has a ${listing.platform} listing.` }, { status: 409 });
    }

    const [existingProduct] = await db
      .select({ id: catalogProducts.id })
      .from(catalogProducts)
      .where(eq(catalogProducts.id, productId))
      .limit(1);
    if (!existingProduct) return Response.json({ error: "That catalog product could not be found." }, { status: 404 });

    const updatedAt = new Date();
    await db.transaction(async (transaction) => {
      await transaction
        .update(catalogProducts)
        .set({ ...product, updatedAt })
        .where(eq(catalogProducts.id, productId));
      await transaction
        .update(marketplaceListings)
        .set({ ...listing, updatedAt })
        .where(eq(marketplaceListings.id, id));
    });

    return Response.json({ ok: true });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return Response.json({ error: "That SKU or marketplace listing is already in use." }, { status: 409 });
    }
    console.error("Could not update marketplace listing", error);
    return Response.json({ error: "Could not update the listing. Please try again." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) {
      return Response.json({ error: "A valid listing is required." }, { status: 400 });
    }

    const [deleted] = await db
      .delete(marketplaceListings)
      .where(eq(marketplaceListings.id, id))
      .returning({ id: marketplaceListings.id });
    if (!deleted) return Response.json({ error: "That listing no longer exists." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Could not delete marketplace listing", error);
    return Response.json({ error: "Could not delete the listing. Please try again." }, { status: 500 });
  }
}

