import 'server-only';

/** Local capture only. Mailpit must have SMTP forwarding and message release disabled. */
export function fixtureMailConfigured(): boolean {
  return Boolean(mailpitUrl());
}

function mailpitUrl(): URL | null {
  try {
    const url = new URL(process.env.COURTEDGE_MAILPIT_URL ?? '');
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
        || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return new URL('/api/v1/send', url);
  } catch {
    return null;
  }
}

export function isFixtureEmail(value: string): boolean {
  return /^[a-z0-9][a-z0-9._+-]{0,63}@(?:[a-z0-9-]+\.)*example\.test$/i.test(value);
}

export async function sendFixtureMail(to: string, subject: string, text: string): Promise<boolean> {
  const endpoint = mailpitUrl();
  if (!endpoint || !isFixtureEmail(to) || /[\r\n]/.test(subject) || subject.length > 160) {
    return false;
  }
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      From: { Email: 'accounts@example.test', Name: 'CourtEdge development' },
      To: [{ Email: to }],
      Subject: subject,
      Text: text,
    }),
  }).catch(() => null);
  return response?.ok === true;
}
