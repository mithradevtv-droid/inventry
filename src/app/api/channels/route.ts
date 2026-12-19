import { db } from "@/db";
import { customChannels } from "@/db/schema";

export const dynamic = "force-dynamic";

const BUILT_IN = ["amazon", "flipkart", "meesho", "myntra", "jiomart"];

export async function GET() {
  try {
    const rows = await db.select({ name: customChannels.name }).from(customChannels).orderBy(customChannels.name);
    return Response.json({ channels: rows.map((row) => row.name) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Could not load channels." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 32) {
      return Response.json({ error: "Channel name must be 2 to 32 characters." }, { status: 400 });
    }
    if (BUILT_IN.includes(name.toLowerCase())) {
      return Response.json({ error: "That channel already exists." }, { status: 409 });
    }
    await db.insert(customChannels).values({ name }).onConflictDoNothing();
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Could not add the channel." }, { status: 500 });
  }
}