import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { addDefaultChannels, isAdmin } from "@/db/account";
import { accounts } from "@/db/schema";
import { fail, text } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAdmin(request.headers.get("x-user-email"))) return fail("Admin only.", 403);
  try {
    return Response.json({ users: await db.select().from(accounts).orderBy(desc(accounts.createdAt)) });
  } catch (error) {
    console.error(error);
    return fail("Could not load users.", 500);
  }
}

export async function PATCH(request: Request) {
  if (!isAdmin(request.headers.get("x-user-email"))) return fail("Admin only.", 403);
  try {
    const body = await request.json();
    const userId = text(body?.userId, 36);
    const status = text(body?.status, 12);
    if (!["approved", "rejected"].includes(status)) return fail("Invalid status.");
    if (userId === request.headers.get("x-user-id")) return fail("You cannot change your own access.");
    await db.update(accounts).set({ status }).where(eq(accounts.userId, userId));
    if (status === "approved") await addDefaultChannels(userId);
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not update the user.", 500);
  }
}