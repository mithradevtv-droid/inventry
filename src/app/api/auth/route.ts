import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { isAdmin } from "@/db/account";
import { accounts } from "@/db/schema";
import { text } from "@/db/stock";
import { ACCESS, REFRESH, setSession, supabase } from "@/auth";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = text(body?.email, 200).toLowerCase();
    const password = String(body?.password ?? "");

    if (body?.mode === "signup") {
      const name = text(body?.name, 80);
      if (!name || !email || password.length < 8) return fail("Enter your name, email and a password of 8 or more characters.", 400);
      if (isAdmin(email)) return fail("This email cannot be used here.", 400);
      const result = await supabase("signup", { email, password });
      const data = await result.json();
      const userId = data.user?.id ?? data.id;
      if (!result.ok || !userId) return fail(data.msg ?? "Could not create the account.", 400);
      await db.insert(accounts).values({ userId, email, name, storeName: text(body?.storeName, 120), phone: text(body?.phone, 20) }).onConflictDoNothing();
      return NextResponse.json({ pending: true }, { status: 201 });
    }

    const result = await supabase("token?grant_type=password", { email, password });
    if (!result.ok) return fail("Wrong email or password.", 401);
    const response = NextResponse.json({ ok: true });
    setSession(response, await result.json());
    return response;
  } catch (error) {
    console.error(error);
    return fail("Something went wrong. Try again.", 500);
  }
}

export async function DELETE() {
  const token = (await cookies()).get(ACCESS)?.value;
  if (token) await supabase("logout?scope=local", {}, token).catch(() => null);
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(ACCESS);
  response.cookies.delete(REFRESH);
  return response;
}