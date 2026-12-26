const fs = require("fs");
const path = require("path");
if (fs.existsSync("src/db/store.ts")) { console.log("Already done."); process.exit(); }
const out = {};
const missing = [];
const read = (f) => out[f] ?? (out[f] = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"));
function swap(f, from, to) {
  if (!read(f).includes(from)) return missing.push(f + " -> " + from);
  out[f] = out[f].split(from).join(to);
}
const useStore = (f) => { out[f] = 'import { currentStore } from "@/db/store";\n' + read(f); };
const STORE = "(await currentStore(request, ownerId)).id";

// Database layout
const schema = "src/db/schema.ts";
for (const mark of ['pgTable("channels"', '"sales",', '"product_returns",']) {
  const code = read(schema);
  const line = 'ownerId: uuid("owner_id").notNull(),';
  const at = code.indexOf(line, code.indexOf(mark));
  if (code.indexOf(mark) < 0 || at < 0) { missing.push(mark); continue; }
  out[schema] = code.slice(0, at + line.length) + '\n    storeId: integer("store_id").notNull(),' + code.slice(at + line.length);
}
swap(schema, 'uniqueIndex("channels_owner_name_unique").on(t.ownerId,', 'uniqueIndex("channels_store_name_unique").on(t.storeId,');
swap(schema, 'uniqueIndex("sales_order_product_unique").on(t.ownerId,', 'uniqueIndex("sales_order_product_unique").on(t.storeId,');
swap(schema, 'uniqueIndex("returns_order_product_unique").on(t.ownerId,', 'uniqueIndex("returns_order_product_unique").on(t.storeId,');
out[schema] += `
export const stores = pgTable("stores", {
  id: serial("id").primaryKey(),
  ownerId: uuid("owner_id").notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  logo: text("logo").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("stores_owner_name_unique").on(t.ownerId, t.name)]);
`;

// Channels
let f = "src/app/api/channels/route.ts";
swap(f, ".where(eq(channels.ownerId, ownerId))", ".where(and(eq(channels.ownerId, ownerId), eq(channels.storeId, " + STORE + ")))");
swap(f, "values({ ownerId, ...values })", "values({ ownerId, storeId: " + STORE + ", ...values })");
useStore(f);

// Sales
f = "src/app/api/sales/route.ts";
swap(f, "const code = text(", "const storeId = " + STORE + ";\n    const code = text(");
swap(f, "query.where(and(eq(sales.ownerId, ownerId), or(", "query.where(and(eq(sales.ownerId, ownerId), eq(sales.storeId, storeId), or(");
swap(f, "query.where(eq(sales.ownerId, ownerId))", "query.where(and(eq(sales.ownerId, ownerId), eq(sales.storeId, storeId)))");
swap(f, "await db.transaction(async (tx) => {", "const storeId = " + STORE + ";\n    await db.transaction(async (tx) => {");
swap(f, "eq(channels.ownerId, ownerId)", "eq(channels.ownerId, ownerId), eq(channels.storeId, storeId)");
swap(f, "values({ ownerId, orderId,", "values({ ownerId, storeId, orderId,");
useStore(f);

// Returns
f = "src/app/api/returns/route.ts";
swap(f, ".where(eq(productReturns.ownerId, ownerId))", ".where(and(eq(productReturns.ownerId, ownerId), eq(productReturns.storeId, " + STORE + ")))");
swap(f, "const productIds =", "const storeId = " + STORE + ";\n    const productIds =");
swap(f, "eq(channels.ownerId, ownerId)", "eq(channels.ownerId, ownerId), eq(channels.storeId, storeId)");
swap(f, "eq(sales.orderId, orderId)", "eq(sales.orderId, orderId), eq(sales.storeId, storeId)");
swap(f, "({ ...item, ownerId,", "({ ...item, ownerId, storeId,");
useStore(f);

// Dashboard numbers
f = "src/app/api/overview/route.ts";
swap(f, "const [salesByChannel,", "const storeId = " + STORE + ";\n    const [salesByChannel,");
swap(f, "s.owner_id = ${ownerId}", "s.store_id = ${storeId}");
swap(f, "r.owner_id = ${ownerId}", "r.store_id = ${storeId}");
swap(f, "from sales where owner_id = ${ownerId}", "from sales where store_id = ${storeId}");
useStore(f);

// Profile, users, account
for (const file of ["src/app/api/me/route.ts", "src/app/api/admin/users/route.ts"]) {
  swap(file, "import { addDefaultChannels, isAdmin }", "import { isAdmin }");
}
f = "src/app/api/admin/users/route.ts";
swap(f, 'if (status === "approved") await addDefaultChannels(userId);', "");
f = "src/app/api/me/route.ts";
swap(f, "if (admin) await addDefaultChannels(userId);", "");
swap(f, "return Response.json({ account, admin });", 'if (account.status === "approved") account.storeName = (await currentStore(request, userId)).name;\n    return Response.json({ account, admin });');
swap(f, "await db.update(accounts).set(values).where(eq(accounts.userId, userId));", "const store = await currentStore(request, userId);\n    await db.update(accounts).set({ name: values.name, phone: values.phone }).where(eq(accounts.userId, userId));\n    if (values.storeName) await db.update(stores).set({ name: values.storeName }).where(eq(stores.id, store.id));");
swap(f, "import { accounts }", "import { accounts, stores }");
useStore(f);
f = "src/db/account.ts";
swap(f, "import { accounts, channels }", "import { accounts }");
out[f] = out[f].replace(/export async function addDefaultChannels[\s\S]*?\n\}/, "");

