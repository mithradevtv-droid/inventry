"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

type Product = { id: number; name: string; variant: string; sku: string; onHand: number };
type Channel = { id: number; name: string; sold: number; returned: number };
type Row = { label: string; units: number; n: number };
type Sale = { id: number; orderId: string; awb: string; productId: number; channelId: number; product: string; variant: string; channel: string; quantity: number; createdAt: string };
type Return = { id: number; rmpNumber: string; orderId: string; product: string; variant: string; channel: string; quantity: number; kind: string; createdAt: string };

const LOW = 5;
const full = (name: string, variant: string) => (variant ? `${name} · ${variant}` : name);
const label = (p: { name: string; variant: string; sku: string }) => full(p.name, p.variant) + (p.sku ? ` [${p.sku}]` : "");
const pickBySku = (list: Product[] | undefined, value: string) => list?.find((p) => p.sku && p.sku === value.trim().toUpperCase());
const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function call(method: string, url: string, body?: object) {
  try {
    const response = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json();
    return response.ok ? { data, error: "" } : { data: null, error: String(data.error ?? "Request failed.") };
  } catch {
    return { data: null, error: "Network problem. Try again." };
  }
}

function useLoad<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    const result = await call("GET", url);
    setError(result.error);
    if (!result.error) setData(result.data as T);
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);
  return { data, error, reload };
}

function Ranking({ title, rows }: { title: string; rows: Row[] }) {
  const max = Math.max(...rows.map((row) => Number(row.units)), 1);
  return (
    <div>
      <h3>{title}</h3>
      {rows.length ? rows.map((row) => (
        <div className="rank-row" key={row.label}>
          <span>{row.label}<br /><small>{row.n} order{row.n === 1 ? "" : "s"}</small></span>
          <strong>{row.units} units</strong>
          <div className="rank-bar"><span style={{ width: `${(Number(row.units) / max) * 100}%` }} /></div>
        </div>
      )) : <small>Nothing yet.</small>}
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="panel returns-panel">
      <div className="panel-heading"><div><h2>{title}</h2><p>{note}</p></div></div>
      {children}
    </section>
  );
}

const Error = ({ text }: { text: string }) => (text ? <div className="form-error" role="alert">{text}</div> : null);

type Summary = { soldUnits: number; orders: number; returnedUnits: number; lowStock: number; salesByChannel: Row[]; salesByProduct: Row[]; returnsByChannel: Row[]; returnsByProduct: Row[] };

export function Overview() {
  const { data, error } = useLoad<Summary>("/api/overview");
  const cards: [string, number | string][] = data ? [["Units sold (30 days)", data.soldUnits], ["Orders (30 days)", data.orders], ["Units returned (30 days)", data.returnedUnits], ["Low or out of stock", data.lowStock]] : [];
  return (
    <>
      <Error text={error} />
      <div className="metrics-grid">
        {cards.map(([label, value]) => (
          <article className="metric-card" key={label}>
            <div className="metric-card-top"><span className="metric-label">{label}</span></div>
            <div className="metric-value">{value}</div>
          </article>
        ))}
      </div>
      {data && (
        <Panel title="Last 30 days" note="Sales and returns by channel and product.">
          <div className="returns-summary">
            <Ranking title="Sold by channel" rows={data.salesByChannel} />
            <Ranking title="Top selling products" rows={data.salesByProduct} />
            <Ranking title="Returns by channel" rows={data.returnsByChannel} />
            <Ranking title="Most returned products" rows={data.returnsByProduct} />
          </div>
        </Panel>
      )}
    </>
  );
}

