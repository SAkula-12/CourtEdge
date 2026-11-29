import { NextResponse, type NextRequest } from "next/server";
import { getAccountConfig } from "@/lib/account/config";
import { makeAccountClient } from "@/lib/account/supabase";

export async function proxy(request: NextRequest) {
  const settings = getAccountConfig();
  let response = NextResponse.next({ request });
  if (!settings) return response;
  const client = makeAccountClient(settings, {
    getAll: () => request.cookies.getAll(),
    setAll(items, headers) {
      for (const { name, value } of items) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of items) response.cookies.set(name, value, options);
      for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
    },
  });
  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/account/:path*"] };
