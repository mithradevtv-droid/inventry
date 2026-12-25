import { eq } from "drizzle-orm";
import { db } from "./index";
import { accounts, channels } from "./schema";

export const isAdmin = (email: string | null) => Boolean(email) && email!.toLowerCase() === (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();

// The signed-in, approved user. proxy.ts sets the header after checking the login.
export async function owner(request: Request) {
  const id = request.headers.get("x-user-id");
  if (!id) return null;
  const [row] = await db.select({ status: accounts.status }).from(accounts).where(eq(accounts.userId, id));
  return row?.status === "approved" ? id : null;
}

export const denied = () => Response.json({ error: "Your account is not approved." }, { status: 403 });

export async function addDefaultChannels(ownerId: string) {
  await db.insert(channels).values(["Amazon", "Flipkart", "Meesho", "Myntra", "JioMart"].map((name) => ({ ownerId, name }))).onConflictDoNothing();
}