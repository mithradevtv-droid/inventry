"use client";

import StoreSwitcher from "./store-switcher";
import { useEffect, useState, type ReactNode } from "react";
import { ChannelsPage, HistoryPage, Overview, ProductsPage, ProfilePage, type Profile, ReturnsPage, SalesPage, StockPage, UsersPage } from "./views";

type View = "users" | "profile" | "overview" | "history" | "sales" | "products" | "stock" | "returns" | "channels";

type IconName =
  | "grid"
  | "rows"
  | "box"
  | "store"
  | "chart"
  | "plus"
  | "arrowUpRight"
  | "search"
  | "download"
  | "bell"
  | "chevronDown"
  | "edit"
  | "trash"
  | "x"
  | "filter"
  | "check"
  | "sparkles"
  | "arrowRight"
  | "package"
  | "clock"
  | "layers"
  | "tag"
  | "refresh"
  | "external"
  | "circleCheck"
  | "alert"
  | "more";

function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    rows: <><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M8 4v16M3.5 9h17M3.5 14h17" /></>,
    box: <><path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9L12 3Z" /><path d="m3.8 7.6 8.2 4.3 8.2-4.3M12 12v9M8 5.2l8.4 4.4" /></>,
    store: <><path d="M4 10v10h16V10M3 10l1.8-6h14.4L21 10" /><path d="M3 10a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M9 20v-5h6v5" /></>,
    chart: <><path d="M4 19.5V12M10 19.5V5M16 19.5v-9M22 19.5v-13" /><path d="M2.5 20.5h20" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrowUpRight: <><path d="M7 17 17 7M7 7h10v10" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    download: <><path d="M12 3v12M7.5 10.5 12 15l4.5-4.5M4 20h16" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    chevronDown: <path d="m6 9 6 6 6-6" />,
    edit: <><path d="m15 5 4 4M4 20l4.2-.8L20 7.5 16.5 4 4.8 15.7 4 20Z" /><path d="M13.5 6.5 17.5 10.5" /></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3" /></>,
    x: <><path d="m6 6 12 12M18 6 6 18" /></>,
    filter: <><path d="M4 6h16M7 12h10M10 18h4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    sparkles: <><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3ZM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /><path d="m5 16 .7 1.8L7.5 18l-1.8.7L5 20.5l-.7-1.8-1.8-.7 1.8-.2L5 16Z" /></>,
    arrowRight: <><path d="M4 12h16M13 5l7 7-7 7" /></>,
    package: <><path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" /><path d="m4.2 7.6 7.8 4.5 7.8-4.5M12 12v9M8 5.2l8 4.5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></>,
    tag: <><path d="M20 13 13 20 3.5 10.5v-7h7L20 13Z" /><circle cx="8" cy="8" r="1" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.7 9a7 7 0 0 1 11.9-2L20 12M4 12l2.4 5a7 7 0 0 0 11.9-2" /></>,
    external: <><path d="M13 5h6v6M19 5l-9 9" /><path d="M18 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
    circleCheck: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    alert: <><path d="M12 3.5 22 20H2L12 3.5Z" /><path d="M12 9v5M12 17.3v.2" /></>,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}


function Brand({ name }: { name: string }) {
  const [logo, setLogo] = useState("");

  useEffect(() => {
    fetch("/api/logo", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => data && setLogo(data.logo))
      .catch(() => {});
    const update = (event: Event) => setLogo((event as CustomEvent<string>).detail);
    window.addEventListener("logo-changed", update);
    return () => window.removeEventListener("logo-changed", update);
  }, []);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo" src={logo || "/logo.png"} alt="Store logo" />
      <span className="brand-wordmark">{name}</span>
    </>
  );
}


