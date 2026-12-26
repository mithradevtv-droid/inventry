const fs = require("fs");
if (fs.existsSync("src/db/movements.ts")) { console.log("Already done."); process.exit(); }
const out = {};
const missing = [];
const read = (f) => out[f] ?? (out[f] = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"));
function swap(f, from, to) {
  if (!read(f).includes(from)) return missing.push(f + " -> " + from);
  out[f] = out[f].split(from).join(to);
}
const addTop = (f, line) => { out[f] = line + "\n" + read(f); };
const MONTH = 'import { monthStart } from "@/db/month";';

out["src/db/month.ts"] = String.raw`import { sql } from "drizzle-orm";

// Midnight on the 1st of this month, India time.
export const monthStart = sql.raw("(date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')");
`;

// Overview, Sales, Returns and Channels show this month only
let f = "src/app/api/overview/route.ts";
swap(f, "now() - interval '30 days'", "${monthStart}");
addTop(f, MONTH);

f = "src/app/api/sales/route.ts";
swap(f, "import { and, desc, eq, or }", "import { and, desc, eq, gte, or }");
swap(f, "eq(sales.storeId, storeId))).orderBy", "eq(sales.storeId, storeId), gte(sales.createdAt, monthStart))).orderBy");
addTop(f, MONTH);

f = "src/app/api/returns/route.ts";
swap(f, "import { and, desc, eq, inArray }", "import { and, desc, eq, gte, inArray }");
swap(f, ".orderBy(desc(productReturns.createdAt))", ".orderBy(desc(productReturns.createdAt))");
swap(f, "eq(productReturns.storeId, (await currentStore(request, ownerId)).id)))", "eq(productReturns.storeId, (await currentStore(request, ownerId)).id), gte(productReturns.createdAt, monthStart)))");
addTop(f, MONTH);

// Channels: this month's numbers, and delete
f = "src/app/api/channels/route.ts";
swap(f, 's.channel_id = "channels"."id"', 's.channel_id = "channels"."id" and s.created_at >= ${monthStart}');
swap(f, 'r.channel_id = "channels"."id"', 'r.channel_id = "channels"."id" and r.created_at >= ${monthStart}');
swap(f, 'import { channels } from "@/db/schema";', 'import { channels, productReturns, sales } from "@/db/schema";');
addTop(f, MONTH);
out[f] += String.raw`
// Only a channel that was never used can be deleted.
export async function DELETE(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id)) return fail("Invalid channel.");
    const storeId = (await currentStore(request, ownerId)).id;
    const mine = and(eq(channels.id, id), eq(channels.ownerId, ownerId), eq(channels.storeId, storeId));
    const [channel] = await db.select({ id: channels.id }).from(channels).where(mine);
    if (!channel) return fail("Channel not found.", 404);
    const [sold] = await db.select({ id: sales.id }).from(sales).where(eq(sales.channelId, id)).limit(1);
    const [returned] = await db.select({ id: productReturns.id }).from(productReturns).where(eq(productReturns.channelId, id)).limit(1);
    if (sold || returned) return fail("This channel has sales or returns, so it cannot be deleted.", 409);
    await db.delete(channels).where(mine);
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not delete the channel.", 500);
  }
}
`;

// All stock movements, used by History and Export
out["src/db/movements.ts"] = String.raw`import { asc, eq } from "drizzle-orm";
import { db } from "./index";
import { channels, productReturns, products, sales, stockEntries } from "./schema";

export type Movement = { type: "stock" | "sale" | "return"; at: Date; productId: number; quantity: number; orderId: string; awb: string; channel: string; note: string; kind: string; mine: boolean; balance: number };

// Stock is shared by all stores. "mine" marks what belongs to the current store.
export async function movements(ownerId: string, storeId: number) {
  const [items, entries, saleRows, returnRows] = await Promise.all([
    db.select({ id: products.id, name: products.name, variant: products.variant, sku: products.sku }).from(products).where(eq(products.ownerId, ownerId)).orderBy(asc(products.name), asc(products.variant)),
    db.select({ productId: stockEntries.productId, quantity: stockEntries.quantity, note: stockEntries.note, at: stockEntries.createdAt })
      .from(stockEntries).innerJoin(products, eq(stockEntries.productId, products.id)).where(eq(products.ownerId, ownerId)),
    db.select({ productId: sales.productId, quantity: sales.quantity, orderId: sales.orderId, awb: sales.awb, channel: channels.name, at: sales.createdAt, storeId: sales.storeId })
      .from(sales).innerJoin(channels, eq(sales.channelId, channels.id)).where(eq(sales.ownerId, ownerId)),
    db.select({ productId: productReturns.productId, quantity: productReturns.quantity, orderId: productReturns.orderId, awb: productReturns.rmpNumber, channel: channels.name, kind: productReturns.kind, at: productReturns.createdAt, storeId: productReturns.storeId })
      .from(productReturns).innerJoin(channels, eq(productReturns.channelId, channels.id)).where(eq(productReturns.ownerId, ownerId)),
  ]);
  const events: Movement[] = [
    ...entries.map((e) => ({ type: "stock" as const, at: e.at, productId: e.productId, quantity: e.quantity, orderId: "", awb: "", channel: "", note: e.note, kind: "", mine: true, balance: 0 })),
    ...saleRows.map((e) => ({ type: "sale" as const, at: e.at, productId: e.productId, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: "", mine: e.storeId === storeId, balance: 0 })),
    ...returnRows.filter((e) => e.storeId === storeId).map((e) => ({ type: "return" as const, at: e.at, productId: e.productId, quantity: e.quantity, orderId: e.orderId, awb: e.awb, channel: e.channel, note: "", kind: e.kind, mine: true, balance: 0 })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const stock = new Map<number, number>();
  for (const e of events) {
    const change = e.type === "stock" ? e.quantity : e.type === "sale" ? -e.quantity : 0;
    e.balance = (stock.get(e.productId) ?? 0) + change;
    stock.set(e.productId, e.balance);
  }
  return { items, events };
}
`;

out["src/app/api/history/route.ts"] = String.raw`import { denied, owner } from "@/db/account";
import { movements } from "@/db/movements";
import { currentStore } from "@/db/store";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

const day = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00+05:30").getTime() : NaN);

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const query = new URL(request.url).searchParams;
    const start = day(query.get("from")) || 0;
    const last = day(query.get("to"));
    const end = Number.isNaN(last) ? Infinity : last + 86400000;
    const productId = Number(query.get("productId")) || 0;
    const storeId = (await currentStore(request, ownerId)).id;
    const { items, events } = await movements(ownerId, storeId);
    const rows = new Map(items.filter((p) => !productId || p.id === productId).map((p) => [p.id, { id: p.id, product: p.variant ? p.name + " · " + p.variant : p.name, sku: p.sku, opening: 0, added: 0, sold: 0, other: 0, returned: 0, closing: 0 }]));
    const byChannel = new Map<string, { name: string; sold: number; returned: number }>();
    const list = [];
    for (const e of events) {
      const row = rows.get(e.productId);
      const at = e.at.getTime();
      if (!row || at >= end) continue;
      if (e.type !== "return") row.closing = e.balance;
      if (at < start) { if (e.type !== "return") row.opening = e.balance; continue; }
      if (e.type === "stock") row.added += e.quantity;
      else if (!e.mine) row.other += e.quantity;
      else {
        const channel = byChannel.get(e.channel) ?? { name: e.channel, sold: 0, returned: 0 };
        if (e.type === "sale") { row.sold += e.quantity; channel.sold += e.quantity; }
        else { row.returned += e.quantity; channel.returned += e.quantity; }
        byChannel.set(e.channel, channel);
      }
      if (e.mine) list.push({ ...e, at: e.at.toISOString(), product: row.product, sku: row.sku, balance: e.type === "return" ? null : e.balance });
    }
    return Response.json({ products: [...rows.values()], channels: [...byChannel.values()], events: list.reverse().slice(0, 2000) });
  } catch (error) {
    console.error(error);
    return fail("Could not load the history.", 500);
  }
}
`;

out["src/app/api/export/route.ts"] = String.raw`import { denied, owner } from "@/db/account";
import { movements } from "@/db/movements";
import { currentStore } from "@/db/store";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

// Quote every cell, and stop spreadsheets from running text as a formula.
function cell(value: string | number) {
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
const line = (values: (string | number)[]) => values.map(cell).join(",");

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const store = await currentStore(request, ownerId);
    const { items, events } = await movements(ownerId, store.id);
    const names = [...new Set(events.filter((e) => e.mine && e.channel).map((e) => e.channel))].sort();
    const sum = (list: typeof events) => list.reduce((total, e) => total + e.quantity, 0);
    const summary = items.map((p) => {
      const all = events.filter((e) => e.productId === p.id);
      const stock = all.filter((e) => e.type === "stock");
      const sold = all.filter((e) => e.type === "sale" && e.mine);
      const returned = all.filter((e) => e.type === "return");
      const other = sum(all.filter((e) => e.type === "sale" && !e.mine));
      return line([p.name, p.variant, p.sku, sum(stock), sum(sold), other, sum(returned), sum(stock) - sum(sold) - other,
        ...names.map((n) => sum(sold.filter((e) => e.channel === n))),
        ...names.map((n) => sum(returned.filter((e) => e.channel === n)))]);
    });
    const product = new Map(items.map((p) => [p.id, p]));
    const rows = events.filter((e) => e.mine).map((e) => {
      const p = product.get(e.productId);
      return line([
        e.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        e.type === "stock" ? "Stock" : e.type === "sale" ? "Sale" : "Return (" + e.kind + ")",
        e.type === "stock" ? "All stores" : store.name,
        p?.name ?? "", p?.variant ?? "", p?.sku ?? "", e.channel, e.orderId, e.awb, e.quantity, e.note,
        e.type === "return" ? "" : e.balance,
      ]);
    });
    const csv = [
      line(["SUMMARY", store.name]),
      line(["Product", "Variant", "SKU", "Stock added", "Sold", "Sold in other stores", "Returned", "In stock", ...names.map((n) => "Sold - " + n), ...names.map((n) => "Returned - " + n)]),
      ...summary,
      "",
      line(["ALL MOVEMENTS"]),
      line(["Date", "Type", "Store", "Product", "Variant", "SKU", "Channel", "Order ID", "AWB / RMP", "Quantity", "Note", "Stock after"]),
      ...rows,
    ].join("\r\n");
    return new Response("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="inventory-' + new Date().toISOString().slice(0, 10) + '.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(error);
    return fail("Could not export the data.", 500);
  }
}
`;

// Screens
f = "src/app/views.tsx";
swap(f, "(30 days)", "(this month)");
swap(f, 'title="Last 30 days"', 'title="This month"');
swap(f, "<th>Units sold</th><th>Units returned</th>", "<th>Sold this month</th><th>Returned this month</th>");
swap(f, 'note="Undo puts the stock back."', 'note="Orders from this month. Undo puts the stock back."');
swap(f, ">Edit</button></td>", '>Edit</button><button type="button" className="button button-secondary" onClick={() => void remove(c)}>Delete</button></td>');
swap(f, "async function pickLogo(", String.raw`async function remove(c: Channel) {
    if (!window.confirm("Delete " + c.name + "?")) return;
    const result = await call("DELETE", "/api/channels?id=" + c.id);
    setError(result.error);
    if (!result.error) { setForm(NEW_CHANNEL); void channels.reload(); }
  }
  async function pickLogo(`);

const page = String.raw`type HistoryEvent = { type: "stock" | "sale" | "return"; at: string; product: string; sku: string; quantity: number; orderId: string; awb: string; channel: string; note: string; kind: string; balance: number | null };
type History = {
  products: { id: number; product: string; sku: string; opening: number; added: number; sold: number; other: number; returned: number; closing: number }[];
  channels: { name: string; sold: number; returned: number }[];
  events: HistoryEvent[];
};
const eventName = (e: HistoryEvent) =>
  e.type === "stock" ? (e.quantity > 0 ? "Stock added" : "Stock corrected") : e.type === "sale" ? "Sold" : "Returned (" + (KIND[e.kind] ?? e.kind) + ")";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export function HistoryPage() {
  const tag = useChannelTag();
  const products = useLoad<{ products: Product[] }>("/api/products");
  const [productId, setProductId] = useState("all");
  const [single, setSingle] = useState(false);
  const [from, setFrom] = useState(() => today().slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const { data, error } = useLoad<History>("/api/history?productId=" + productId + "&from=" + from + "&to=" + (single ? from : to));
  return (
    <Panel title="Stock history" note="Choose one date or a period, for all products or one.">
      <div className="toolbar">
        <button type="button" className={"chip " + (single ? "chip-active" : "")} onClick={() => setSingle(true)}>Single date</button>
        <button type="button" className={"chip " + (single ? "" : "chip-active")} onClick={() => setSingle(false)}>Period</button>
        <a className="button button-secondary" href="/api/export">Export CSV (all data)</a>
      </div>
      <div className="returns-form">
        <label className="fld"><span>{single ? "Date" : "From"}</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        {!single && <label className="fld"><span>To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>}
        <label className="fld"><span>Product</span>
          <SearchSelect value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="all">All products</option>
            {products.data?.products.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
          </SearchSelect>
        </label>
      </div>
      <Error text={error || products.error} />
      {data && (
        <>
          <h3>Stock summary</h3>
          <div className="table-scroll">
            <table className="listing-table">
              <thead><tr><th>Product</th><th>SKU</th><th>Opening</th><th>Added</th><th>Sold</th><th>Sold in other stores</th><th>Returned</th><th>Closing</th></tr></thead>
              <tbody>
                {data.products.map((p) => (
                  <tr key={p.id}><td>{p.product}</td><td>{p.sku || "–"}</td><td>{p.opening}</td><td>{p.added}</td><td>{p.sold}</td><td>{p.other}</td><td>{p.returned}</td><td><strong>{p.closing}</strong></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>By channel</h3>
          <div className="table-scroll">
            <table className="listing-table">
              <thead><tr><th>Channel</th><th>Sold</th><th>Returned</th></tr></thead>
              <tbody>
                {data.channels.length ? data.channels.map((c) => <tr key={c.name}><td>{tag(c.name)}</td><td>{c.sold}</td><td>{c.returned}</td></tr>) : <tr><td colSpan={3}>No sales or returns.</td></tr>}
              </tbody>
            </table>
          </div>
          <h3>All movements</h3>
          <div className="table-scroll">
            <table className="listing-table">
              <thead><tr><th>Date</th><th>Product</th><th>What happened</th><th>Qty</th><th>Order ID</th><th>AWB</th><th>Channel</th><th>Note</th><th>Stock after</th></tr></thead>
              <tbody>
                {data.events.length ? data.events.map((e, i) => (
                  <tr key={i}>
                    <td>{when(e.at)}</td><td>{e.product}</td><td>{eventName(e)}</td>
                    <td>{e.type === "sale" ? -e.quantity : e.quantity}</td>
                    <td>{e.orderId || "–"}</td><td>{e.awb || "–"}</td><td>{e.channel ? tag(e.channel) : "–"}</td>
                    <td>{e.note || "–"}</td><td>{e.balance ?? "–"}</td>
                  </tr>
                )) : <tr><td colSpan={9}>Nothing on these dates.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}
`;
const start = read(f).indexOf("type HistoryEvent = {");
const end = out[f].indexOf("type User = {");
if (start < 0 || end < start) missing.push(f + " -> history page");
else out[f] = out[f].slice(0, start) + page + out[f].slice(end);

swap("src/app/dashboard.tsx", "The last 30 days at a glance.", "This month at a glance.");

if (missing.length) { console.log("Nothing changed. Send me this:\n" + missing.join("\n")); process.exit(1); }
for (const [file, code] of Object.entries(out)) fs.writeFileSync(file, code);
console.log("Done."); 