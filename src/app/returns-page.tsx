"use client";

import { useState, type FormEvent } from "react";

export type ReturnRow = { id: number; orderId: string; awb: string; type: string; quantity: number; status: string; platform: string; productName: string; sku: string };
type ListingOption = { id: number; platform: string; productName: string; sku: string };

const STATUS: Record<string, string> = { in_transit: "In transit", received: "Received", damaged: "Damaged", claim_filed: "Claim filed", restocked: "Restocked" };
const TYPE: Record<string, string> = { rto: "RTO (undelivered)", platform_return: "Platform return" };
const EMPTY = { platform: "", listingId: "", orderId: "", awb: "", type: "rto", quantity: "1" };

function Ranking({ title, items }: { title: string; items: { key: string; label: string; note: string; units: number }[] }) {
  const max = Math.max(...items.map((item) => item.units), 1);
  return (
    <div>
      <h3>{title}</h3>
      {items.length ? items.map((item) => (
        <div className="rank-row" key={item.key}>
          <span>{item.label}<br /><small>{item.note}</small></span>
          <strong>{item.units} units</strong>
          <div className="rank-bar"><span style={{ width: `${(item.units / max) * 100}%` }} /></div>
        </div>
      )) : <small>Nothing yet.</small>}
    </div>
  );
}

export default function ReturnsPage({ listings, returns, channels, onChanged }: { listings: ListingOption[]; returns: ReturnRow[]; channels: string[]; onChanged: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [platform, setPlatform] = useState("all");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(method: "POST" | "PATCH", body: object) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/returns", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onChanged();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await send("POST", form)) setForm({ ...EMPTY, platform: form.platform });
  }

  async function changeStatus(row: ReturnRow, status: string) {
    if (status === "restocked" && !window.confirm(`Add ${row.quantity} unit(s) back to ${row.platform} stock?`)) return;
    await send("PATCH", { id: row.id, status });
  }

  const shown = returns.filter((row) => platform === "all" || row.platform === platform);
  const count = (status: string) => shown.filter((row) => row.status === status).length;
  const totalUnits = shown.reduce((sum, row) => sum + row.quantity, 0);

  const group = (rows: ReturnRow[], keyOf: (row: ReturnRow) => string, labelOf: (row: ReturnRow) => string, noteOf: (key: string, n: number) => string) => {
    const map = new Map<string, { label: string; units: number; orders: number }>();
    rows.forEach((row) => {
      const key = keyOf(row);
      const entry = map.get(key) ?? { label: labelOf(row), units: 0, orders: 0 };
      entry.units += row.quantity;
      entry.orders += 1;
      map.set(key, entry);
    });
    return [...map].map(([key, v]) => ({ key, label: v.label, units: v.units, note: noteOf(key, v.orders) })).sort((a, b) => b.units - a.units);
  };
  const byPlatform = group(returns, (r) => r.platform, (r) => r.platform, (_k, n) => `${n} return${n === 1 ? "" : "s"}`);
  const byProduct = group(shown, (r) => r.sku, (r) => r.productName, (k, n) => `${k} · ${n} return${n === 1 ? "" : "s"}`);
  const channelListings = listings.filter((listing) => listing.platform === form.platform);

  return (
    <section className="panel returns-panel">
      <div className="panel-heading">
        <div><h2>Platform returns</h2><p>RTOs and returns sent back by marketplaces.</p></div>
        <select aria-label="Filter by marketplace" value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="all">All channels</option>
          {channels.map((name) => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="returns-total"><strong>{totalUnits}</strong>units returned in total ({shown.length} return{shown.length === 1 ? "" : "s"})</div>
      <div className="returns-counts">
        {Object.entries(STATUS).map(([key, label]) => <div key={key}><strong>{count(key)}</strong>{label}</div>)}
      </div>
      <div className="returns-summary">
        <Ranking title="Returns by platform" items={byPlatform} />
        <Ranking title="Products by returned units" items={byProduct} />
      </div>
      <form className="returns-form" onSubmit={(e) => void add(e)}>
        <select required aria-label="Returned from channel" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value, listingId: "" })}>
          <option value="">Returned from…</option>
          {channels.map((name) => <option key={name}>{name}</option>)}
        </select>
        <select required aria-label="Returned product" value={form.listingId} disabled={!form.platform} onChange={(e) => setForm({ ...form, listingId: e.target.value })}>
          <option value="">{form.platform && !channelListings.length ? "No listings on this channel" : "Choose product"}</option>
          {channelListings.map((l) => <option key={l.id} value={l.id}>{l.productName} ({l.sku})</option>)}
        </select>
        <input required maxLength={80} aria-label="Order ID" placeholder="Order ID" value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} />
        <input maxLength={80} aria-label="AWB number" placeholder="AWB number" value={form.awb} onChange={(e) => setForm({ ...form, awb: e.target.value })} />
        <select aria-label="Return type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {Object.entries(TYPE).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input required type="number" min="1" max="10000" aria-label="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        <button className="button button-primary" disabled={busy}>Log return</button>
      </form>
      {error && <div className="form-error" role="alert">{error}</div>}
      {shown.length ? (
        <div className="table-scroll">
          <table className="listing-table">
            <thead><tr><th>Product</th><th>Marketplace</th><th>Order ID / AWB</th><th>Type</th><th>Qty</th><th>Status</th></tr></thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id}>
                  <td>{row.productName}<br /><small>{row.sku}</small></td>
                  <td>{row.platform}</td>
                  <td>{row.orderId}<br /><small>{row.awb || "No AWB"}</small></td>
                  <td>{TYPE[row.type]}</td>
                  <td>{row.quantity}</td>
                  <td>
                    <select aria-label={`Status of order ${row.orderId}`} value={row.status} disabled={busy || row.status === "restocked"} onChange={(e) => void changeStatus(row, e.target.value)}>
                      {Object.entries(STATUS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty-state"><strong>No returns logged</strong><p>Log one above when a marketplace sends a parcel back.</p></div>}
    </section>
  );
}