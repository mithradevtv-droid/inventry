import { NextResponse, type NextRequest } from "next/server";
import { ACCESS, REFRESH, configured, setSession, supabase } from "./auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const site = request.headers.get("sec-fetch-site");
  if (request.method !== "GET" && site && site !== "same-origin") return new NextResponse("Blocked", { status: 403 });

  // Never trust these headers from the browser; only this file sets them.
  const headers = new Headers(request.headers);
  headers.delete("x-user-id");
  headers.delete("x-user-email");
  const pass = (user?: { id: string; email?: string }) => {
    if (user) {
      headers.set("x-user-id", user.id);
      headers.set("x-user-email", user.email ?? "");
    }
    return NextResponse.next({ request: { headers } });
  };

  if (!configured()) return new NextResponse("Login is not configured.", { status: 503 });
  if (pathname === "/login" || pathname === "/api/auth") return pass();

  try {
    const access = request.cookies.get(ACCESS)?.value;
    if (access) {
      const response = await supabase("user", undefined, access);
      if (response.ok) return pass(await response.json());
    }
    const refresh = request.cookies.get(REFRESH)?.value;
    if (refresh) {
      const response = await supabase("token?grant_type=refresh_token", { refresh_token: refresh });
      if (response.ok) {
        const session = await response.json();
        const next = pass(session.user);
        setSession(next, session);
        return next;
      }
    }
  } catch (error) {
    console.error(error);
    return new NextResponse("Login service is unreachable. Try again.", { status: 503 });
  }

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|logo.png|api/health).*)"] };
