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


function ExportData() {
  return (
    <Panel title="Export data" note="Download every product with its stock, sales and returns, split by channel.">
      <a className="button button-primary" href="/api/export" download>Download CSV</a>
    </Panel>
  );
}


function ResetData() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);


  async function reset() {
    setError("");
    if (!window.confirm("WARNING: this permanently deletes ALL products, stock, sales, returns and channels.\n\nThis cannot be undone. Continue?")) return;
    const typed = window.prompt('Type RESET to confirm.');
    if (typed !== "RESET") return setError(typed === null ? "" : "Reset cancelled. You must type RESET exactly.");
    setBusy(true);
    const result = await call("POST", "/api/reset", { confirm: "RESET" });
    setBusy(false);
    if (result.error) return setError(result.error);
    window.location.reload();
  }


  return (
    <Panel title="Danger zone" note="Delete all data and start fresh. This cannot be undone.">
      <button type="button" className="button button-secondary" disabled={busy} onClick={() => void reset()}>
        {busy ? "Resetting…" : "Reset all data"}
      </button>
      <Error text={error} />
    </Panel>
  );
}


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
      <ExportData />
      <ResetData />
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
        <label className="fld"><span>AWB number</span><input ref={awbRef} autoFocus maxLength={80} aria-label="AWB number" placeholder="Scan AWB number" value={form.awb}
          onChange={(e) => setForm({ ...form, awb: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); orderRef.current?.focus(); } }} /></label>
        <label className="fld"><span>Order ID</span><input ref={orderRef} required maxLength={80} aria-label="Order ID" placeholder="Scan order ID" value={form.orderId}
          onChange={(e) => setForm({ ...form, orderId: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); skuRef.current?.focus(); } }} /></label>
        <label className="fld"><span>SKU</span><input ref={skuRef} maxLength={80} aria-label="SKU" placeholder="Scan SKU (optional)" value={skuScan}
          onChange={(e) => setSkuScan(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); scanSku(); } }} /></label>
        <label className="fld"><span>Product</span><select ref={productRef} required aria-label="Product" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
          <option value="">Product…</option>
          {products.data?.products.map((p) => <option key={p.id} value={p.id}>{label(p)} ({p.onHand} left)</option>)}
        </select></label>
        <label className="fld"><span>Channel</span><select ref={channelRef} required aria-label="Channel" value={form.channelId} onChange={(e) => setForm({ ...form, channelId: e.target.value })}>
          <option value="">Channel…</option>
          {channels.data?.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label className="fld"><span>Quantity</span><input required type="number" min="1" aria-label="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
        <button className="button button-primary" disabled={busy}>Save sale</button>
      </form>
      <Error text={error || products.error || sales.error} />
      {message && <div className="notice notice-ok">{message}</div>}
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


export function ProductsPage({ onGoStock }: { onGoStock: () => void }) {
  const products = useLoad<{ products: Product[] }>("/api/products");
  const [form, setForm] = useState({ name: "", variant: "", sku: "" });
  const [edit, setEdit] = useState<{ id: number; name: string; variant: string; sku: string } | null>(null);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  const [search, setSearch] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);


  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("POST", "/api/products", form);
    setError(result.error);
    if (result.error) return;
    setForm({ name: "", variant: "", sku: "" });
    setAdded(true);
    void products.reload();
    nameRef.current?.focus();
  }


  async function saveEdit() {
    if (!edit) return;
    const result = await call("PATCH", "/api/products", edit);
    setError(result.error);
    if (!result.error) { setEdit(null); void products.reload(); }
  }


  async function remove(p: Product) {
    if (!window.confirm(`Delete ${label(p)}? Its stock entries are deleted too.`)) return;
    setError((await call("DELETE", `/api/products?id=${p.id}`)).error);
    void products.reload();
  }


  const list = products.data?.products ?? [];
  const text = search.trim().toLowerCase();
  const shown = list.filter((p) => !text || `${p.name} ${p.variant} ${p.sku}`.toLowerCase().includes(text));
  return (
    <>
      <Panel title="Add a product" note="Only the name is needed. Add one entry for each size or variant.">
        <form className="returns-form" onSubmit={(e) => void create(e)}>
          <label className="fld"><span>Product name</span><input ref={nameRef} required autoFocus maxLength={180} aria-label="Product name" placeholder="e.g. Cotton Kurti" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="fld"><span>Size or variant (optional)</span><input maxLength={60} aria-label="Size or variant (optional)" placeholder="e.g. M, Red / L" value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })} /></label>
          <label className="fld"><span>SKU ID (optional)</span><input maxLength={80} aria-label="SKU ID (optional)" placeholder="Scan or type SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></label>
          <button className="button button-primary">Add product</button>
        </form>
        <Error text={error || products.error} />
        {added && !error && (
          <div className="notice notice-ok">
            Product added. Next, add its stock. <button type="button" className="button button-secondary" onClick={onGoStock}>Go to Stock</button>
          </div>
        )}
      </Panel>
      <Panel title={`Your products (${list.length})`} note="Edit a name, size or SKU any time.">
        <div className="toolbar"><input aria-label="Search products" placeholder="Search name or SKU" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        {shown.length ? (
          <div className="table-scroll">
            <table className="listing-table">
              <thead><tr><th>Product</th><th>Size / variant</th><th>SKU</th><th>In stock</th><th /></tr></thead>
              <tbody>
                {shown.map((p) =>
                  edit?.id === p.id ? (
                    <tr key={p.id}>
                      <td><input aria-label="Name" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></td>
                      <td><input aria-label="Variant" value={edit.variant} onChange={(e) => setEdit({ ...edit, variant: e.target.value })} /></td>
                      <td><input aria-label="SKU" value={edit.sku} onChange={(e) => setEdit({ ...edit, sku: e.target.value })} /></td>
                      <td>{p.onHand}</td>
                      <td className="row-actions"><button type="button" className="button button-primary" onClick={() => void saveEdit()}>Save</button><button type="button" className="button button-secondary" onClick={() => setEdit(null)}>Cancel</button></td>
                    </tr>
                  ) : (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td><td>{p.variant || "–"}</td><td>{p.sku || "–"}</td><td>{p.onHand}</td>
                      <td className="row-actions"><button type="button" className="button button-secondary" onClick={() => setEdit({ id: p.id, name: p.name, variant: p.variant, sku: p.sku })}>Edit</button><button type="button" className="button button-secondary" onClick={() => void remove(p)}>Delete</button></td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state"><strong>{list.length ? "No match" : "No products yet"}</strong><p>{list.length ? "Try another name or SKU." : "Add your first product above."}</p></div>
        )}
      </Panel>
    </>
  );
}


export function StockPage({ onGoProducts }: { onGoProducts: () => void }) {
  const products = useLoad<{ products: Product[] }>("/api/products");
  const [add, setAdd] = useState({ productId: "", quantity: "", note: "" });
  const [skuScan, setSkuScan] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "out">("all");
  const [search, setSearch] = useState("");
  const qtyRef = useRef<HTMLInputElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const formRef = useRef<HTMLDivElement>(null);


  async function addStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("POST", "/api/stock", add);
    setError(result.error);
    if (result.error) return;
    const p = list.find((item) => String(item.id) === add.productId);
    setMessage(`${p ? label(p) : "Product"}: now ${result.data.onHand} in stock.`);
    setAdd({ ...add, productId: "", quantity: "", note: "" });
    void products.reload();
    setSkuScan("");
  }


  function pickRow(p: Product) {
    setAdd({ ...add, productId: String(p.id) });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    qtyRef.current?.focus();
  }


  const list = products.data?.products ?? [];
  const text = search.trim().toLowerCase();
  const shown = list.filter((p) => (filter === "all" || (filter === "out" ? p.onHand <= 0 : p.onHand <= LOW)) && (!text || `${p.name} ${p.variant} ${p.sku}`.toLowerCase().includes(text)));
  const low = list.filter((p) => p.onHand > 0 && p.onHand <= LOW).length;
  const out = list.filter((p) => p.onHand <= 0).length;


  if (products.data && !list.length) {
    return (
      <Panel title="Stock" note="Add stock whenever new stock arrives.">
        <div className="empty-state"><strong>No products yet</strong><p>Add your products first, then come back to add stock.</p><button type="button" className="button button-primary" onClick={onGoProducts}>Go to Products</button></div>
      </Panel>
    );
  }


  return (
    <>
      <div className="metrics-grid">
        {([["Units in stock", list.reduce((sum, p) => sum + p.onHand, 0)], ["Products", list.length], ["Low stock", low], ["Out of stock", out]] as [string, number][]).map(([name, value]) => (
          <article className="metric-card" key={name}><div className="metric-card-top"><span className="metric-label">{name}</span></div><div className="metric-value">{value}</div></article>
        ))}
      </div>
      <div ref={formRef}>
        <Panel title="New stock arrived" note="Scan the SKU or choose the product, then enter how many came.">
          <form className="returns-form" onSubmit={(e) => void addStock(e)}>
            <label className="fld"><span>Scan SKU (optional)</span><input maxLength={80} aria-label="Scan SKU (optional)" placeholder="Scan SKU" value={skuScan}
              onChange={(e) => setSkuScan(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const found = pickBySku(list, skuScan);
                if (found) { setAdd({ ...add, productId: String(found.id) }); setSkuScan(""); setError(""); qtyRef.current?.focus(); }
                else { setError(skuScan.trim() ? "No product with that SKU." : ""); selectRef.current?.focus(); }
              }} /></label>
            <label className="fld"><span>Product</span><select ref={selectRef} required aria-label="Product" value={add.productId} onChange={(e) => setAdd({ ...add, productId: e.target.value })}>
              <option value="">Choose product…</option>
              {list.map((p) => <option key={p.id} value={p.id}>{label(p)} ({p.onHand} now)</option>)}
            </select></label>
            <label className="fld"><span>Quantity arrived</span><input ref={qtyRef} required type="number" aria-label="Quantity arrived" placeholder="Use minus to correct" value={add.quantity} onChange={(e) => setAdd({ ...add, quantity: e.target.value })} /></label>
            <label className="fld"><span>Note (optional)</span><input maxLength={200} aria-label="Note (optional)" placeholder="Supplier, bill no." value={add.note} onChange={(e) => setAdd({ ...add, note: e.target.value })} /></label>
            <button className="button button-primary">Add to stock</button>
          </form>
          <Error text={error || products.error} />
          {message && !error && <div className="notice notice-ok">{message}</div>}
        </Panel>
      </div>
      <Panel title="Current stock" note="Tap Add stock on a row to fill the form above.">
        <div className="toolbar">
          <input aria-label="Search stock" placeholder="Search name or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
          {(["all", "low", "out"] as const).map((key) => (
            <button key={key} type="button" className={`chip ${filter === key ? "chip-active" : ""}`} onClick={() => setFilter(key)}>{key === "all" ? "All" : key === "low" ? "Low" : "Out of stock"}</button>
          ))}
        </div>
        {shown.length ? (
          <div className="table-scroll">
            <table className="listing-table">
              <thead><tr><th>Product</th><th>SKU</th><th>In stock</th><th>Status</th><th /></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong>{p.variant && <><br /><small>{p.variant}</small></>}</td><td>{p.sku || "–"}</td><td><strong>{p.onHand}</strong></td>
                    <td><span className={`stock-flag ${p.onHand <= 0 ? "stock-flag-bad" : p.onHand <= LOW ? "stock-flag-warn" : "stock-flag-ok"}`}>{p.onHand <= 0 ? "Out of stock" : p.onHand <= LOW ? "Low stock" : "OK"}</span></td>
                    <td className="row-actions"><button type="button" className="button button-secondary" onClick={() => pickRow(p)}>Add stock</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty-state"><strong>Nothing here</strong><p>No products match this filter.</p></div>}
      </Panel>
    </>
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
        <label className="fld"><span>AWB number</span><input ref={rmpRef} autoFocus maxLength={80} aria-label="AWB number" placeholder="Scan AWB number" value={form.rmpNumber}
          onChange={(e) => setForm({ ...form, rmpNumber: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); orderRef.current?.focus(); } }} /></label>
        <label className="fld"><span>Order ID</span><input ref={orderRef} required maxLength={80} aria-label="Order ID" placeholder="Scan order ID" value={form.orderId}
          onChange={(e) => setForm({ ...form, orderId: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void lookup(); } }} /></label>
        <label className="fld"><span>Product</span><select ref={productRef} required aria-label="Product" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
          <option value="">Product…</option>
          {products.data?.products.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </select></label>
        <label className="fld"><span>Channel</span><select required aria-label="Channel" value={form.channelId} onChange={(e) => setForm({ ...form, channelId: e.target.value })}>
          <option value="">Channel…</option>
          {channels.data?.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label className="fld"><span>Type</span><select aria-label="Type" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="return">Return</option>
          <option value="cancelled">Cancelled order</option>
        </select></label>
        <label className="fld"><span>Quantity</span><input required type="number" min="1" aria-label="Quantity" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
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
        <label className="fld"><span>New channel</span><input required minLength={2} maxLength={40} aria-label="New channel" placeholder="New channel name, e.g. Ajio" value={name} onChange={(e) => setName(e.target.value)} /></label>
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
        <label className="fld"><span>Search</span><input autoFocus aria-label="Search" placeholder="Type or scan SKU ID, or product name" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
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