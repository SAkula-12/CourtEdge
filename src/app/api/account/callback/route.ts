import { callback, isOAuthFailure } from "@/lib/account/identity";
import { accountForm, accountJson, accountRedirect, privateHeaders, sameAccountOrigin } from "@/lib/account/http";
import { getAccountConfig } from "@/lib/account/config";
import { randomBytes } from "node:crypto";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  if (!query.has('code') && !isOAuthFailure(query) && getAccountConfig()?.fixtureEnabled) {
    const nonce = randomBytes(24).toString('base64');
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Continue to CourtEdge</title>
      <main><h1>Continue to CourtEdge</h1><form method="post">
      <input type="hidden" name="token_hash"><input type="hidden" name="type">
      <button disabled>Continue</button><p role="status"></p></form></main>
      <script nonce="${nonce}">
      const match = /^#(signup|recovery)[.]([A-Za-z0-9_-]{20,128})$/.exec(location.hash);
      history.replaceState(null, '', location.pathname);
      const form = document.forms[0];
      if (match) { form.elements.type.value = match[1]; form.elements.token_hash.value = match[2]; form.querySelector('button').disabled = false; }
      else form.querySelector('[role=status]').textContent = 'Open the complete link from the CourtEdge test inbox.';
      </script></html>`, {
      headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` },
    });
  }
  try {
    return await callback(request);
  } catch {
    return accountRedirect("/account/login", "request-failed");
  }
}

export async function POST(request: Request) {
  if (!sameAccountOrigin(request)) return accountJson({ error: 'unavailable' }, 403);
  const fields = await accountForm(request);
  if (!fields) return accountJson({ error: 'invalid-request' }, 400);
  try {
    return await callback(request, fields);
  } catch {
    return accountRedirect('/account/login', 'request-failed');
  }
}
