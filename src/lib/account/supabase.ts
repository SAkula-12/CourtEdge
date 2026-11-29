import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { AccountConfig } from "./config";

export function accountCookieOptions(config: AccountConfig): CookieOptions {
  return { path: "/", httpOnly: true, sameSite: "lax", secure: new URL(config.appOrigin).protocol === "https:" };
}

export function makeAccountClient(config: AccountConfig, cookies: Parameters<typeof createServerClient>[2]["cookies"]) {
  return createServerClient(config.url, config.publishableKey, {
    cookies,
    cookieOptions: accountCookieOptions(config),
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export function makeStatelessClient(url: string, key: string) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}
