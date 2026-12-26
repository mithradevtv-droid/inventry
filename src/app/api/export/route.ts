import { denied, owner } from "@/db/account";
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
