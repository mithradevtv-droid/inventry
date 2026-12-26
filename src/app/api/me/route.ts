import { currentStore } from "@/db/store";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { isAdmin } from "@/db/account";
import { accounts, stores } from "@/db/schema";
import { fail, text } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const userId = request.headers.get("x-user-id");
    const email = request.headers.get("x-user-email") ?? "";
    if (!userId) return fail("Please log in.", 401);
    const admin = isAdmin(email);
    let [account] = await db.select().from(accounts).where(eq(accounts.userId, userId));
    if (!account || (admin && account.status !== "approved")) {
      const status = admin ? "approved" : "pending";
      [account] = await db.insert(accounts).values({ userId, email, status }).onConflictDoUpdate({ target: accounts.userId, set: { status } }).returning();
      
    }
    if (account.status === "approved") account.storeName = (await currentStore(request, userId)).name;
    return Response.json({ account, admin });
  } catch (error) {
    console.error(error);
    return fail("Could not load your account. Run accounts.sql in Supabase.", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const userId = request.headers.get("x-user-id");
    if (!userId) return fail("Please log in.", 401);
    const body = await request.json();
    const values = { name: text(body?.name, 80), storeName: text(body?.storeName, 120), phone: text(body?.phone, 20) };
    if (!values.name) return fail("Enter your name.");
    const store = await currentStore(request, userId);
    await db.update(accounts).set({ name: values.name, phone: values.phone }).where(eq(accounts.userId, userId));
    if (values.storeName) await db.update(stores).set({ name: values.storeName }).where(eq(stores.id, store.id));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not save the profile.", 500);
  }
}