import { sql } from "drizzle-orm";
import { index, integer, pgTable, serial, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    ownerId: uuid("owner_id").notNull(),
    name: varchar("name", { length: 180 }).notNull(),
    variant: varchar("variant", { length: 60 }).notNull().default(""),
    sku: varchar("sku", { length: 80 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("products_name_variant_unique").on(t.ownerId, t.name, t.variant),
    uniqueIndex("products_sku_unique").on(t.ownerId, t.sku).where(sql`${t.sku} <> ''`),
  ],
);

export const channels = pgTable("channels", {
  id: serial("id").primaryKey(),
  ownerId: uuid("owner_id").notNull(),
    storeId: integer("store_id").notNull(),
  name: varchar("name", { length: 40 }).notNull(),
  logo: text("logo").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("channels_store_name_unique").on(t.storeId, t.name)]);

// Stock added (positive) or corrected (negative). Sales are subtracted separately.
export const stockEntries = pgTable("stock_entries", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  note: varchar("note", { length: 200 }).notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sales = pgTable(
  "sales",
  {
    id: serial("id").primaryKey(),
    ownerId: uuid("owner_id").notNull(),
    storeId: integer("store_id").notNull(),
    orderId: varchar("order_id", { length: 80 }).notNull(),
    awb: varchar("awb", { length: 80 }).notNull().default(""),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    channelId: integer("channel_id").notNull().references(() => channels.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sales_order_product_unique").on(t.storeId, t.orderId, t.productId), index("sales_created_idx").on(t.createdAt)],
);

// Returns never change stock. They are only recorded for reports.
export const productReturns = pgTable(
  "product_returns",
  {
    id: serial("id").primaryKey(),
    ownerId: uuid("owner_id").notNull(),
    storeId: integer("store_id").notNull(),
    rmpNumber: varchar("rmp_number", { length: 80 }).notNull().default(""),
    orderId: varchar("order_id", { length: 80 }).notNull(),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    channelId: integer("channel_id").notNull().references(() => channels.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    kind: varchar("kind", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("returns_order_product_unique").on(t.storeId, t.orderId, t.productId), index("returns_created_idx").on(t.createdAt)],
);

// One row per person who signed up. Data belongs to the account that created it.
export const accounts = pgTable("accounts", {
  userId: uuid("user_id").primaryKey(),
  email: varchar("email", { length: 200 }).notNull(),
  name: varchar("name", { length: 80 }).notNull().default(""),
  storeName: varchar("store_name", { length: 120 }).notNull().default(""),
  phone: varchar("phone", { length: 20 }).notNull().default(""),
  logo: text("logo").notNull().default(""),
  status: varchar("status", { length: 12 }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const stores = pgTable("stores", {
  id: serial("id").primaryKey(),
  ownerId: uuid("owner_id").notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  logo: text("logo").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("stores_owner_name_unique").on(t.ownerId, t.name)]);