// Only the admin can wipe data
f = "src/app/api/reset/route.ts";
swap(f, "export async function POST(request: Request) {", 'export async function POST(request: Request) {\n  if (!isAdmin(request.headers.get("x-user-email"))) return fail("Admin only.", 403);');
out[f] = 'import { isAdmin } from "@/db/account";\n' + out[f];

out["src/app/api/health/route.ts"] = 'export const GET = () => Response.json({ ok: true });\n';

out["src/db/store.ts"] = String.raw`import { asc, eq } from "drizzle-orm";
import { db } from "./index";
import { accounts, channels, stores } from "./schema";

export const listStores = (ownerId: string) =>
  db.select().from(stores).where(eq(stores.ownerId, ownerId)).orderBy(asc(stores.id));

export async function createStore(ownerId: string, name: string) {
  const [store] = await db.insert(stores).values({ ownerId, name }).onConflictDoNothing().returning();
  if (store) {
    await db.insert(channels).values(["Amazon", "Flipkart", "Meesho", "Myntra", "JioMart"].map((n) => ({ ownerId, storeId: store.id, name: n }))).onConflictDoNothing();
  }
  return store;
}

// The store picked at the top left, kept in a cookie.
export async function currentStore(request: Request, ownerId: string) {
  let list = await listStores(ownerId);
  if (!list.length) {
    const [account] = await db.select({ name: accounts.storeName }).from(accounts).where(eq(accounts.userId, ownerId));
    await createStore(ownerId, account?.name || "My store");
    list = await listStores(ownerId);
  }
  const wanted = Number(/(?:^|;\s*)store=(\d+)/.exec(request.headers.get("cookie") ?? "")?.[1]);
  return list.find((s) => s.id === wanted) ?? list[0];
}
`;

out["src/app/api/stores/route.ts"] = String.raw`import { denied, owner } from "@/db/account";
import { createStore, currentStore, listStores } from "@/db/store";
import { fail, text } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  const current = (await currentStore(request, ownerId)).id;
  const stores = (await listStores(ownerId)).map(({ id, name }) => ({ id, name }));
  return Response.json({ stores, current });
}

export async function POST(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  const name = text((await request.json())?.name, 120);
  if (!name) return fail("Enter a store name.");
  await currentStore(request, ownerId);
  const store = await createStore(ownerId, name);
  if (!store) return fail("You already have a store with that name.", 409);
  return Response.json({ id: store.id }, { status: 201 });
}
`;

