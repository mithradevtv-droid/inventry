import { asc, eq } from "drizzle-orm";
import { db } from "./index";
import { accounts, channels, stores } from "./schema";

export const listStores = (ownerId: string) =>
  db.select().from(stores).where(eq(stores.ownerId, ownerId)).orderBy(asc(stores.id));

export async function createStore(ownerId: string, name: string) {
  const [store] = await db.insert(stores).values({ ownerId, name }).onConflictDoNothing().returning();
  if (store) {
    await db.insert(channels).values(["Amazon", "Flipkart", "Meesho", "Myntra", "JioMart"].map((n) => ({ ownerId, storeId: store.id, name: n }))).onConflictDoNothing();
  }
  return store;
}

// The store picked at the top left, kept in a cookie.
export async function currentStore(request: Request, ownerId: string) {
  let list = await listStores(ownerId);
  if (!list.length) {
    const [account] = await db.select({ name: accounts.storeName }).from(accounts).where(eq(accounts.userId, ownerId));
    await createStore(ownerId, account?.name || "My store");
    list = await listStores(ownerId);
  }
  const wanted = Number(/(?:^|;\s*)store=(\d+)/.exec(request.headers.get("cookie") ?? "")?.[1]);
  return list.find((s) => s.id === wanted) ?? list[0];
}
