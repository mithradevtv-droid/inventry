import { NextResponse, type NextRequest } from "next/server";

// Single shared login for the whole app and its API.
export function proxy(request: NextRequest) {
  const { APP_USER, APP_PASSWORD, NODE_ENV } = process.env;
  if (!APP_USER || !APP_PASSWORD) {
    return NODE_ENV === "production" ? new NextResponse("Login is not configured.", { status: 503 }) : NextResponse.next();
  }
  if (request.headers.get("authorization") !== `Basic ${btoa(`${APP_USER}:${APP_PASSWORD}`)}`) {
    return new NextResponse("Login required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Sreevel"' } });
  }
  // Block other websites from sending changes with your saved login.
  const site = request.headers.get("sec-fetch-site");
  if (request.method !== "GET" && site && site !== "same-origin") {
    return new NextResponse("Blocked", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health).*)"] };