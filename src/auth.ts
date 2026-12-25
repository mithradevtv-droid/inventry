import type { NextResponse } from "next/server";

export const ACCESS = "sv-access";
export const REFRESH = "sv-refresh";
export const configured = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);

// Calls Supabase Auth.
export function supabase(path: string, body?: object, token?: string) {
  const key = process.env.SUPABASE_ANON_KEY ?? "";
  return fetch(`${process.env.SUPABASE_URL?.replace(/\/$/, "")}/auth/v1/${path}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: { apikey: key, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function setSession(response: NextResponse, session: { access_token: string; refresh_token: string }) {
  const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 30 };
  response.cookies.set(ACCESS, session.access_token, options);
  response.cookies.set(REFRESH, session.refresh_token, options);
}