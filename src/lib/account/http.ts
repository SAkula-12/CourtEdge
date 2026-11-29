import "server-only";
import { randomBytes } from 'node:crypto';
import { NextResponse } from "next/server";
import { getAccountConfig } from "./config";

export const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export function sameAccountOrigin(request: Request): boolean {
  return request.headers.get("origin") === getAccountConfig()?.appOrigin;
}

export function accountRedirect(path = "/account", status?: string): NextResponse {
  const separator = path.includes("?") ? "&" : "?";
  return new NextResponse(null, {
    status: 303,
    headers: { ...privateHeaders, Location: status ? path + separator + "status=" + encodeURIComponent(status) : path },
  });
}

export async function boundedBody(request: Request, limit: number): Promise<string | null> {
  const length = request.headers.get("content-length");
  if ((length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function accountForm(request: Request): Promise<URLSearchParams | null> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") return null;
  const raw = await boundedBody(request, 8_192);
  return raw === null ? null : new URLSearchParams(raw);
}

export function accountJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: privateHeaders });
}

// A form POST redirected cross-origin can be blocked by the global form-action policy.
export function providerNavigation(destination: string): Response {
  const url = new URL(destination);
  const href = url.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const nonce = randomBytes(24).toString('base64');
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Continue securely</title>
    <main><a id="provider" href="${href}">Continue securely</a></main>
    <script nonce="${nonce}">location.replace(document.getElementById('provider').href);</script></html>`, {
    headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` },
  });
}
