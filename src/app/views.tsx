"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type Ref, type SelectHTMLAttributes } from "react";

type Product = { id: number; name: string; variant: string; sku: string; onHand: number };
type Channel = { id: number; name: string; logo: string; sold: number; returned: number };
type Row = { label: string; units: number; n: number };
type Sale = { id: number; orderId: string; awb: string; productId: number; channelId: number; product: string; variant: string; channel: string; quantity: number; createdAt: string };
type Return = { id: number; rmpNumber: string; orderId: string; product: string; variant: string; channel: string; quantity: number; kind: string; createdAt: string };

const LOW = 5;
const KIND: Record<string, string> = { rto: "RTO", refund: "Refund", exchange: "Exchange", cancelled: "Cancel", return: "Return" };
const full = (name: string, variant: string) => (variant ? `${name} · ${variant}` : name);
const label = (p: { name: string; variant: string; sku: string }) => full(p.name, p.variant) + (p.sku ? ` [${p.sku}]` : "");
const pickBySku = (list: Product[] | undefined, value: string) => list?.find((p) => p.sku && p.sku === value.trim().toUpperCase());
const when = (value: string) => new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function call(method: string, url: string, body?: object) {
  try {
    const response = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    if (response.status === 401) window.location.assign("/login");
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

// Shows a channel's small logo next to its name.
function useChannelTag() {
  const { data } = useLoad<{ channels: Channel[] }>("/api/channels");
  return (name: string) => (
    <>
      <ChannelLogo channel={{ name, logo: data?.channels.find((c) => c.name === name)?.logo ?? "" }} />
      {name}
    </>
  );
}

// A dropdown you can type in to search.
function SearchSelect({ children, required, ref, onKeyDown, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }) {
  const select = useRef<HTMLSelectElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [shownText, setShownText] = useState("");
  const [options, setOptions] = useState<{ value: string; label: string }[]>([]);

  // Share the hidden dropdown with the page, but send focus to the typing box.
  const attach = (el: HTMLSelectElement | null) => {
    select.current = el;
    if (el) el.focus = () => input.current?.focus();
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  const sync = () => {
    const current = select.current?.selectedOptions[0];
    setShownText(current?.value ? current.text : "");
  };
  useEffect(() => {
    sync();
  });

  const show = () => {
    setOptions(Array.from(select.current?.options ?? []).filter((o) => o.value && !o.disabled).map((o) => ({ value: o.value, label: o.text })));
    setOpen(true);
  };
  const close = () => { setOpen(false); setQuery(""); };
  const choose = (value: string) => {
    const el = select.current!;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    sync();
    close();
  };
  const matches = options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()));

  function keys(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") return close();
    if (e.key === "Enter") {
      // Typed something: Enter takes the first match.
      if (open && query) {
        e.preventDefault();
        if (matches[0]) choose(matches[0].value);
        return;
      }
      close();
    }
    onKeyDown?.(e as unknown as KeyboardEvent<HTMLSelectElement>);
  }

  return (
    <div className="search-select">
      <input ref={input} value={open ? query : shownText} placeholder={open && shownText ? shownText : "Type to search"}
        required={required && !shownText} disabled={props.disabled} aria-label={props["aria-label"]} autoComplete="off"
        onFocus={show} onClick={show} onBlur={close}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onKeyDown={keys} />
      <select {...props} ref={attach} tabIndex={-1} aria-hidden="true" className="search-select-real">{children}</select>
      {open && (
        <div className="search-select-list">
          {matches.map((o) => (
            <button type="button" key={o.value} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o.value)}>{o.label}</button>
          ))}
          {!matches.length && <span>No match</span>}
        </div>
      )}
    </div>
  );
}