out["src/app/api/logo/route.ts"] = String.raw`import { eq } from "drizzle-orm";
import { db } from "@/db";
import { denied, owner } from "@/db/account";
import { stores } from "@/db/schema";
import { currentStore } from "@/db/store";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  return Response.json({ logo: (await currentStore(request, ownerId)).logo });
}

export async function PUT(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  const logo = String((await request.json())?.logo ?? "");
  if (logo.length > 80000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo)) return fail("Choose a small image.");
  const store = await currentStore(request, ownerId);
  await db.update(stores).set({ logo }).where(eq(stores.id, store.id));
  return Response.json({ ok: true });
}
`;

out["src/app/api/history/route.ts"] = String.raw`import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { denied, owner } from "@/db/account";
import { channels, productReturns, products, sales, stockEntries } from "@/db/schema";
import { currentStore } from "@/db/store";
import { fail, whole } from "@/db/stock";

export const dynamic = "force-dynamic";

type Event = { type: "stock" | "sale" | "return"; at: Date; quantity: number; orderId: string; awb: string; channel: string; note: string; kind: string; mine: boolean };

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const id = whole(new URL(request.url).searchParams.get("productId"));
    if (!Number.isInteger(id)) return fail("Choose a product.");
    const [product] = await db.select({ id: products.id, name: products.name, variant: products.variant, sku: products.sku }).from(products).where(and(eq(products.id, id), eq(products.ownerId, ownerId)));
    if (!product) return fail("Product not found.", 404);
    const storeId = (await currentStore(request, ownerId)).id;
    const [entries, saleRows, returnRows] = await Promise.all([
      db.select({ quantity: stockEntries.quantity, note: stockEntries.note, at: stockEntries.createdAt }).from(stockEntries).where(eq(stockEntries.productId, id)),
      db.select({ quantity: sales.quantity, orderId: sales.orderId, awb: sales.awb, channel: channels.name, at: sales.createdAt, storeId: sales.storeId })
        .from(sales).innerJoin(channels, eq(sales.channelId, channels.id)).where(eq(sales.productId, id)),
      db.select({ quantity: productReturns.quantity, orderId: productReturns.orderId, awb: productReturns.rmpNumber, channel: channels.name, kind: productReturns.kind, at: productReturns.createdAt })
        .from(productReturns).innerJoin(channels, eq(productReturns.channelId, channels.id)).where(and(eq(productReturns.productId, id), eq(productReturns.storeId, storeId))),
    ]);
    const events: Event[] = [
      ...entries.map((e) => ({ type: "stock" as const, at: e.at, quantity: e.quantity, orderId: "", awb: "", channel: "", note: e.note, kind: "", mine: true })),
      ...saleRows.map((e) => ({ type: "sale" as const, at: e.at, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: "", mine: e.storeId === storeId })),
      ...returnRows.map((e) => ({ type: "return" as const, at: e.at, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: e.kind, mine: true })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());

    // Stock counts every store. The list and totals show only this store's orders.
    let balance = 0;
    const totals = { added: 0, removed: 0, sold: 0, returned: 0, inStock: 0 };
    const byChannel = new Map<string, { name: string; sold: number; returned: number }>();
    const timeline = events.map((e) => {
      if (e.type === "stock") { balance += e.quantity; if (e.quantity > 0) totals.added += e.quantity; else totals.removed -= e.quantity; }
      if (e.type === "sale") balance -= e.quantity;
      if (e.type !== "stock" && e.mine) {
        const row = byChannel.get(e.channel) ?? { name: e.channel, sold: 0, returned: 0 };
        if (e.type === "sale") { row.sold += e.quantity; totals.sold += e.quantity; } else { row.returned += e.quantity; totals.returned += e.quantity; }
        byChannel.set(e.channel, row);
      }
      return { ...e, at: e.at.toISOString(), balance: e.type === "return" ? null : balance };
    }).filter((e) => e.mine);
    totals.inStock = balance;
    return Response.json({ product, totals, channels: [...byChannel.values()].sort((a, b) => b.sold - a.sold), events: timeline.reverse().slice(0, 1000) });
  } catch (error) {
    console.error(error);
    return fail("Could not load the history.", 500);
  }
}
`;