export function SalesPage() {
  const products = useLoad<{ products: Product[] }>("/api/products");
  const channels = useLoad<{ channels: Channel[] }>("/api/channels");
  const sales = useLoad<{ sales: Sale[] }>("/api/sales");
  const [form, setForm] = useState({ awb: "", orderId: "", productId: "", channelId: "", quantity: "1" });
  const [skuScan, setSkuScan] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const awbRef = useRef<HTMLInputElement>(null);
  const orderRef = useRef<HTMLInputElement>(null);
  const skuRef = useRef<HTMLInputElement>(null);
  const productRef = useRef<HTMLSelectElement>(null);
  const channelRef = useRef<HTMLSelectElement>(null);

  function scanSku() {
    const found = pickBySku(products.data?.products, skuScan);
    if (!found) { setError(skuScan.trim() ? "No product with that SKU." : ""); return productRef.current?.focus(); }
    setError("");
    setForm((f) => ({ ...f, productId: String(found.id) }));
    setSkuScan("");
    (form.channelId ? orderRef.current : channelRef.current)?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await call("POST", "/api/sales", form);
    setBusy(false);
    if (result.error) return setError(result.error);
    setMessage(`Order ${form.orderId} saved. ${result.data.onHand} left in stock.`);
    setForm({ ...form, awb: "", orderId: "", quantity: "1" });
    void products.reload();
    void channels.reload();
    void sales.reload();
    awbRef.current?.focus();
  }

  async function undo(sale: Sale) {
    if (!window.confirm(`Undo order ${sale.orderId}? ${sale.quantity} unit(s) go back to stock.`)) return;
    const result = await call("DELETE", `/api/sales?id=${sale.id}`);
    setError(result.error);
    void products.reload();
    void sales.reload();
  }

  return (
    <Panel title="Record a sale" note="Scan the AWB and order ID, then the product and channel. Stock drops.">
      <form className="returns-form" onSubmit={(e) => void save(e)}>
        <input ref={awbRef} autoFocus maxLength={80} aria-label="AWB number" placeholder="Scan AWB number" value={form.awb}
          onChange={(e) => setForm({ ...form, awb: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); orderRef.current?.focus(); } }} />
        <input ref={orderRef} required maxLength={80} aria-label="Order ID" placeholder="Scan order ID" value={form.orderId}
          onChange={(e) => setForm({ ...form, orderId: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); skuRef.current?.focus(); } }} />
        <input ref={skuRef} maxLength={80} aria-label="SKU" placeholder="Scan SKU (optional)" value={skuScan}
          onChange={(e) => setSkuScan(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scanSku(); } }} />
        <select ref={productRef} required aria-label="Product" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
          <option value="">Product…</option>
          {products.data?.products.map((p) => <option key={p.id} value={p.id}>{label(p)} ({p.onHand} left)</option>)}
        </select>
        <select ref={channelRef} required aria-label="Channel" value={form.channelId} onChange={(e) => setForm({ ...form, channelId: e.target.value })}>
          <option value="">Channel…</option>
          {channels.data?.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input required type="number" min="1" aria-label="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        <button className="button button-primary" disabled={busy}>Save sale</button>
      </form>
      <Error text={error || products.error || sales.error} />
      {message && <div className="returns-total">{message}</div>}
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>Order ID</th><th>AWB</th><th>Product</th><th>Channel</th><th>Qty</th><th>Time</th><th /></tr></thead>
          <tbody>
            {sales.data?.sales.map((s) => (
              <tr key={s.id}>
                <td>{s.orderId}</td><td>{s.awb || "–"}</td><td>{full(s.product, s.variant)}</td><td>{s.channel}</td><td>{s.quantity}</td><td>{when(s.createdAt)}</td>
                <td><button className="button button-secondary" type="button" onClick={() => void undo(s)}>Undo</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function StockPage() {
  const products = useLoad<{ products: Product[] }>("/api/products");
  const [newProduct, setNewProduct] = useState({ name: "", variant: "", sku: "", openingStock: "" });
  const [add, setAdd] = useState({ productId: "", quantity: "", note: "" });
  const [skuScan, setSkuScan] = useState("");
  const qtyRef = useRef<HTMLInputElement>(null);
  const addSelectRef = useRef<HTMLSelectElement>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("POST", "/api/products", newProduct);
    setError(result.error);
    if (!result.error) { setNewProduct({ name: "", variant: "", sku: "", openingStock: "" }); setMessage("Product added."); void products.reload(); }
  }

  async function addStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("POST", "/api/stock", add);
    setError(result.error);
    if (!result.error) { setAdd({ ...add, quantity: "", note: "" }); setMessage(`Saved. Now ${result.data.onHand} in stock.`); void products.reload(); }
  }

  const list = products.data?.products ?? [];
  return (
    <Panel title="Stock" note="One stock per product and size. Add stock when new stock arrives.">
      <div className="returns-counts">
        <div><strong>{list.reduce((sum, p) => sum + p.onHand, 0)}</strong>Units in stock</div>
        <div><strong>{list.filter((p) => p.onHand <= LOW).length}</strong>Low or out of stock</div>
      </div>
      <form className="returns-form" onSubmit={(e) => void addStock(e)}>
        <input maxLength={80} aria-label="SKU" placeholder="Scan SKU (optional)" value={skuScan}
          onChange={(e) => setSkuScan(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const found = pickBySku(list, skuScan);
            if (found) { setAdd({ ...add, productId: String(found.id) }); setSkuScan(""); setError(""); qtyRef.current?.focus(); }
            else { setError(skuScan.trim() ? "No product with that SKU." : ""); addSelectRef.current?.focus(); }
          }} />
        <select ref={addSelectRef} required aria-label="Product" value={add.productId} onChange={(e) => setAdd({ ...add, productId: e.target.value })}>
          <option value="">Add stock to…</option>
          {list.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </select>
        <input ref={qtyRef} required type="number" aria-label="Quantity" placeholder="Qty (minus to correct)" value={add.quantity} onChange={(e) => setAdd({ ...add, quantity: e.target.value })} />
        <input maxLength={200} aria-label="Note" placeholder="Note (optional)" value={add.note} onChange={(e) => setAdd({ ...add, note: e.target.value })} />
        <button className="button button-primary">Add stock</button>
      </form>
      <form className="returns-form" onSubmit={(e) => void create(e)}>
        <input required maxLength={180} aria-label="Product name" placeholder="New product name" value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })} />
        <input maxLength={60} aria-label="Variant" placeholder="Size / variant (optional)" value={newProduct.variant} onChange={(e) => setNewProduct({ ...newProduct, variant: e.target.value })} />
        <input maxLength={80} aria-label="SKU ID" placeholder="SKU ID (optional)" value={newProduct.sku} onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })} />
        <input type="number" min="0" aria-label="Opening stock" placeholder="Opening stock" value={newProduct.openingStock} onChange={(e) => setNewProduct({ ...newProduct, openingStock: e.target.value })} />
        <button className="button button-secondary">Add product</button>
      </form>
      <Error text={error || products.error} />
      {message && !error && <div className="returns-total">{message}</div>}
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>Product</th><th>SKU</th><th>In stock</th><th>Status</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>{full(p.name, p.variant)}</td><td>{p.sku || "–"}</td><td><strong>{p.onHand}</strong></td>
                <td><span className={`stock-flag ${p.onHand <= 0 ? "stock-flag-bad" : p.onHand <= LOW ? "stock-flag-warn" : "stock-flag-ok"}`}>{p.onHand <= 0 ? "Out of stock" : p.onHand <= LOW ? "Low stock" : "OK"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function ReturnsPage() {
  const products = useLoad<{ products: Product[] }>("/api/products");
  const channels = useLoad<{ channels: Channel[] }>("/api/channels");
  const returns = useLoad<{ returns: Return[] }>("/api/returns");
  const [form, setForm] = useState({ rmpNumber: "", orderId: "", productId: "", channelId: "", quantity: "1", kind: "return" });
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const orderRef = useRef<HTMLInputElement>(null);
  const rmpRef = useRef<HTMLInputElement>(null);
  const productRef = useRef<HTMLSelectElement>(null);

  // Scanning the order ID fills product and channel from the recorded sale.
  async function lookup() {
    if (!form.orderId.trim()) return;
    const result = await call("GET", `/api/sales?order=${encodeURIComponent(form.orderId.trim())}`);
    const found: Sale[] = result.data?.sales ?? [];
    if (found.length === 1) {
      setForm((f) => ({ ...f, productId: String(found[0].productId), channelId: String(found[0].channelId), quantity: String(found[0].quantity) }));
      setHint(`Found: ${full(found[0].product, found[0].variant)} on ${found[0].channel}.`);
    } else if (found.length > 1) {
      setForm((f) => ({ ...f, channelId: String(found[0].channelId) }));
      setHint(`${found.length} products in this order. Choose the returned one.`);
      productRef.current?.focus();
    } else setHint("No sale found for this order. Choose the product and channel.");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("POST", "/api/returns", form);
    setError(result.error);
    if (result.error) return;
    setForm({ ...form, rmpNumber: "", orderId: "", productId: "", quantity: "1" });
    setHint("");
    void returns.reload();
    void channels.reload();
    rmpRef.current?.focus();
  }

  async function remove(row: Return) {
    if (!window.confirm(`Delete the return for order ${row.orderId}?`)) return;
    setError((await call("DELETE", `/api/returns?id=${row.id}`)).error);
    void returns.reload();
  }

  const rows = returns.data?.returns ?? [];
  const group = (keyOf: (r: Return) => string): Row[] => {
    const map = new Map<string, Row>();
    rows.forEach((r) => {
      const row = map.get(keyOf(r)) ?? { label: keyOf(r), units: 0, n: 0 };
      row.units += r.quantity;
      row.n += 1;
      map.set(row.label, row);
    });
    return [...map.values()].sort((a, b) => b.units - a.units);
  };

  return (
    <Panel title="Returns" note="Scan the AWB number and the order ID. Returns do not go back to stock.">
      <div className="returns-total"><strong>{rows.reduce((sum, r) => sum + r.quantity, 0)}</strong>units returned or cancelled in total</div>
      <div className="returns-summary">
        <Ranking title="Returns by channel (highest first)" rows={group((r) => r.channel)} />
        <Ranking title="Returns by product (highest first)" rows={group((r) => full(r.product, r.variant))} />
      </div>
      <form className="returns-form" onSubmit={(e) => void save(e)}>
        <input ref={rmpRef} autoFocus maxLength={80} aria-label="AWB number" placeholder="Scan AWB number" value={form.rmpNumber}
          onChange={(e) => setForm({ ...form, rmpNumber: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); orderRef.current?.focus(); } }} />
        <input ref={orderRef} required maxLength={80} aria-label="Order ID" placeholder="Scan order ID" value={form.orderId}
          onChange={(e) => setForm({ ...form, orderId: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookup(); } }} />
        <select ref={productRef} required aria-label="Product" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
          <option value="">Product…</option>
          {products.data?.products.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </select>
        <select required aria-label="Channel" value={form.channelId} onChange={(e) => setForm({ ...form, channelId: e.target.value })}>
          <option value="">Channel…</option>
          {channels.data?.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="Type" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="return">Return</option>
          <option value="cancelled">Cancelled order</option>
        </select>
        <input required type="number" min="1" aria-label="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        <button className="button button-primary">Save return</button>
      </form>
      {hint && <div className="returns-total">{hint}</div>}
      <Error text={error || returns.error} />
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>AWB no.</th><th>Order ID</th><th>Product</th><th>Channel</th><th>Qty</th><th>Type</th><th>Time</th><th /></tr></thead>
          <tbody>
            {rows.slice(0, 100).map((r) => (
              <tr key={r.id}>
                <td>{r.rmpNumber || "–"}</td><td>{r.orderId}</td><td>{full(r.product, r.variant)}</td><td>{r.channel}</td><td>{r.quantity}</td>
                <td>{r.kind === "cancelled" ? "Cancelled" : "Return"}</td><td>{when(r.createdAt)}</td>
                <td><button className="button button-secondary" type="button" onClick={() => void remove(r)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function ChannelsPage() {
  const channels = useLoad<{ channels: Channel[] }>("/api/channels");
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("POST", "/api/channels", { name });
    setError(result.error);
    if (!result.error) { setName(""); void channels.reload(); }
  }

  return (
    <Panel title="Channels" note="Where you sell. Sold and returned units for each.">
      <form className="returns-form" onSubmit={(e) => void add(e)}>
        <input required minLength={2} maxLength={40} aria-label="New channel" placeholder="New channel name, e.g. Ajio" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="button button-primary">Create channel</button>
      </form>
      <Error text={error || channels.error} />
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>Channel</th><th>Units sold</th><th>Units returned</th><th>Return rate</th></tr></thead>
          <tbody>
            {channels.data?.channels.map((c) => (
              <tr key={c.id}><td>{c.name}</td><td>{c.sold}</td><td>{c.returned}</td><td>{c.sold ? `${Math.round((c.returned / c.sold) * 100)}%` : "–"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

type HistoryEvent = { type: "stock" | "sale" | "return"; at: string; quantity: number; orderId: string; awb: string; channel: string; note: string; kind: string; balance: number | null };
type History = {
  product: { id: number; name: string; variant: string; sku: string };
  totals: { added: number; removed: number; sold: number; returned: number; inStock: number };
  channels: { name: string; sold: number; returned: number }[];
  events: HistoryEvent[];
};

const eventName = (e: HistoryEvent) =>
  e.type === "stock" ? (e.quantity > 0 ? "Stock added" : "Stock corrected") : e.type === "sale" ? "Sold" : e.kind === "cancelled" ? "Cancelled order" : "Returned";

export function HistoryPage() {
  const products = useLoad<{ products: Product[] }>("/api/products");
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<History | null>(null);
  const [mode, setMode] = useState<"simple" | "detailed">("simple");
  const [error, setError] = useState("");

  const text = query.trim().toLowerCase();
  const matches = text ? (products.data?.products ?? []).filter((p) => `${p.name} ${p.variant} ${p.sku}`.toLowerCase().includes(text)).slice(0, 12) : [];

  async function open(id: number) {
    setError("");
    const result = await call("GET", `/api/history?productId=${id}`);
    setError(result.error);
    if (!result.error) { setHistory(result.data); setQuery(""); }
  }

  return (
    <Panel title="Product history" note="Search by SKU or product name to see everything that happened to it.">
      <form className="returns-form" onSubmit={(e) => { e.preventDefault(); const exact = matches.find((p) => p.sku && p.sku.toLowerCase() === text); const pick = exact ?? matches[0]; if (pick) void open(pick.id); }}>
        <input autoFocus aria-label="Search" placeholder="Type or scan SKU ID, or product name" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="button button-primary">Search</button>
      </form>
      <Error text={error || products.error} />
      {text && !matches.length && <div className="returns-total">No product found.</div>}
      {matches.length > 0 && (
        <div className="returns-total">
          {matches.map((p) => (
            <button key={p.id} type="button" className="button button-secondary" style={{ display: "block", width: "100%", textAlign: "left", marginBottom: 6 }} onClick={() => void open(p.id)}>
              {full(p.name, p.variant)} {p.sku ? `· ${p.sku}` : ""} · {p.onHand} in stock
            </button>
          ))}
        </div>
      )}
      {history && (
        <>
          <div className="returns-total"><strong>{full(history.product.name, history.product.variant)}</strong>{history.product.sku && `SKU ${history.product.sku}`}</div>
          <div className="returns-total">
            <button type="button" className={`button ${mode === "simple" ? "button-primary" : "button-secondary"}`} onClick={() => setMode("simple")}>Simple</button>{" "}
            <button type="button" className={`button ${mode === "detailed" ? "button-primary" : "button-secondary"}`} onClick={() => setMode("detailed")}>Detailed</button>
          </div>
          {mode === "simple" ? (
            <>
              <div className="returns-counts">
                <div><strong>{history.totals.inStock}</strong>In stock now</div>
                <div><strong>{history.totals.added}</strong>Total stock added</div>
                <div><strong>{history.totals.sold}</strong>Total sold</div>
                <div><strong>{history.totals.returned}</strong>Returned or cancelled</div>
              </div>
              {history.totals.removed > 0 && <div className="returns-total"><small>{history.totals.removed} unit(s) removed by corrections.</small></div>}
              <div className="table-scroll">
                <table className="listing-table">
                  <thead><tr><th>Channel</th><th>Sold</th><th>Returned</th></tr></thead>
                  <tbody>
                    {history.channels.length ? history.channels.map((c) => <tr key={c.name}><td>{c.name}</td><td>{c.sold}</td><td>{c.returned}</td></tr>) : <tr><td colSpan={3}>No sales yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="table-scroll">
              <table className="listing-table">
                <thead><tr><th>Date</th><th>What happened</th><th>Qty</th><th>Order ID</th><th>AWB</th><th>Channel</th><th>Note</th><th>Stock after</th></tr></thead>
                <tbody>
                  {history.events.map((e, i) => (
                    <tr key={i}>
                      <td>{when(e.at)}</td><td>{eventName(e)}</td>
                      <td>{e.type === "stock" ? (e.quantity > 0 ? `+${e.quantity}` : e.quantity) : e.type === "sale" ? `-${e.quantity}` : e.quantity}</td>
                      <td>{e.orderId || "–"}</td><td>{e.awb || "–"}</td><td>{e.channel || "–"}</td>
                      <td>{e.type === "return" ? "Not added to stock" : e.note || "–"}</td>
                      <td>{e.balance ?? "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}