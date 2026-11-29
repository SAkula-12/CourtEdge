import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAccountConfig, hexKey } from "./config";
import { accountCookieOptions } from "./supabase";
import { uuidPattern } from "./session";

type CacheCleanup = { accountId: string; reason: "deleted" | "signout" };
const name = "ce-cache-cleanup";

export async function authorizeCacheCleanup(accountId: string, reason: CacheCleanup["reason"]): Promise<boolean> {
  const settings = getAccountConfig();
  const key = hexKey(process.env.COURTEDGE_CACHE_KEY);
  if (!settings || !key || !uuidPattern.test(accountId)) return false;
  const payload = [accountId, reason, Date.now() + 300_000].join(".");
  const signature = createHmac("sha256", key).update("cleanup:" + payload).digest("hex");
  (await cookies()).set(name, payload + "." + signature, { ...accountCookieOptions(settings), maxAge: 300 });
  return true;
}

export async function readCacheCleanup(): Promise<(CacheCleanup & { receiptId: string }) | null> {
  const key = hexKey(process.env.COURTEDGE_CACHE_KEY);
  const jar = await cookies();
  const token = jar.get(name)?.value;
  if (!key || !token) return null;
  const [accountId, reason, expiry, signature, extra] = token.split(".");
  if (extra !== undefined || !uuidPattern.test(accountId) || (reason !== "deleted" && reason !== "signout") ||
      !/^\d{13}$/.test(expiry ?? "") || Number(expiry) <= Date.now() || !/^[0-9a-f]{64}$/.test(signature ?? "")) return null;
  const expected = createHmac("sha256", key).update(["cleanup:" + accountId, reason, expiry].join(".")).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return null;
  return { accountId, reason, receiptId: signature.slice(0, 32) };
}

export async function clearCacheCleanup(): Promise<void> {
  (await cookies()).delete(name);
}

export async function cancelSignoutCleanup(accountId: string): Promise<void> {
  const pending = await readCacheCleanup();
  if (pending?.reason === 'signout' && pending.accountId === accountId) await clearCacheCleanup();
}
