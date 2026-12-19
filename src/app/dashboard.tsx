"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  createContext,
  useContext,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import ReturnsPage, { type ReturnRow } from "./returns-page";

type View = "overview" | "listings" | "products" | "channels" | "returns";
type Platform = string;
type ListingStatus = "live" | "draft" | "review" | "paused";
type StatusFilter = ListingStatus | "all" | "attention";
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

type Listing = {
  id: number;
  productId: number;
  sku: string;
  productName: string;
  category: string;
  unitCost: number;
  platform: Platform;
  title: string;
  price: number;
  stock: number;
  status: ListingStatus;
  updatedAt: string;
};

type Product = {
  id: number;
  sku: string;
  name: string;
  category: string;
  unitCost: number;
};

type ListingForm = {
  productId: string;
  sku: string;
  productName: string;
  category: string;
  unitCost: string;
  platform: Platform;
  title: string;
  price: string;
  stock: string;
  status: ListingStatus;
};

type ProductForm = {
  sku: string;
  name: string;
  category: string;
  unitCost: string;
};

type Toast = { message: string; kind: "success" | "error" };

const BUILT_IN_PLATFORMS: Platform[] = ["Amazon", "Flipkart", "Meesho", "Myntra", "JioMart"];
const ChannelsContext = createContext<Platform[]>(BUILT_IN_PLATFORMS);
const STATUSES: ListingStatus[] = ["live", "draft", "review", "paused"];
const EMPTY_LISTING_FORM: ListingForm = {
  productId: "",
  sku: "",
  productName: "",
  category: "Home & Living",
  unitCost: "0.00",
  platform: "Amazon",
  title: "",
  price: "",
  stock: "0",
  status: "live",
};
const EMPTY_PRODUCT_FORM: ProductForm = {
  sku: "",
  name: "",
  category: "Home & Living",
  unitCost: "0.00",
};
const STATUS_LABELS: Record<ListingStatus, string> = {
  live: "Live",
  draft: "Draft",
  review: "In review",
  paused: "Paused",
};
const PLATFORM_STYLE: Record<string, string> = {
  Amazon: "amazon",
  Flipkart: "flipkart",
  Meesho: "meesho",
  Myntra: "myntra",
  JioMart: "jiomart",
};
const PLATFORM_MARK: Record<string, string> = {
  Amazon: "a",
  Flipkart: "F",
  Meesho: "m",
  Myntra: "M",
  JioMart: "J",
};
const PRODUCT_ART = ["#e9efdf", "#f5e7db", "#e5eaf4", "#f2e7ed", "#e4eeee", "#f2edda"];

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

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function relativeDate(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (!Number.isFinite(minutes) || minutes < 2) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`;
  return new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric" }).format(new Date(value));
}

function artColor(sku: string) {
  const seed = sku.split("").reduce((total, character) => total + character.charCodeAt(0), 0);
  return PRODUCT_ART[seed % PRODUCT_ART.length];
}

function PlatformBadge({ platform }: { platform: Platform }) {
  return (
    <span className="platform-badge">
      <span className={`platform-mark ${(PLATFORM_STYLE[platform] ?? "custom")}`}>{(PLATFORM_MARK[platform] ?? platform.slice(0, 1).toUpperCase())}</span>
      <span>{platform}</span>
    </span>
  );
}

function ProductArtwork({ sku, category }: { sku: string; category: string }) {
  const isKitchen = /kitchen|home|candle/i.test(category);
  return (
    <span className="product-art" style={{ backgroundColor: artColor(sku) }} aria-hidden="true">
      <span className="art-halo" />
      <Icon name={isKitchen ? "sparkles" : "package"} size={18} />
    </span>
  );
}

function StatusBadge({ status }: { status: ListingStatus }) {
  return (
    <span className={`status-badge status-${status}`}>
      <span className="status-dot" />
      {STATUS_LABELS[status]}
    </span>
  );
}

function ProductCell({ listing }: { listing: Listing }) {
  return (
    <div className="product-cell">
      <ProductArtwork sku={listing.sku} category={listing.category} />
      <span className="product-cell-copy">
        <span className="product-cell-name">{listing.productName}</span>
        <span className="product-cell-meta">{listing.sku}<span className="meta-separator">·</span>{listing.category}</span>
      </span>
    </div>
  );
}

function ListingTable({
  listings,
  onEdit,
  onDelete,
  emptyTitle = "No listings here yet",
  emptyCopy = "Add a listing to start organizing your marketplace catalog.",
}: {
  listings: Listing[];
  onEdit: (listing: Listing) => void;
  onDelete: (listing: Listing) => void;
  emptyTitle?: string;
  emptyCopy?: string;
}) {
  if (!listings.length) {
    return (
      <div className="empty-state">
        <span className="empty-state-icon"><Icon name="rows" size={21} /></span>
        <strong>{emptyTitle}</strong>
        <p>{emptyCopy}</p>
      </div>
    );
  }

  return (
    <div className="table-scroll">
      <table className="listing-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Marketplace</th>
            <th>Status</th>
            <th className="numeric-cell">Price</th>
            <th>Inventory</th>
            <th>Last updated</th>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {listings.map((listing) => (
            <tr key={listing.id}>
              <td><ProductCell listing={listing} /></td>
              <td><PlatformBadge platform={listing.platform} /></td>
              <td><StatusBadge status={listing.status} /></td>
              <td className="numeric-cell price-cell">{money(listing.price)}</td>
              <td>
                <span className={listing.stock > 0 && listing.stock < 5 ? "stock-low" : "stock-value"}>
                  {listing.stock === 0 ? "Out of stock" : `${listing.stock} units`}
                </span>
                {listing.stock > 0 && listing.stock < 5 && <span className="stock-warning">Low</span>}
              </td>
              <td className="updated-cell">{relativeDate(listing.updatedAt)}</td>
              <td>
                <div className="row-actions">
                  <button type="button" className="row-action" aria-label={`Edit ${listing.productName} on ${listing.platform}`} title="Edit listing" onClick={() => onEdit(listing)}>
                    <Icon name="edit" size={16} />
                  </button>
                  <button type="button" className="row-action row-action-delete" aria-label={`Remove ${listing.productName} from ${listing.platform}`} title="Remove listing" onClick={() => onDelete(listing)}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: IconName;
  tone: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-card-top">
        <span className="metric-label">{label}</span>
        <span className={`metric-icon metric-icon-${tone}`}><Icon name={icon} size={17} /></span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
    </article>
  );
}

function MetricsGrid({ listings }: { listings: Listing[] }) {
  const liveCount = listings.filter((listing) => listing.status === "live").length;
  const totalUnits = listings.reduce((total, listing) => total + listing.stock, 0);
  const listedValue = listings.reduce((total, listing) => total + listing.stock * listing.price, 0);
  const activePlatforms = new Set(listings.map((listing) => listing.platform)).size;
  const attentionCount = listings.filter((listing) =>
    listing.status === "review" || listing.status === "draft" || (listing.status === "live" && listing.stock < 5),
  ).length;
  const attentionText = attentionCount === 1 ? "1 item to check" : `${attentionCount} items to check`;

  return (
    <div className="metrics-grid">
      <MetricCard label="Live listings" value={liveCount.toLocaleString()} detail={`Published across ${activePlatforms} channel${activePlatforms === 1 ? "" : "s"}`} icon="circleCheck" tone="green" />
      <MetricCard label="Units across channels" value={totalUnits.toLocaleString()} detail="Manually tracked inventory" icon="box" tone="blue" />
      <MetricCard label="Stock at list price" value={money(listedValue)} detail="Current units × listing price" icon="chart" tone="amber" />
      <MetricCard label="Needs attention" value={attentionCount.toLocaleString()} detail={attentionText} icon="alert" tone="rose" />
    </div>
  );
}

function ListingHealth({ listings }: { listings: Listing[] }) {
  const statuses: ListingStatus[] = ["live", "review", "draft", "paused"];
  const total = Math.max(listings.length, 1);
  return (
    <section className="panel health-panel">
      <div className="panel-heading">
        <div><h2>Listing health</h2><p>A quick look at your catalog</p></div>
        <span className="soft-icon"><Icon name="chart" size={17} /></span>
      </div>
      <div className="health-total"><strong>{listings.length}</strong><span>total listings</span></div>
      <div className="health-bar" aria-label="Listing status breakdown">
        {statuses.map((status) => {
          const count = listings.filter((listing) => listing.status === status).length;
          return count > 0 ? <span key={status} className={`health-segment health-${status}`} style={{ width: `${(count / total) * 100}%` }} /> : null;
        })}
      </div>
      <div className="health-legend">
        {statuses.map((status) => {
          const count = listings.filter((listing) => listing.status === status).length;
          return (
            <div className="health-legend-row" key={status}>
              <span className={`legend-dot health-${status}`} />
              <span>{STATUS_LABELS[status]}</span>
              <strong>{count}</strong>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ChannelSummary({ listings, onSelect }: { listings: Listing[]; onSelect: (platform: Platform) => void }) {
  const PLATFORMS = useContext(ChannelsContext);
  const channelCounts = PLATFORMS.map((platform) => ({
    platform,
    count: listings.filter((listing) => listing.platform === platform).length,
  })).filter((channel) => channel.count > 0);
  const maximum = Math.max(...channelCounts.map((channel) => channel.count), 1);

  return (
    <section className="panel channel-summary-panel">
      <div className="panel-heading">
        <div><h2>Channel mix</h2><p>Listings by marketplace</p></div>
        <span className="soft-icon"><Icon name="layers" size={17} /></span>
      </div>
      {channelCounts.length ? (
        <div className="channel-summary-list">
          {channelCounts.map(({ platform, count }) => (
            <button type="button" className="channel-summary-row" key={platform} onClick={() => onSelect(platform)}>
              <PlatformBadge platform={platform} />
              <span className="mini-bar"><span style={{ width: `${(count / maximum) * 100}%` }} /></span>
              <strong>{count}</strong>
              <Icon name="arrowRight" size={14} />
            </button>
          ))}
        </div>
      ) : (
        <div className="small-empty">Your channel mix will appear here.</div>
      )}
      <div className="manual-note"><span className="manual-note-dot" /> Manual workspace <span>No APIs connected</span></div>
    </section>
  );
}

function Brand() {
  const [logoOk, setLogoOk] = useState(true);
  return (
    <>
      {logoOk ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="brand-logo" src="/logo.png" alt="Sreevel logo" onError={() => setLogoOk(false)} />
      ) : (
        <span className="brand-mark"><span /><span /><span /><span /></span>
      )}
      <span className="brand-wordmark">sreevel<span>.</span></span>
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

function Sidebar({
  view,
  onChange,
  listingCount,
}: {
  view: View;
  onChange: (view: View) => void;
  listingCount: number;
}) {
  const items: { view: View; label: string; icon: IconName; count?: number }[] = [
    { view: "overview", label: "Overview", icon: "grid" },
    { view: "listings", label: "Listings", icon: "rows", count: listingCount },
    { view: "products", label: "Products", icon: "box" },
    { view: "channels", label: "Channels", icon: "store" },
    { view: "returns", label: "Returns", icon: "refresh" },
  ];
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <Brand />
      </div>
      <nav className="sidebar-nav" aria-label="Workspace navigation">
        <p className="nav-section-label">WORKSPACE</p>
        {items.map((item) => (
          <button
            key={item.view}
            type="button"
            className={`nav-item ${view === item.view ? "nav-item-active" : ""}`}
            aria-current={view === item.view ? "page" : undefined}
            onClick={() => onChange(item.view)}
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
            {item.count !== undefined && <span className="nav-count">{item.count}</span>}
          </button>
        ))}
      </nav>
      <div className="sidebar-spacer" />
      <div className="connection-card">
        <span className="connection-indicator" />
        <div><strong>Manual workspace</strong><span>Ready when you are</span></div>
        <Icon name="check" size={15} />
      </div>
      <ThemeSelect />
      <div className="profile-card">
        <span className="profile-avatar">S</span>
        <span className="profile-copy"><strong>Sreevel</strong><span>Store owner</span></span>
        <button className="profile-more" type="button" aria-label="Profile options" title="Profile options"><Icon name="more" size={18} /></button>
      </div>
    </aside>
  );
}

function AppHeader({
  view,
  onAddListing,
  onExport,
  onReview,
  reviewCount,
  exportDisabled,
}: {
  view: View;
  onAddListing: () => void;
  onExport: () => void;
  onReview: () => void;
  reviewCount: number;
  exportDisabled: boolean;
}) {
  const meta: Record<View, { crumb: string; title: string; description: string }> = {
    overview: { crumb: "OVERVIEW", title: "Welcome back, Sreevel", description: "Here’s what’s happening across your catalog." },
    listings: { crumb: "LISTINGS", title: "Listing manager", description: "Every product listing, organized in one place." },
    products: { crumb: "PRODUCTS", title: "Product catalog", description: "Your source of truth for products and costs." },
    channels: { crumb: "CHANNELS", title: "Sales channels", description: "A clear view of where your products are listed." },
    returns: { crumb: "RETURNS", title: "Returns", description: "Parcels coming back from marketplaces." },
  };
  const current = meta[view];
  return (
    <header className="page-header">
      <div className="page-heading">
        <div className="breadcrumb"><span>YOUR WORKSPACE</span><span className="breadcrumb-divider">/</span><strong>{current.crumb}</strong></div>
        <h1>{current.title}</h1>
        <p>{current.description}</p>
      </div>
      <div className="header-actions">
        <button className="icon-button notification-button" type="button" aria-label="Show listings awaiting review" title="Show listings awaiting review" onClick={onReview}>
          <Icon name="bell" size={18} />
          {reviewCount > 0 && <span className="notification-dot" />}
        </button>
        <span className="header-divider" />
        <button className="button button-secondary export-button" type="button" onClick={onExport} disabled={exportDisabled}>
          <Icon name="download" size={16} /><span>Export CSV</span>
        </button>
        <button className="button button-primary" type="button" onClick={onAddListing}>
          <Icon name="plus" size={17} /><span>Add listing</span>
        </button>
      </div>
    </header>
  );
}

function Overview({
  listings,
  onEdit,
  onDelete,
  onViewAll,
  onSelectChannel,
  noticeVisible,
  onDismissNotice,
}: {
  listings: Listing[];
  onEdit: (listing: Listing) => void;
  onDelete: (listing: Listing) => void;
  onViewAll: () => void;
  onSelectChannel: (platform: Platform) => void;
  noticeVisible: boolean;
  onDismissNotice: () => void;
}) {
  return (
    <>
      {noticeVisible && (
        <div className="sample-notice">
          <span className="sample-notice-icon"><Icon name="sparkles" size={17} /></span>
          <div><strong>Example catalog loaded</strong><span>Explore with sample listings, then edit or remove them to make this workspace yours.</span></div>
          <button type="button" className="notice-dismiss" aria-label="Dismiss example catalog note" onClick={onDismissNotice}><Icon name="x" size={16} /></button>
        </div>
      )}
      <MetricsGrid listings={listings} />
      <div className="overview-grid">
        <section className="panel recent-panel">
          <div className="panel-heading recent-heading">
            <div><h2>Recent listings</h2><p>Your latest updates across all channels</p></div>
            <button type="button" className="text-link" onClick={onViewAll}>View all <Icon name="arrowRight" size={15} /></button>
          </div>
          <ListingTable
            listings={listings.slice(0, 5)}
            onEdit={onEdit}
            onDelete={onDelete}
            emptyTitle="Your catalog is ready"
            emptyCopy="Add your first product listing to see it here."
          />
        </section>
        <div className="overview-side-column">
          <ChannelSummary listings={listings} onSelect={onSelectChannel} />
          <ListingHealth listings={listings} />
        </div>
      </div>
    </>
  );
}

function ListingsPage({
  listings,
  search,
  setSearch,
  platformFilter,
  setPlatformFilter,
  statusFilter,
  setStatusFilter,
  onEdit,
  onDelete,
}: {
  listings: Listing[];
  search: string;
  setSearch: (value: string) => void;
  platformFilter: Platform | "all";
  setPlatformFilter: (value: Platform | "all") => void;
  statusFilter: StatusFilter;
  setStatusFilter: (value: StatusFilter) => void;
  onEdit: (listing: Listing) => void;
  onDelete: (listing: Listing) => void;
}) {
  const PLATFORMS = useContext(ChannelsContext);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return listings.filter((listing) => {
      const matchesSearch = !query || [listing.productName, listing.sku, listing.title, listing.category, listing.platform].some((value) => value.toLowerCase().includes(query));
      const matchesPlatform = platformFilter === "all" || listing.platform === platformFilter;
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "attention"
          ? listing.status === "review" || listing.status === "draft" || (listing.status === "live" && listing.stock < 5)
          : listing.status === statusFilter);
      return matchesSearch && matchesPlatform && matchesStatus;
    });
  }, [listings, search, platformFilter, statusFilter]);

  const statusTabs: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "All listings", count: listings.length },
    { id: "live", label: "Live", count: listings.filter((item) => item.status === "live").length },
    { id: "attention", label: "Needs attention", count: listings.filter((item) => item.status === "review" || item.status === "draft" || (item.status === "live" && item.stock < 5)).length },
    { id: "paused", label: "Paused", count: listings.filter((item) => item.status === "paused").length },
  ];

  return (
    <section className="panel listing-manager-panel">
      <div className="panel-heading manager-heading">
        <div><h2>All listings</h2><p>Search and manage each marketplace entry.</p></div>
        <span className="result-count">{filtered.length} <span>{filtered.length === 1 ? "listing" : "listings"}</span></span>
      </div>
      <div className="listing-toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products, SKU, title..." aria-label="Search listings" />
          {search && <button type="button" className="clear-search" aria-label="Clear search" onClick={() => setSearch("")}><Icon name="x" size={14} /></button>}
        </label>
        <label className="select-field">
          <Icon name="filter" size={16} />
          <select aria-label="Filter by marketplace" value={platformFilter} onChange={(event) => setPlatformFilter(event.target.value as Platform | "all")}>
            <option value="all">All channels</option>
            {PLATFORMS.map((platform) => <option value={platform} key={platform}>{platform}</option>)}
          </select>
          <Icon name="chevronDown" size={14} />
        </label>
      </div>
      <div className="status-tabs" role="tablist" aria-label="Filter listings by status">
        {statusTabs.map((tab) => (
          <button type="button" role="tab" aria-selected={statusFilter === tab.id} className={`status-tab ${statusFilter === tab.id ? "status-tab-active" : ""}`} key={tab.id} onClick={() => setStatusFilter(tab.id)}>
            {tab.label}<span>{tab.count}</span>
          </button>
        ))}
      </div>
      <ListingTable listings={filtered} onEdit={onEdit} onDelete={onDelete} emptyTitle="No matching listings" emptyCopy="Try another search or clear your filters to see more listings." />
    </section>
  );
}

function ProductsPage({
  products,
  listings,
  search,
  setSearch,
  onAddProduct,
  onEditProduct,
  onAddListing,
}: {
  products: Product[];
  listings: Listing[];
  search: string;
  setSearch: (value: string) => void;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onAddListing: (product: Product) => void;
}) {
  const filteredProducts = products.filter((product) => [product.name, product.sku, product.category].some((value) => value.toLowerCase().includes(search.trim().toLowerCase())));
  return (
    <section className="panel products-panel">
      <div className="panel-heading products-heading">
        <div><h2>Product catalog</h2><p>Reusable product details shared across your listings.</p></div>
        <button type="button" className="button button-primary button-small" onClick={onAddProduct}><Icon name="plus" size={16} />Add product</button>
      </div>
      <div className="product-toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products or SKU..." aria-label="Search products" />
          {search && <button type="button" className="clear-search" aria-label="Clear search" onClick={() => setSearch("")}><Icon name="x" size={14} /></button>}
        </label>
        <span className="catalog-count"><Icon name="layers" size={15} />{products.length} products in catalog</span>
      </div>
      {filteredProducts.length ? (
        <div className="table-scroll">
          <table className="product-table">
            <thead><tr><th>Product</th><th>Category</th><th>Channels</th><th>Units listed</th><th>Unit cost</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {filteredProducts.map((product) => {
                const productListings = listings.filter((listing) => listing.productId === product.id);
                const channels = [...new Set(productListings.map((listing) => listing.platform))];
                const stock = productListings.reduce((sum, listing) => sum + listing.stock, 0);
                return (
                  <tr key={product.id}>
                    <td>
                      <div className="product-cell">
                        <ProductArtwork sku={product.sku} category={product.category} />
                        <span className="product-cell-copy"><span className="product-cell-name">{product.name}</span><span className="product-cell-meta">{product.sku}</span></span>
                      </div>
                    </td>
                    <td><span className="category-pill">{product.category}</span></td>
                    <td>{channels.length ? <div className="channel-stack">{channels.slice(0, 3).map((platform) => <span title={platform} className={`stack-mark ${(PLATFORM_STYLE[platform] ?? "custom")}`} key={platform}>{(PLATFORM_MARK[platform] ?? platform.slice(0, 1).toUpperCase())}</span>)}{channels.length > 3 && <span className="stack-more">+{channels.length - 3}</span>}</div> : <span className="muted-cell">Not listed</span>}</td>
                    <td><strong className="stock-value">{stock.toLocaleString()}</strong><span className="table-subtext">{productListings.length} listing{productListings.length === 1 ? "" : "s"}</span></td>
                    <td className="price-cell">{money(product.unitCost)}</td>
                    <td>
                      <div className="product-row-actions">
                        <button type="button" className="table-text-action" onClick={() => onAddListing(product)}><Icon name="plus" size={14} /> Add listing</button>
                        <button type="button" className="row-action" aria-label={`Edit ${product.name}`} title="Edit product" onClick={() => onEditProduct(product)}><Icon name="edit" size={16} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state"><span className="empty-state-icon"><Icon name="box" size={21} /></span><strong>{search ? "No products found" : "Your catalog is waiting"}</strong><p>{search ? "Try a different product name, category, or SKU." : "Add a product once, then list it on any marketplace."}</p></div>
      )}
    </section>
  );
}

function ChannelsPage({
  listings,
  returns,
  onSelect,
  onAddChannel,
}: {
  listings: Listing[];
  returns: ReturnRow[];
  onSelect: (platform: Platform) => void;
  onAddChannel: (name: string) => Promise<string>;
}) {
  const PLATFORMS = useContext(ChannelsContext);
  const [newChannel, setNewChannel] = useState("");
  const [channelError, setChannelError] = useState("");
  async function submitChannel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = await onAddChannel(newChannel);
    setChannelError(message);
    if (!message) setNewChannel("");
  }
  const total = Math.max(listings.length, 1);
  return (
    <div className="channels-page">
      <form className="channel-add" onSubmit={(event) => void submitChannel(event)}>
        <input aria-label="New channel name" placeholder="New channel name, e.g. Ajio" maxLength={32} value={newChannel} onChange={(event) => setNewChannel(event.target.value)} />
        <button className="button button-primary" type="submit"><Icon name="plus" size={16} /><span>Create channel</span></button>
      </form>
      {channelError && <div className="form-error" role="alert">{channelError}</div>}
      <div className="channel-overview-strip">
        <div className="channel-strip-icon"><Icon name="store" size={19} /></div>
        <div><strong>Manual by design</strong><span>Add, update, and track your marketplace details without connecting external accounts.</span></div>
        <span className="manual-pill"><span />No integrations</span>
      </div>
      <div className="channel-card-grid">
        {PLATFORMS.map((platform) => {
          const channelListings = listings.filter((listing) => listing.platform === platform);
          const live = channelListings.filter((listing) => listing.status === "live").length;
          const units = channelListings.reduce((sum, listing) => sum + listing.stock, 0);
          const stockValue = channelListings.reduce((sum, listing) => sum + listing.price * listing.stock, 0);
          const progress = (channelListings.length / total) * 100;
          return (
            <article className="channel-card" key={platform}>
              <div className="channel-card-top"><PlatformBadge platform={platform} /><span className="channel-manual-tag">Manual</span></div>
              <div className="channel-total"><strong>{channelListings.length.toString().padStart(2, "0")}</strong><span>listings</span></div>
              <div className="channel-progress"><span style={{ width: `${Math.max(channelListings.length ? progress : 0, 0)}%` }} /></div>
              <div className="channel-stat-row"><span>Live</span><strong>{live}</strong></div>
              <div className="channel-stat-row"><span>Returned units</span><strong>{returns.filter((row) => row.platform === platform).reduce((sum, row) => sum + row.quantity, 0).toLocaleString()}</strong></div>
              <div className="channel-stat-row"><span>Units listed</span><strong>{units.toLocaleString()}</strong></div>
              <div className="channel-stat-row"><span>Stock at list price</span><strong>{money(stockValue)}</strong></div>
              <button type="button" className="channel-view-button" onClick={() => onSelect(platform)}>
                {channelListings.length ? "View listings" : "Add a listing"}<Icon name="arrowRight" size={15} />
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [view, setView] = useState<View>("overview");
  const [listings, setListings] = useState<Listing[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState<Platform | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [listingModalOpen, setListingModalOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [listingForm, setListingForm] = useState<ListingForm>(EMPTY_LISTING_FORM);
  const [listingError, setListingError] = useState("");
  const [listingSaving, setListingSaving] = useState(false);
  const [productModal, setProductModal] = useState<"create" | "edit" | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_PRODUCT_FORM);
  const [productError, setProductError] = useState("");
  const [productSaving, setProductSaving] = useState(false);
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [customChannels, setCustomChannels] = useState<string[]>([]);
  const allChannels = [...BUILT_IN_PLATFORMS, ...customChannels];
  const [toast, setToast] = useState<Toast | null>(null);
  const [showSampleNotice, setShowSampleNotice] = useState(false);

  const loadData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [response, channelResponse, returnResponse] = await Promise.all([
        fetch("/api/listings", { cache: "no-store" }),
        fetch("/api/channels", { cache: "no-store" }).catch(() => null),
        fetch("/api/returns", { cache: "no-store" }).catch(() => null),
      ]);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load catalog data.");
      setListings(data.listings as Listing[]);
      setProducts(data.products as Product[]);
      try {
        if (channelResponse?.ok) setCustomChannels((await channelResponse.json()).channels);
        if (returnResponse?.ok) setReturns((await returnResponse.json()).returns);
      } catch {}
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load catalog data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const reviewCount = listings.filter((listing) => listing.status === "review").length;

  const showToast = (message: string, kind: Toast["kind"] = "success") => {
    setToast({ message, kind });
    window.setTimeout(() => setToast(null), 3200);
  };

  function changeView(nextView: View) {
    setView(nextView);
    setPlatformFilter("all");
    setStatusFilter("all");
    setSearch("");
  }

  function openNewListing(product?: Product) {
    setEditingListing(null);
    setListingError("");
    setListingForm(product ? {
      ...EMPTY_LISTING_FORM,
      productId: String(product.id),
      sku: product.sku,
      productName: product.name,
      category: product.category,
      unitCost: String(product.unitCost),
      title: product.name,
    } : { ...EMPTY_LISTING_FORM });
    setListingModalOpen(true);
  }

  function openEditListing(listing: Listing) {
    setEditingListing(listing);
    setListingError("");
    setListingForm({
      productId: String(listing.productId),
      sku: listing.sku,
      productName: listing.productName,
      category: listing.category,
      unitCost: String(listing.unitCost),
      platform: listing.platform,
      title: listing.title,
      price: String(listing.price),
      stock: String(listing.stock),
      status: listing.status,
    });
    setListingModalOpen(true);
  }

  function openNewProduct() {
    setEditingProduct(null);
    setProductForm({ ...EMPTY_PRODUCT_FORM });
    setProductError("");
    setProductModal("create");
  }

  function openEditProduct(product: Product) {
    setEditingProduct(product);
    setProductForm({ sku: product.sku, name: product.name, category: product.category, unitCost: String(product.unitCost) });
    setProductError("");
    setProductModal("edit");
  }

  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setListingError("");
    setListingSaving(true);
    const listing = {
      platform: listingForm.platform,
      title: listingForm.title,
      price: Number(listingForm.price),
      stock: Number(listingForm.stock),
      status: listingForm.status,
    };
    const product = {
      sku: listingForm.sku,
      name: listingForm.productName,
      category: listingForm.category,
      unitCost: Number(listingForm.unitCost),
    };
    const body = editingListing
      ? { id: editingListing.id, product: { id: editingListing.productId, ...product }, listing }
      : listingForm.productId
        ? { productId: Number(listingForm.productId), listing }
        : { product, listing };

    try {
      const response = await fetch("/api/listings", {
        method: editingListing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this listing.");
      await loadData(false);
      setListingModalOpen(false);
      showToast(editingListing ? "Listing updated successfully." : "Listing added to your catalog.");
    } catch (error) {
      setListingError(error instanceof Error ? error.message : "Could not save this listing.");
    } finally {
      setListingSaving(false);
    }
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProductError("");
    setProductSaving(true);
    try {
      const response = await fetch("/api/products", {
        method: productModal === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingProduct?.id, product: { ...productForm, unitCost: Number(productForm.unitCost) } }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this product.");
      await loadData(false);
      setProductModal(null);
      showToast(productModal === "edit" ? "Product details updated." : "Product added to your catalog.");
    } catch (error) {
      setProductError(error instanceof Error ? error.message : "Could not save this product.");
    } finally {
      setProductSaving(false);
    }
  }

  async function deleteListing(listing: Listing) {
    const confirmed = window.confirm(`Remove “${listing.productName}” from ${listing.platform}? Listings with logged returns cannot be removed. This only removes the marketplace listing; the product stays in your catalog.`);
    if (!confirmed) return;
    try {
      const response = await fetch(`/api/listings?id=${listing.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not remove this listing.");
      await loadData(false);
      showToast(`Listing removed from ${listing.platform}.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not remove this listing.", "error");
    }
  }

  function exportCsv() {
    const headers = ["Product", "SKU", "Category", "Marketplace", "Listing title", "Price", "Stock", "Status", "Last updated"];
    const escapeCsv = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = listings.map((listing) => [
      listing.productName,
      listing.sku,
      listing.category,
      listing.platform,
      listing.title,
      listing.price.toFixed(2),
      listing.stock,
      STATUS_LABELS[listing.status],
      new Date(listing.updatedAt).toISOString(),
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sreevel-listings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast("Your CSV export is ready.");
  }

  async function addChannel(name: string) {
    try {
      const response = await fetch("/api/channels", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await response.json();
      if (!response.ok) return String(data.error);
      await loadData(false);
      showToast("Channel added.");
      return "";
    } catch {
      return "Could not add the channel.";
    }
  }

  function selectChannel(platform: Platform) {
    setView("listings");
    setPlatformFilter(platform);
    setStatusFilter("all");
    setSearch("");
  }

  return (
    <ChannelsContext.Provider value={allChannels}>
    <div className="app-shell">
      <Sidebar view={view} onChange={changeView} listingCount={listings.length} />
      <main className="dashboard-main">
        <AppHeader
          view={view}
          onAddListing={() => openNewListing()}
          onExport={exportCsv}
          onReview={() => { setView("listings"); setPlatformFilter("all"); setStatusFilter("review"); setSearch(""); }}
          reviewCount={reviewCount}
          exportDisabled={!listings.length}
        />
        <div className="page-content">
          {loadError && (
            <div className="load-error" role="alert">
              <span><Icon name="alert" size={18} />{loadError}</span>
              <button type="button" className="text-link" onClick={() => void loadData()}>Try again <Icon name="refresh" size={15} /></button>
            </div>
          )}
          {loading && !listings.length ? (
            <div className="loading-panel"><span className="loading-spinner" /><strong>Loading your catalog…</strong><span>Getting everything in its place.</span></div>
          ) : (
            <>
              {view === "overview" && (
                <Overview
                  listings={listings}
                  onEdit={openEditListing}
                  onDelete={(listing) => void deleteListing(listing)}
                  onViewAll={() => changeView("listings")}
                  onSelectChannel={selectChannel}
                  noticeVisible={showSampleNotice && listings.length > 0}
                  onDismissNotice={() => setShowSampleNotice(false)}
                />
              )}
              {view === "listings" && (
                <ListingsPage
                  listings={listings}
                  search={search}
                  setSearch={setSearch}
                  platformFilter={platformFilter}
                  setPlatformFilter={setPlatformFilter}
                  statusFilter={statusFilter}
                  setStatusFilter={setStatusFilter}
                  onEdit={openEditListing}
                  onDelete={(listing) => void deleteListing(listing)}
                />
              )}
              {view === "products" && (
                <ProductsPage
                  products={products}
                  listings={listings}
                  search={productSearch}
                  setSearch={setProductSearch}
                  onAddProduct={openNewProduct}
                  onEditProduct={openEditProduct}
                  onAddListing={openNewListing}
                />
              )}
              {view === "channels" && <ChannelsPage listings={listings} returns={returns} onSelect={selectChannel} onAddChannel={addChannel} />}
              {view === "returns" && <ReturnsPage listings={listings} returns={returns} channels={allChannels} onChanged={() => void loadData(false)} />}
            </>
          )}
        </div>
        <footer className="main-footer"><span>Made for the details that make your shop yours.</span><span><span className="footer-dot" /> All changes saved to your workspace</span></footer>
      </main>

      {listingModalOpen && (
        <div className="modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setListingModalOpen(false); }}>
          <section className="modal-card listing-modal" role="dialog" aria-modal="true" aria-labelledby="listing-modal-title">
            <div className="modal-header">
              <div className="modal-heading-icon"><Icon name={editingListing ? "edit" : "plus"} size={18} /></div>
              <div><h2 id="listing-modal-title">{editingListing ? "Edit listing" : "Add a listing"}</h2><p>{editingListing ? "Update your product or marketplace details." : "Add one product to one marketplace."}</p></div>
              <button type="button" className="modal-close" aria-label="Close listing form" onClick={() => setListingModalOpen(false)}><Icon name="x" size={19} /></button>
            </div>
            <form onSubmit={(event) => void saveListing(event)}>
              <div className="modal-body">
                <div className="form-section-heading"><span>01</span><div><strong>Product</strong><small>Shared details live in your catalog.</small></div></div>
                {!editingListing && (
                  <label className="form-field full-field">
                    <span>Catalog product</span>
                    <span className="select-wrap"><select value={listingForm.productId || "new"} onChange={(event) => {
                      const selected = event.target.value;
                      if (selected === "new") setListingForm((form) => ({ ...form, productId: "" }));
                      else {
                        const product = products.find((item) => item.id === Number(selected));
                        if (product) setListingForm((form) => ({ ...form, productId: String(product.id), sku: product.sku, productName: product.name, category: product.category, unitCost: String(product.unitCost), title: form.title || product.name }));
                      }
                    }}><option value="new">Create a new product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select><Icon name="chevronDown" size={15} /></span>
                  </label>
                )}
                {listingForm.productId && !editingListing ? (
                  <div className="selected-product-card">
                    <ProductArtwork sku={listingForm.sku} category={listingForm.category} />
                    <span><strong>{listingForm.productName}</strong><small>{listingForm.sku} · {listingForm.category}</small></span>
                    <Icon name="circleCheck" size={17} />
                  </div>
                ) : (
                  <div className="form-grid">
                    <label className="form-field"><span>Product name <b>*</b></span><input required maxLength={180} value={listingForm.productName} onChange={(event) => setListingForm({ ...listingForm, productName: event.target.value })} placeholder="e.g. Cloud Knit Throw" /></label>
                    <label className="form-field"><span>SKU <b>*</b></span><input required maxLength={80} value={listingForm.sku} onChange={(event) => setListingForm({ ...listingForm, sku: event.target.value.toUpperCase() })} placeholder="e.g. CLD-2048" /></label>
                    <label className="form-field"><span>Category</span><input maxLength={80} value={listingForm.category} onChange={(event) => setListingForm({ ...listingForm, category: event.target.value })} placeholder="Home & Living" /></label>
                    <label className="form-field"><span>Unit cost</span><span className="input-prefix"><span>₹</span><input type="number" min="0" max="99999999" step="0.01" required value={listingForm.unitCost} onChange={(event) => setListingForm({ ...listingForm, unitCost: event.target.value })} /></span></label>
                  </div>
                )}
                {editingListing && <p className="form-hint"><Icon name="layers" size={14} /> Product details update across all listings for this product.</p>}

                <div className="form-section-heading listing-section-heading"><span>02</span><div><strong>Marketplace listing</strong><small>These details are specific to this channel.</small></div></div>
                <div className="form-grid">
                  <label className="form-field"><span>Marketplace <b>*</b></span><span className="select-wrap"><select required value={listingForm.platform} onChange={(event) => setListingForm({ ...listingForm, platform: event.target.value as Platform })}>{allChannels.map((platform) => <option key={platform} value={platform}>{platform}</option>)}</select><Icon name="chevronDown" size={15} /></span></label>
                  <label className="form-field"><span>Listing status</span><span className="select-wrap"><select value={listingForm.status} onChange={(event) => setListingForm({ ...listingForm, status: event.target.value as ListingStatus })}>{STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</select><Icon name="chevronDown" size={15} /></span></label>
                  <label className="form-field full-field"><span>Listing title <b>*</b></span><input required maxLength={240} value={listingForm.title} onChange={(event) => setListingForm({ ...listingForm, title: event.target.value })} placeholder="How this product appears on the marketplace" /></label>
                  <label className="form-field"><span>Listing price <b>*</b></span><span className="input-prefix"><span>₹</span><input type="number" min="0" max="99999999" step="0.01" required value={listingForm.price} onChange={(event) => setListingForm({ ...listingForm, price: event.target.value })} placeholder="0.00" /></span></label>
                  <label className="form-field"><span>Available stock <b>*</b></span><input type="number" min="0" max="1000000" step="1" required value={listingForm.stock} onChange={(event) => setListingForm({ ...listingForm, stock: event.target.value })} placeholder="0" /></label>
                </div>
                {listingError && <div className="form-error" role="alert"><Icon name="alert" size={16} />{listingError}</div>}
              </div>
              <div className="modal-footer"><span className="required-note"><b>*</b> Required fields</span><div><button type="button" className="button button-secondary" onClick={() => setListingModalOpen(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={listingSaving}>{listingSaving ? <><span className="button-spinner" />Saving…</> : <><Icon name="check" size={16} />{editingListing ? "Save changes" : "Add listing"}</>}</button></div></div>
            </form>
          </section>
        </div>
      )}

      {productModal && (
        <div className="modal-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductModal(null); }}>
          <section className="modal-card product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
            <div className="modal-header">
              <div className="modal-heading-icon"><Icon name={productModal === "edit" ? "edit" : "box"} size={18} /></div>
              <div><h2 id="product-modal-title">{productModal === "edit" ? "Edit product" : "Add a product"}</h2><p>{productModal === "edit" ? "Update reusable details in your catalog." : "Add the product once, then list it on any channel."}</p></div>
              <button type="button" className="modal-close" aria-label="Close product form" onClick={() => setProductModal(null)}><Icon name="x" size={19} /></button>
            </div>
            <form onSubmit={(event) => void saveProduct(event)}>
              <div className="modal-body">
                <div className="selected-product-card product-modal-note"><span className="modal-note-icon"><Icon name="layers" size={17} /></span><span><strong>One catalog, many channels</strong><small>Product details stay consistent wherever you list.</small></span></div>
                <div className="form-grid product-form-grid">
                  <label className="form-field full-field"><span>Product name <b>*</b></span><input required maxLength={180} autoFocus value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} placeholder="e.g. Cloud Knit Throw" /></label>
                  <label className="form-field"><span>SKU <b>*</b></span><input required maxLength={80} value={productForm.sku} onChange={(event) => setProductForm({ ...productForm, sku: event.target.value.toUpperCase() })} placeholder="e.g. CLD-2048" /></label>
                  <label className="form-field"><span>Category</span><input maxLength={80} value={productForm.category} onChange={(event) => setProductForm({ ...productForm, category: event.target.value })} placeholder="Home & Living" /></label>
                  <label className="form-field"><span>Unit cost</span><span className="input-prefix"><span>₹</span><input type="number" min="0" max="99999999" step="0.01" required value={productForm.unitCost} onChange={(event) => setProductForm({ ...productForm, unitCost: event.target.value })} /></span></label>
                </div>
                {productError && <div className="form-error" role="alert"><Icon name="alert" size={16} />{productError}</div>}
              </div>
              <div className="modal-footer"><span className="required-note"><b>*</b> Required fields</span><div><button type="button" className="button button-secondary" onClick={() => setProductModal(null)}>Cancel</button><button type="submit" className="button button-primary" disabled={productSaving}>{productSaving ? <><span className="button-spinner" />Saving…</> : <><Icon name="check" size={16} />{productModal === "edit" ? "Save changes" : "Add product"}</>}</button></div></div>
            </form>
          </section>
        </div>
      )}

      {toast && <div className={`toast toast-${toast.kind}`} role="status"><span className="toast-icon"><Icon name={toast.kind === "success" ? "check" : "alert"} size={16} /></span>{toast.message}<button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}><Icon name="x" size={15} /></button></div>}
    </div>
    </ChannelsContext.Provider>
  );
}