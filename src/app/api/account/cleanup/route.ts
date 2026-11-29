import { clearCacheCleanup, readCacheCleanup } from "@/lib/account/cleanup";
import { accountJson, sameAccountOrigin } from "@/lib/account/http";

export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return accountJson({ error: "unavailable" }, 403);
  const receipt = await readCacheCleanup();
  return receipt ? accountJson(receipt) : accountJson({ error: "unavailable" }, 404);
}

export async function POST(request: Request) {
  if (!sameAccountOrigin(request)) return accountJson({ error: 'unavailable' }, 403);
  const receipt = await readCacheCleanup();
  if (!receipt || request.headers.get('x-courtedge-cleanup') !== receipt.receiptId) return accountJson({ error: 'unavailable' }, 404);
  await clearCacheCleanup();
  return accountJson({ completed: true });
}
