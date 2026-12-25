import { eq } from "drizzle-orm";
import { db } from "@/db";
import { denied, owner } from "@/db/account";
import { accounts } from "@/db/schema";
import { fail } from "@/db/stock";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const [row] = await db.select({ logo: accounts.logo }).from(accounts).where(eq(accounts.userId, ownerId));
    return Response.json({ logo: row?.logo ?? "" });
  } catch (error) {
    console.error(error);
    return fail("Could not load the logo.", 500);
  }
}

export async function PUT(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const body = await request.json();
    const logo = String(body?.logo ?? "");
    if (logo.length > 80000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo)) {
      return fail("Choose a small image.");
    }
    await db.update(accounts).set({ logo }).where(eq(accounts.userId, ownerId));
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not save the logo.", 500);
  }
}