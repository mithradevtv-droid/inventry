import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, text } from "@/db/stock";
import { channels } from "@/db/schema";


export const dynamic = "force-dynamic";


export async function GET() {
  try {
    const rows = await db
      .select({
        id: channels.id,
        name: channels.name,
        sold: sql<number>`coalesce((select sum(s.quantity) from sales s where s.channel_id = "channels"."id"), 0)::int`,
        returned: sql<number>`coalesce((select sum(r.quantity) from product_returns r where r.channel_id = "channels"."id"), 0)::int`,
      })
      .from(channels)
      .orderBy(asc(channels.name));
    return Response.json({ channels: rows });
  } catch (error) {
    console.error(error);
    return fail("Could not load channels.", 500);
  }
}


export async function POST(request: Request) {
  try {
    const name = text((await request.json())?.name, 40);
    if (name.length < 2) return fail("Channel name must be at least 2 characters.");
    await db.insert(channels).values({ name });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("That channel already exists.", 409);
    console.error(error);
    return fail("Could not add the channel.", 500);
  }
} 