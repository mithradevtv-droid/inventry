import { isAdmin } from "@/db/account";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { fail, text } from "@/db/stock";


export const dynamic = "force-dynamic";


// Deletes ALL data: products, stock, sales, returns and channels. Cannot be undone.
export async function POST(request: Request) {
  if (!isAdmin(request.headers.get("x-user-email"))) return fail("Admin only.", 403);
  try {
    const body = await request.json().catch(() => null);
    if (text(body?.confirm, 20) !== "RESET") return fail("Type RESET to confirm.");
    await db.execute(
      sql`truncate table product_returns, sales, stock_entries, products, channels restart identity cascade`,
    );
    return Response.json({ ok: true });
  } catch (error) {
    console.error(error);
    return fail("Could not reset the data.", 500);
  }
}