function Ranking({ title, rows, render }: { title: string; rows: Row[]; render?: (label: string) => ReactNode }) {
  const max = Math.max(...rows.map((row) => Number(row.units)), 1);
  return (
    <div>
      <h3>{title}</h3>
      {rows.length ? rows.map((row) => (
        <div className="rank-row" key={row.label}>
          <span>{render ? render(row.label) : row.label}<br /><small>{row.n} order{row.n === 1 ? "" : "s"}</small></span>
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
  const tag = useChannelTag();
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
            <Ranking title="Sold by channel" rows={data.salesByChannel} render={tag} />
            <Ranking title="Top selling products" rows={data.salesByProduct} />
            <Ranking title="Returns by channel" rows={data.returnsByChannel} render={tag} />
            <Ranking title="Most returned products" rows={data.returnsByProduct} />
          </div>
        </Panel>
      )}
    </>
  );
}

type Line = { productId: number; quantity: number };

export function SalesPage() {
  const tag = useChannelTag();
  const products = useLoad<{ products: Product[] }>("/api/products");
  const channels = useLoad<{ channels: Channel[] }>("/api/channels");
  const sales = useLoad<{ sales: Sale[] }>("/api/sales");
  const [channelId, setChannelId] = useState("");
  const [awb, setAwb] = useState("");
  const [orderId, setOrderId] = useState("");
  const [pick, setPick] = useState("");
  const [sku, setSku] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const awbRef = useRef<HTMLInputElement>(null);
  const orderRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLSelectElement>(null);
  const skuRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);

  // The channel stays selected for every order, even after a reload.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setChannelId(localStorage.getItem("sreevel-channel") ?? "");
    } catch {}
  }, []);

  function chooseChannel(id: string) {
    setChannelId(id);
    try { localStorage.setItem("sreevel-channel", id); } catch {}
    awbRef.current?.focus();
  }

  const list = products.data?.products ?? [];
  const withLine = (current: Line[], productId: number) =>
    current.some((l) => l.productId === productId)
      ? current.map((l) => (l.productId === productId ? { ...l, quantity: l.quantity + 1 } : l))
      : [...current, { productId, quantity: 1 }];

  // Adding the same product again increases its quantity.
  function addLine(productId: number) {
    setLines((current) => withLine(current, productId));
    setPick("");
    setSku("");
    setError("");
    saveRef.current?.focus();
  }

  async function save() {
    if (busy) return;
    const items = pick ? withLine(lines, Number(pick)) : lines;
    setMessage("");
    if (!channelId) return setError("Choose the channel at the top first.");
    if (!orderId.trim()) { setError("Scan the order ID."); return orderRef.current?.focus(); }
    if (!items.length) { setError("Add at least one product."); return pickRef.current?.focus(); }
    setBusy(true);
    setError("");
    const result = await call("POST", "/api/sales", { awb, orderId, channelId, items });
    setBusy(false);
    if (result.error) return setError(result.error);
    setMessage(`Order ${orderId} saved: ${items.reduce((sum, l) => sum + l.quantity, 0)} unit(s).`);
    setAwb("");
    setOrderId("");
    setPick("");
    setSku("");
    setLines([]);
    void products.reload();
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
    <>
      <Panel title="1. Channel" note="Pick once. It stays for every order until you change it.">
        <div className="toolbar">
          {channels.data?.channels.map((c) => (
            <button key={c.id} type="button" aria-pressed={channelId === String(c.id)} className={`chip ${channelId === String(c.id) ? "chip-active" : ""}`} onClick={() => chooseChannel(String(c.id))}><ChannelLogo channel={c} /> {c.name}</button>
          ))}
        </div>
      </Panel>

      <Panel title="2. Record order" note="Scan AWB, scan order ID, pick the product (or press Enter and scan the SKU), then Enter to save. Press + for another product.">
        <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="returns-form">
            <label className="fld"><span>AWB number</span><input ref={awbRef} autoFocus maxLength={80} value={awb} onChange={(e) => setAwb(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); orderRef.current?.focus(); } }} /></label>
            <label className="fld"><span>Order ID</span><input ref={orderRef} maxLength={80} value={orderId} onChange={(e) => setOrderId(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pickRef.current?.focus(); } }} /></label>
            <label className="fld"><span>Product (Enter to skip)</span>
              <SearchSelect ref={pickRef} value={pick} onChange={(e) => setPick(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (pick) addLine(Number(pick));
                  else skuRef.current?.focus();
                }}>
                <option value="">Choose product…</option>
                {list.map((p) => <option key={p.id} value={p.id}>{label(p)} ({p.onHand} left)</option>)}
              </SearchSelect>
            </label>
            <label className="fld"><span>or SKU ID</span>
              <input ref={skuRef} maxLength={80} placeholder="Scan SKU" value={sku} onChange={(e) => setSku(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (!sku.trim()) return void save();
                  const found = pickBySku(list, sku);
                  if (found) addLine(found.id);
                  else { setError(`No product with SKU ${sku}.`); setSku(""); }
                }} />
            </label>
          </div>

          {lines.length > 0 && (
            <div className="table-scroll">
              <table className="listing-table">
                <thead><tr><th>Product in this order</th><th>Qty</th><th /></tr></thead>
                <tbody>
                  {lines.map((line) => {
                    const p = list.find((item) => item.id === line.productId);
                    return (
                      <tr key={line.productId}>
                        <td><strong>{p ? label(p) : line.productId}</strong></td>
                        <td><input aria-label="Quantity" type="number" min="1" value={line.quantity} onChange={(e) => setLines(lines.map((l) => (l.productId === line.productId ? { ...l, quantity: Number(e.target.value) } : l)))} /></td>
                        <td className="row-actions"><button type="button" className="button button-secondary" onClick={() => setLines(lines.filter((l) => l.productId !== line.productId))}>Remove</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="toolbar">
            <button ref={saveRef} className="button button-primary" disabled={busy}
              onKeyDown={(e) => {
                // "+" adds another product. Scanning a SKU here also works.
                if (e.key.length !== 1 || e.key === " " || e.ctrlKey || e.metaKey || e.altKey) return;
                e.preventDefault();
                if (e.key === "+") pickRef.current?.focus();
                else { setSku(e.key); skuRef.current?.focus(); }
              }}>Save order (Enter)</button>
            <button type="button" className="button button-secondary" onClick={() => (pick ? addLine(Number(pick)) : pickRef.current?.focus())}>+ Add product</button>
          </div>
        </form>
        <Error text={error || products.error || channels.error || sales.error} />
        {message && <div className="notice notice-ok">{message}</div>}
      </Panel>

      <Panel title="Recent orders" note="Undo puts the stock back.">
        <div className="table-scroll">
          <table className="listing-table">
            <thead><tr><th>Order ID</th><th>AWB</th><th>Product</th><th>Channel</th><th>Qty</th><th>Time</th><th /></tr></thead>
            <tbody>
              {sales.data?.sales.map((row) => (
                <tr key={row.id}>
                  <td>{row.orderId}</td><td>{row.awb || "–"}</td><td>{full(row.product, row.variant)}</td><td>{tag(row.channel)}</td><td>{row.quantity}</td><td>{when(row.createdAt)}</td>
                  <td><button className="button button-secondary" type="button" onClick={() => void undo(row)}>Undo</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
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
            <label className="fld"><span>Product</span><SearchSelect ref={selectRef} required aria-label="Product" value={add.productId} onChange={(e) => setAdd({ ...add, productId: e.target.value })}>
              <option value="">Choose product…</option>
              {list.map((p) => <option key={p.id} value={p.id}>{label(p)} ({p.onHand} now)</option>)}
            </SearchSelect></label>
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

type Item = { productId: number; channelId: number; name: string; channel: string; sold: number; quantity: number; on: boolean };

export function ReturnsPage() {
  const tag = useChannelTag();
  const returns = useLoad<{ returns: Return[] }>("/api/returns");
  const products = useLoad<{ products: Product[] }>("/api/products");
  const channels = useLoad<{ channels: Channel[] }>("/api/channels");
  const [code, setCode] = useState("");
  const [order, setOrder] = useState<{ orderId: string; awb: string; found: boolean } | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [manual, setManual] = useState({ productId: "", channelId: "", quantity: "1" });
  const [returnAwb, setReturnAwb] = useState("");
  const [kind, setKind] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);
  const kindRef = useRef<HTMLSelectElement>(null);

  function reset() {
    setCode("");
    setOrder(null);
    setItems([]);
    setReturnAwb("");
    setKind("");
    setManual({ productId: "", channelId: "", quantity: "1" });
    codeRef.current?.focus();
  }

  // Scanning the AWB or the order ID loads the sale.
  async function load() {
    const value = code.trim();
    if (!value) return;
    setError("");
    setMessage("");
    const result = await call("GET", `/api/sales?code=${encodeURIComponent(value)}`);
    if (result.error) return setError(result.error);
    const found: Sale[] = result.data.sales;
    setOrder({ orderId: found[0]?.orderId ?? value, awb: found[0]?.awb ?? "", found: found.length > 0 });
    setItems(found.map((row) => ({ productId: row.productId, channelId: row.channelId, name: full(row.product, row.variant), channel: row.channel, sold: row.quantity, quantity: row.quantity, on: true })));
    setKind("");
    // Wait for the type list to appear before moving the cursor to it.
    setTimeout(() => kindRef.current?.focus(), 0);
  }

  async function save() {
    if (busy || !order) return;
    const chosen = order.found
      ? items.filter((item) => item.on)
      : manual.productId && manual.channelId ? [manual] : [];
    if (!chosen.length) return setError("Choose the returned product.");
    if (!kind) { setError("Choose the return type."); return kindRef.current?.focus(); }
    setBusy(true);
    setError("");
    const result = await call("POST", "/api/returns", {
      orderId: order.orderId,
      awb: returnAwb.trim() || order.awb,
      kind,
      items: chosen.map(({ productId, channelId, quantity }) => ({ productId, channelId, quantity })),
    });
    setBusy(false);
    if (result.error) return setError(result.error);
    setMessage(`${KIND[kind]} saved for order ${order.orderId}.`);
    reset();
    void returns.reload();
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
  const update = (id: number, change: Partial<Item>) => setItems(items.map((item) => (item.productId === id ? { ...item, ...change } : item)));

  return (
    <>
      <Panel title="Record a return" note="Scan the AWB or order ID. Choose the type, then press Enter. Stock is not changed.">
        <div className="returns-form">
          <label className="fld"><span>AWB or order ID</span>
            <input ref={codeRef} autoFocus maxLength={80} value={code} onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void load(); } }} />
          </label>
        </div>
        {order && (
          <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div className="returns-total">
              {order.found ? <>Order <b>{order.orderId}</b> · AWB {order.awb || "–"} · {items[0] && tag(items[0].channel)}</> : <>No sale found for <b>{order.orderId}</b>. It is taken as the order ID; choose the product and channel.</>}
            </div>
            {order.found ? (
              <div className="table-scroll">
                <table className="listing-table">
                  <thead><tr><th>Returned?</th><th>Product</th><th>Sold</th><th>Return qty</th></tr></thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.productId}>
                        <td><input type="checkbox" aria-label={`Return ${item.name}`} checked={item.on} onChange={(e) => update(item.productId, { on: e.target.checked })} /></td>
                        <td>{item.name}</td><td>{item.sold}</td>
                        <td><input type="number" min="1" max={item.sold} aria-label="Return quantity" value={item.quantity} onChange={(e) => update(item.productId, { quantity: Number(e.target.value) })} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="returns-form">
                <label className="fld"><span>Product</span>
                  <SearchSelect value={manual.productId} onChange={(e) => setManual({ ...manual, productId: e.target.value })}>
                    <option value="">Choose…</option>
                    {products.data?.products.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
                  </SearchSelect>
                </label>
                <label className="fld"><span>Channel</span>
                  <SearchSelect value={manual.channelId} onChange={(e) => setManual({ ...manual, channelId: e.target.value })}>
                    <option value="">Choose…</option>
                    {channels.data?.channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </SearchSelect>
                </label>
                <label className="fld"><span>Quantity</span><input type="number" min="1" value={manual.quantity} onChange={(e) => setManual({ ...manual, quantity: e.target.value })} /></label>
              </div>
            )}
            <div className="returns-form">
              <label className="fld"><span>Return type (press 1 to 4)</span>
                <SearchSelect ref={kindRef} value={kind} onChange={(e) => setKind(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }}>
                  <option value="">Choose type…</option>
                  <option value="rto">1. RTO</option>
                  <option value="refund">2. Refund</option>
                  <option value="exchange">3. Exchange</option>
                  <option value="cancelled">4. Cancel</option>
                </SearchSelect>
              </label>
              <label className="fld"><span>Return AWB, if different</span><input maxLength={80} value={returnAwb} onChange={(e) => setReturnAwb(e.target.value)} /></label>
              <button className="button button-primary" disabled={busy}>Save return (Enter)</button>
              <button type="button" className="button button-secondary" onClick={reset}>Clear</button>
            </div>
          </form>
        )}
        <Error text={error || returns.error || products.error || channels.error} />
        {message && <div className="notice notice-ok">{message}</div>}
      </Panel>

      <Panel title="Returns report" note="Which channels and products return most.">
        <div className="returns-total"><strong>{rows.reduce((sum, r) => sum + r.quantity, 0)}</strong>units returned or cancelled</div>
        <div className="returns-summary">
          <Ranking title="By type" rows={group((r) => KIND[r.kind] ?? r.kind)} />
          <Ranking title="By channel" rows={group((r) => r.channel)} render={tag} />
          <Ranking title="By product" rows={group((r) => full(r.product, r.variant))} />
        </div>
        <div className="table-scroll">
          <table className="listing-table">
            <thead><tr><th>AWB</th><th>Order ID</th><th>Product</th><th>Channel</th><th>Qty</th><th>Type</th><th>Time</th><th /></tr></thead>
            <tbody>
              {rows.slice(0, 100).map((r) => (
                <tr key={r.id}>
                  <td>{r.rmpNumber || "–"}</td><td>{r.orderId}</td><td>{full(r.product, r.variant)}</td><td>{tag(r.channel)}</td><td>{r.quantity}</td>
                  <td>{KIND[r.kind] ?? r.kind}</td><td>{when(r.createdAt)}</td>
                  <td><button className="button button-secondary" type="button" onClick={() => void remove(r)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

function ChannelLogo({ channel }: { channel: { name: string; logo: string } }) {
  return channel.logo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="channel-logo" src={channel.logo} alt="" />
    : <span className="channel-logo">{channel.name.slice(0, 1).toUpperCase()}</span>;
}

// Shrinks any picture to at most 96 px so it is small enough to store.
async function shrink(file: File) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 96 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

const NEW_CHANNEL = { id: 0, name: "", logo: "" };

export function ChannelsPage() {
  const channels = useLoad<{ channels: Channel[] }>("/api/channels");
  const [form, setForm] = useState(NEW_CHANNEL);
  const [error, setError] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    try {
      const logo = await shrink(file);
      setForm((f) => ({ ...f, logo }));
      setError("");
    } catch {
      setError("That file is not an image.");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call(form.id ? "PATCH" : "POST", "/api/channels", form);
    setError(result.error);
    if (!result.error) { setForm(NEW_CHANNEL); void channels.reload(); }
  }

  return (
    <Panel title="Channels" note="Where you sell. Add a logo, or edit a channel.">
      <form className="returns-form" onSubmit={(e) => void save(e)}>
        <label className="fld"><span>{form.id ? "Edit channel name" : "New channel name"}</span><input ref={nameRef} required minLength={2} maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="fld"><span>Logo (optional)</span><input type="file" accept="image/*" onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {form.logo && <div><ChannelLogo channel={form} /> <button type="button" className="button button-secondary" onClick={() => setForm({ ...form, logo: "" })}>Remove logo</button></div>}
        <button className="button button-primary">{form.id ? "Save changes" : "Create channel"}</button>
        {form.id > 0 && <button type="button" className="button button-secondary" onClick={() => setForm(NEW_CHANNEL)}>Cancel</button>}
      </form>
      <Error text={error || channels.error} />
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>Channel</th><th>Units sold</th><th>Units returned</th><th>Return rate</th><th /></tr></thead>
          <tbody>
            {channels.data?.channels.map((c) => (
              <tr key={c.id}>
                <td><ChannelLogo channel={c} /> <strong>{c.name}</strong></td><td>{c.sold}</td><td>{c.returned}</td><td>{c.sold ? `${Math.round((c.returned / c.sold) * 100)}%` : "–"}</td>
                <td className="row-actions"><button type="button" className="button button-secondary" onClick={() => { setForm({ id: c.id, name: c.name, logo: c.logo }); nameRef.current?.focus(); }}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export type Profile = { name: string; storeName: string; phone: string };

export function ProfilePage({ profile, onSaved }: { profile: Profile; onSaved: (value: Profile) => void }) {
  const [form, setForm] = useState(profile);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const current = useLoad<{ logo: string }>("/api/logo");
  const [logoMessage, setLogoMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await call("PUT", "/api/me", form);
    setError(result.error);
    setSaved(!result.error);
    if (!result.error) onSaved(form);
  }

  async function addLogo(file: File | undefined) {
    if (!file) return;
    setLogoMessage("Uploading…");
    try {
      const logo = await shrink(file);
      const result = await call("PUT", "/api/logo", { logo });
      if (result.error) return setLogoMessage(result.error);
      await current.reload();
      // Tells the top-left logo to update.
      window.dispatchEvent(new CustomEvent("logo-changed", { detail: logo }));
      setLogoMessage("Logo saved.");
    } catch {
      setLogoMessage("That file is not an image.");
    }
  }

  async function logout() {
    await call("DELETE", "/api/auth");
    window.location.assign("/login");
  }

  return (
    <Panel title="Profile" note="Your basic details.">
      <div className="toolbar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="brand-logo" style={{ width: 64, height: 64 }} src={current.data?.logo || "/logo.png"} alt="Store logo" />
        <label className="button button-secondary">
          Add logo
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { void addLogo(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <span>{logoMessage || current.error}</span>
      </div>
      <form className="returns-form" onSubmit={(e) => void save(e)}>
        <label className="fld"><span>Your name</span><input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="fld"><span>Store name</span><input maxLength={120} value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} /></label>
        <label className="fld"><span>Phone</span><input type="tel" maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
        <button className="button button-primary">Save</button>
      </form>
      <Error text={error} />
      {saved && <div className="notice notice-ok">Profile saved.</div>}
      <div className="toolbar"><button type="button" className="button button-secondary" onClick={() => void logout()}>Log out</button></div>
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
  e.type === "stock" ? (e.quantity > 0 ? "Stock added" : "Stock corrected") : e.type === "sale" ? "Sold" : `Returned (${KIND[e.kind] ?? e.kind})`;

export function HistoryPage() {
  const tag = useChannelTag();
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
                    {history.channels.length ? history.channels.map((c) => <tr key={c.name}><td>{tag(c.name)}</td><td>{c.sold}</td><td>{c.returned}</td></tr>) : <tr><td colSpan={3}>No sales yet.</td></tr>}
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
                      <td>{e.orderId || "–"}</td><td>{e.awb || "–"}</td><td>{e.channel ? tag(e.channel) : "–"}</td>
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

type User = { userId: string; email: string; name: string; storeName: string; phone: string; status: string };

export function UsersPage({ myId }: { myId: string }) {
  const users = useLoad<{ users: User[] }>("/api/admin/users");
  const [error, setError] = useState("");

  async function set(userId: string, status: string) {
    setError((await call("PATCH", "/api/admin/users", { userId, status })).error);
    void users.reload();
  }

  return (
    <Panel title="Users" note="Check who signed up, then approve or reject.">
      <Error text={error || users.error} />
      <div className="table-scroll">
        <table className="listing-table">
          <thead><tr><th>Name</th><th>Store</th><th>Email</th><th>Phone</th><th>Status</th><th /></tr></thead>
          <tbody>
            {users.data?.users.map((u) => (
              <tr key={u.userId}>
                <td>{u.name || "–"}</td><td>{u.storeName || "–"}</td><td>{u.email}</td><td>{u.phone || "–"}</td>
                <td><span className={`stock-flag ${u.status === "approved" ? "stock-flag-ok" : u.status === "pending" ? "stock-flag-warn" : "stock-flag-bad"}`}>{u.status}</span></td>
                <td className="row-actions">
                  {u.userId !== myId && u.status !== "approved" && <button type="button" className="button button-primary" onClick={() => void set(u.userId, "approved")}>Approve</button>}
                  {u.userId !== myId && u.status !== "rejected" && <button type="button" className="button button-secondary" onClick={() => void set(u.userId, "rejected")}>{u.status === "approved" ? "Block" : "Reject"}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}