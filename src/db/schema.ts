import {
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const catalogProducts = pgTable(
  "catalog_products",
  {
    id: serial("id").primaryKey(),
    sku: varchar("sku", { length: 80 }).notNull().unique(),
    name: varchar("name", { length: 180 }).notNull(),
    category: varchar("category", { length: 80 }).notNull().default("Uncategorized"),
    unitCost: numeric("unit_cost", { precision: 10, scale: 2 }).notNull().default("0.00"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("catalog_products_name_idx").on(table.name)],
);

export const marketplaceListings = pgTable(
  "marketplace_listings",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "cascade" }),
    platform: varchar("platform", { length: 32 }).notNull(),
    title: varchar("title", { length: 240 }).notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull().default("0.00"),
    stock: integer("stock").notNull().default(0),
    status: varchar("status", { length: 24 }).notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("marketplace_listings_product_platform_unique").on(table.productId, table.platform),
    index("marketplace_listings_updated_at_idx").on(table.updatedAt),
  ],
);

export const platformReturns = pgTable(
  "platform_returns",
  {
    id: serial("id").primaryKey(),
    listingId: integer("listing_id").notNull().references(() => marketplaceListings.id, { onDelete: "restrict" }),
    orderId: varchar("order_id", { length: 80 }).notNull(),
    awb: varchar("awb", { length: 80 }).notNull().default(""),
    type: varchar("type", { length: 32 }).notNull(),
    quantity: integer("quantity").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("in_transit"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("platform_returns_order_listing_unique").on(table.orderId, table.listingId)],
);

export const customChannels = pgTable("custom_channels", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 32 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});