// Export: your products, with this store's sales and returns
f = "src/app/api/export/route.ts";
swap(f, "export async function GET() {", "export async function GET(request: Request) {\n  const ownerId = await owner(request);\n  if (!ownerId) return denied();\n  const storeId = " + STORE + ";");
swap(f, "where s.product_id = p.id", "where s.product_id = p.id and s.store_id = ${storeId}");
swap(f, "where r.product_id = p.id", "where r.product_id = p.id and r.store_id = ${storeId}");
swap(f, "from products p\n", "from products p where p.owner_id = ${ownerId}\n");
swap(f, "from channels order by name", "from channels where store_id = ${storeId} order by name");
swap(f, "from sales group by", "from sales where store_id = ${storeId} group by");
swap(f, "from product_returns group by", "from product_returns where store_id = ${storeId} group by");
swap(f, "Number(p.added) - Number(p.sold),", "Number(p.available),");
swap(f, "as returned\n", "as returned,\n        (coalesce((select sum(quantity) from stock_entries where product_id = p.id), 0) - coalesce((select sum(quantity) from sales where product_id = p.id), 0))::int as available\n");
swap(f, "returned: number }>(sql`", "returned: number; available: number }>(sql`");
useStore(f);
out[f] = 'import { denied, owner } from "@/db/account";\n' + out[f];

// Store switcher at the top left
const dash = require("child_process").execSync("git ls-files src", { encoding: "utf8" }).split("\n")
  .find((x) => x.endsWith(".tsx") && fs.readFileSync(x, "utf8").includes('className="sidebar-brand"'));
if (!dash) missing.push("dashboard file");
else {
  out[dash] = read(dash).replace(/<div className="sidebar-brand">.*<\/div>/, "$&\n        <StoreSwitcher />").replace(/^import /m, 'import StoreSwitcher from "./store-switcher";\nimport ');
  out[path.posix.join(path.posix.dirname(dash), "store-switcher.tsx")] = String.raw`"use client";

import { useEffect, useState } from "react";

export default function StoreSwitcher() {
  const [data, setData] = useState<{ stores: { id: number; name: string }[]; current: number } | null>(null);

  useEffect(() => {
    void fetch("/api/stores", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setData).catch(() => null);
  }, []);

  function open(id: number) {
    document.cookie = "store=" + id + "; path=/; max-age=31536000; samesite=lax";
    try { localStorage.removeItem("sreevel-channel"); } catch {}
    window.location.reload();
  }

  async function add() {
    const name = window.prompt("New store name");
    if (!name?.trim()) return;
    const response = await fetch("/api/stores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const result = await response.json();
    if (response.ok) open(result.id);
    else window.alert(result.error);
  }

  if (!data) return null;
  return (
    <div style={{ display: "grid", gap: 6, padding: "0 12px 12px" }}>
      <select aria-label="Store" value={data.current} onChange={(e) => open(Number(e.target.value))}>
        {data.stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <button type="button" className="button button-secondary" onClick={() => void add()}>+ New store</button>
    </div>
  );
}
`;
}

if (missing.length) { console.log("Nothing changed. Send me this:\n" + missing.join("\n")); process.exit(1); }
for (const [file, code] of Object.entries(out)) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, code);
}
console.log("Done.");