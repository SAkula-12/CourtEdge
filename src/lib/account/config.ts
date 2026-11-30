import "server-only";

export type AccountConfig = {
  url: string;
  publishableKey: string;
  appOrigin: string;
  mode: "local" | "development";
  googleEnabled: boolean;
  googleRegistrationEnabled: boolean;
  fixtureEnabled: boolean;
};

function origin(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.origin === value && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function isLoopback(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

export function getAccountConfig(): AccountConfig | null {
  const mode = process.env.COURTEDGE_ACCOUNT_MODE;
  const url = origin(process.env.COURTEDGE_SUPABASE_URL);
  const app = origin(process.env.COURTEDGE_APP_ORIGIN);
  const publishableKey = process.env.COURTEDGE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !app || !publishableKey || (mode !== 'local' && mode !== 'development')) return null;
  if (!isLoopback(app) || app.protocol !== 'http:') return null;
  if (mode === "local" && !(url.protocol === "http:" && isLoopback(url) && isLoopback(app) && app.protocol === "http:")) return null;
  if (mode === "development" && url.origin !== "https://twmhqsmzpwdgdlazdolw.supabase.co") return null;
  // Hosted credentials are enabled only after the explicit per-environment release switch.
  if (mode !== "local" && process.env.COURTEDGE_HOSTED_ACCOUNTS_ENABLED !== "true") return null;
  if (mode !== "local" && !publishableKey.startsWith("sb_publishable_")) return null;
  if (publishableKey.startsWith("sb_secret_")) return null;
  return {
    url: url.origin,
    publishableKey,
    appOrigin: app.origin,
    mode,
    googleEnabled: process.env.COURTEDGE_GOOGLE_ENABLED === "true",
    googleRegistrationEnabled: process.env.COURTEDGE_GOOGLE_ENABLED === 'true' &&
      process.env.COURTEDGE_GOOGLE_REGISTRATION_ENABLED === 'true' &&
      process.env.COURTEDGE_ACCOUNT_FIXTURES === 'true',
    fixtureEnabled: process.env.COURTEDGE_ACCOUNT_FIXTURES === 'true',
  };
}

export function hexKey(value: string | undefined): Buffer | null {
  return value && /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, "hex") : null;
}
