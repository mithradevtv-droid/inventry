import { eq } from "drizzle-orm";
import { db } from "@/db";
import { addDefaultChannels, isAdmin } from "@/db/account";
import { accounts } from "@/db/schema";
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
      if (admin) await addDefaultChannels(userId);
    }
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
    await db.update(accounts).set(values).where(eq(accounts.userId, userId));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not save the profile.", 500);
  }
}