"use client";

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
