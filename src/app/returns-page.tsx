"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type ReturnRow = { id: number; orderId: string; awb: string; type: string; quantity: number; status: string; platform: string; productName: string; sku: string };
type ListingOption = { id: number; platform: string; productName: string; sku: string };

const STATUS: Record<string, string> = { in_transit: "In transit", received: "Received", damaged: "Damaged", claim_filed: "Claim filed", restocked: "Restocked" };
const TYPE: Record<string, string> = { rto: "RTO (undelivered)", platform_return: "Platform return" };
const EMPTY = { listingId: "", orderId: "", awb: "", type: "rto", quantity: "1" };

export default function ReturnsPage({ listings, onStockChange }: { listings: ListingOption[]; onStockChange: () => void }) {
  const [rows, setRows] = useState<ReturnRow[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [platform, setPlatform] = useState("all");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/returns", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setRows(data.returns);
    } catch {
      setError("Could not load returns. Refresh to try again.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function send(method: "POST" | "PATCH", body: object) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/returns", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      await load();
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
    if (await send("POST", form)) setForm(EMPTY);
  }

  async function changeStatus(row: ReturnRow, status: string) {
    if (status === "restocked" && !window.confirm(`Add ${row.quantity} unit(s) back to ${row.platform} stock?`)) return;
    if ((await send("PATCH", { id: row.id, status })) && status === "restocked") onStockChange();
  }

  const shown = rows.filter((row) => platform === "all" || row.platform === platform);
  const count = (status: string) => shown.filter((row) => row.status === status).length;

  return (
    <section className="panel returns-panel">
      <div className="panel-heading">
        <div><h2>Platform returns</h2><p>RTOs and returns sent back by marketplaces.</p></div>
        <select aria-label="Filter by marketplace" value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="all">All channels</option>
          {[...new Set(rows.map((row) => row.platform))].map((name) => <option key={name}>{name}</option>)}
        </select>
      </div>
      <div className="returns-counts">
        {Object.entries(STATUS).map(([key, label]) => <div key={key}><strong>{count(key)}</strong>{label}</div>)}
      </div>
      <form className="returns-form" onSubmit={(e) => void add(e)}>
        <select required aria-label="Listing" value={form.listingId} onChange={(e) => setForm({ ...form, listingId: e.target.value })}>
          <option value="">Choose listing</option>
          {listings.map((l) => <option key={l.id} value={l.id}>{l.platform}: {l.productName} ({l.sku})</option>)}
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
