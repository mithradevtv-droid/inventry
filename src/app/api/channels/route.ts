import { currentStore } from "@/db/store";
import { denied, owner } from "@/db/account";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { fail, isDuplicate, text } from "@/db/stock";
import { channels } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const rows = await db
      .select({
        id: channels.id,
        name: channels.name,
        logo: channels.logo,
        // Table names are written in full so "id" means the channel's id.
        sold: sql<number>`coalesce((select sum(s.quantity) from sales s where s.channel_id = "channels"."id"), 0)::int`,
        returned: sql<number>`coalesce((select sum(r.quantity) from product_returns r where r.channel_id = "channels"."id"), 0)::int`,
      })
      .from(channels)
      .where(and(eq(channels.ownerId, ownerId), eq(channels.storeId, (await currentStore(request, ownerId)).id)))
      .orderBy(asc(channels.name));
    return Response.json({ channels: rows });
  } catch (error) {
    console.error(error);
    return fail("Could not load channels.", 500);
  }
}

// A logo is a small PNG kept as text. The page shrinks it before sending.
function read(body: { name?: unknown; logo?: unknown }) {
  const name = text(body?.name, 40);
  const logo = String(body?.logo ?? "");
  const validLogo = !logo || (logo.length <= 80000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo));
  return name.length >= 2 && validLogo ? { name, logo } : null;
}

export async function POST(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const values = read(await request.json());
    if (!values) return fail("Enter a name (2 or more letters) and a small image.");
    await db.insert(channels).values({ ownerId, storeId: (await currentStore(request, ownerId)).id, ...values });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (isDuplicate(error)) return fail("That channel already exists.", 409);
    console.error(error);
    return fail("Could not add the channel.", 500);
  }
}

export async function PATCH(request: Request) {
  const ownerId = await owner(request);
  if (!ownerId) return denied();
  try {
    const body = await request.json();
    const values = read(body);
    const id = Number(body?.id);
    if (!values || !Number.isInteger(id)) return fail("Enter a name (2 or more letters) and a small image.");
    await db.update(channels).set(values).where(and(eq(channels.id, id), eq(channels.ownerId, ownerId)));
    return Response.json({ ok: true });
  } catch (error) {
    if (isDuplicate(error)) return fail("That channel already exists.", 409);
    console.error(error);
    return fail("Could not update the channel.", 500);
  }
}