function ThemeSelect() {
  const [theme, setTheme] = useState("system");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setTheme(localStorage.getItem("sreevel-theme") || "system"); } catch {}
  }, []);
  function change(value: string) {
    setTheme(value);
    try { localStorage.setItem("sreevel-theme", value); } catch {}
    const dark = value === "dark" || (value === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }
  return (
    <label className="theme-select">
      <span>Theme</span>
      <select value={theme} onChange={(event) => change(event.target.value)}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}


const NAV: { view: View; label: string; icon: IconName }[] = [
  { view: "overview", label: "Overview", icon: "grid" },
  { view: "history", label: "Search", icon: "search" },
  { view: "sales", label: "Sales", icon: "tag" },
  { view: "products", label: "Products", icon: "box" },
  { view: "stock", label: "Stock", icon: "layers" },
  { view: "returns", label: "Returns", icon: "refresh" },
  { view: "channels", label: "Channels", icon: "store" },
];

const META: Record<View, { title: string; description: string }> = {
  users: { title: "Users", description: "Approve new accounts." },
  profile: { title: "Profile", description: "Your basic details and log out." },
  overview: { title: "Welcome back, Sreevel", description: "The last 30 days at a glance." },
  history: { title: "Product history", description: "Search a SKU or name to see its full history." },
  sales: { title: "Sales", description: "Scan an order and the stock drops." },
  products: { title: "Products", description: "Add the products you sell." },
  stock: { title: "Stock", description: "Update stock as new stock arrives." },
  returns: { title: "Returns", description: "Which products and channels return most." },
  channels: { title: "Channels", description: "Where your products sell." },
};

export default function Dashboard() {
  const [view, setView] = useState<View>("overview");
  const [menu, setMenu] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [account, setAccount] = useState<{ userId: string; status: string; admin: boolean } | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    fetch("/api/me", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) return window.location.assign("/login");
        const data = await response.json();
        if (!response.ok) return setLoadError(data.error);
        setProfile(data.account);
        setAccount({ userId: data.account.userId, status: data.account.status, admin: data.admin });
      })
      .catch(() => setLoadError("Network problem. Reload the page."));
  }, []);
  const name = profile?.name || "there";
  const meta = view === "overview" ? { ...META.overview, title: `Welcome back, ${name}` } : META[view];
  // On phones the menu closes after choosing a page.
  function go(next: View) {
    setView(next);
    if (window.innerWidth <= 720) setMenu(false);
  }
  async function logout() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.assign("/login");
  }
  if (!account || account.status !== "approved") {
    return (
      <main className="login-screen">
        <div className="login-card">
          <h1>{!account ? (loadError ? "Problem" : "Loading…") : account.status === "pending" ? "Waiting for approval" : "Access not allowed"}</h1>
          {(loadError || account) && <p>{loadError || (account?.status === "pending" ? "The admin will check your account. Reload after approval." : "Contact the admin.")}</p>}
          <button type="button" className="button button-secondary" onClick={() => void logout()}>Log out</button>
        </div>
      </main>
    );
  }

  return (
    <div className={`app-shell ${menu ? "menu-toggled" : ""}`}>
      <button type="button" className="menu-scrim" aria-label="Close menu" onClick={() => setMenu(false)} />
      <aside className="sidebar">
        <div className="sidebar-brand"><Brand name={profile?.storeName || "Inventory"} /></div>
        <StoreSwitcher />
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <p className="nav-section-label">WORKSPACE</p>
          {[...NAV, ...(account?.admin ? [{ view: "users" as View, label: "Users", icon: "store" as IconName }] : [])].map((item) => (
            <button key={item.view} type="button" className={`nav-item ${view === item.view ? "nav-item-active" : ""}`} aria-current={view === item.view ? "page" : undefined} onClick={() => go(item.view)}>
              <Icon name={item.icon} size={18} /><span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <ThemeSelect />
        <button type="button" className="profile-card profile-button" onClick={() => go("profile")}>
          <span className="profile-avatar">{name.slice(0, 1).toUpperCase()}</span>
          <span className="profile-copy"><strong>{name}</strong><span>Edit profile</span></span>
        </button>
      </aside>
      <main className="dashboard-main">
        <header className="page-header">
          <button type="button" className="menu-button" aria-label="Show or hide menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰</button>
          <div className="page-heading">
            <div className="breadcrumb"><span>YOUR WORKSPACE</span><span className="breadcrumb-divider">/</span><strong>{view.toUpperCase()}</strong></div>
            <h1>{meta.title}</h1>
            <p>{meta.description}</p>
          </div>
        </header>
        {view === "profile" && (profile ? <ProfilePage profile={profile} onSaved={setProfile} /> : null)}
        {view === "users" && account.admin && <UsersPage myId={account.userId} />}
        {view === "overview" && <Overview />}
        {view === "history" && <HistoryPage />}
        {view === "sales" && <SalesPage />}
        {view === "products" && <ProductsPage onGoStock={() => setView("stock")} />}
        {view === "stock" && <StockPage onGoProducts={() => setView("products")} />}
        {view === "returns" && <ReturnsPage />}
        {view === "channels" && <ChannelsPage />}
      </main>
    </div>
  );
}