'use client';

import Dexie from 'dexie';
import { useEffect, useState } from 'react';
import { accountCacheName } from '@/lib/db';
import { courtLock, lockChannel } from '@/lib/account-cache/courtSession';
import { isUuid } from '@/lib/account-cache/graph';
import { CourtLink } from '@/lib/account-cache/CourtLink';

async function cleanDevice(): Promise<string> {
  const response = await fetch('/api/account/cleanup', { cache: 'no-store' });
  if (!response.ok) return 'No device cleanup request is available.';
  const receipt = await response.json();
  if (!isUuid(receipt?.accountId) || !['deleted', 'signout'].includes(receipt.reason)) throw new Error();
  const name = accountCacheName(receipt.accountId);
  const channel = new BroadcastChannel(lockChannel);
  channel.postMessage(receipt.accountId);
  channel.close();
  const message = await navigator.locks.request(courtLock(receipt.accountId), async () => {
    if (await Dexie.exists(name)) {
      if (receipt.reason === 'signout') {
        const cache = new Dexie(name);
        try {
          await cache.open();
          if ((await cache.table('cacheStatus').get('status'))?.dirty) {
            return 'Signed out. Encrypted changes are saved on this device until you sign in to the same account.';
          }
        } finally { cache.close(); }
      }
      await Dexie.delete(name);
    }
    return 'Private account storage cleared from this browser.';
  });
  if (typeof receipt.receiptId === 'string') {
    await fetch('/api/account/cleanup', { method: 'POST', headers: { 'X-CourtEdge-Cleanup': receipt.receiptId } }).catch(() => undefined);
  }
  return message;
}

let cleaning: Promise<string> | undefined;
export default function AccountCleanupPage() {
  const [message, setMessage] = useState('Securing private account storage…');
  useEffect(() => {
    let mounted = true;
    cleaning ??= cleanDevice();
    void cleaning.then(result => { if (mounted) setMessage(result); }, () => {
      if (mounted) setMessage('Device cleanup could not finish. Close other private court tabs and clear this site’s data on a shared device.');
    });
    return () => { mounted = false; };
  }, []);
  return <section className="ce-page">
    <h1 className="ce-title">Account storage</h1>
    <p role="status" className="ce-muted my-4">{message}</p>
    <CourtLink className="ce-secondary ce-action" href="/account">Return to account</CourtLink>
  </section>;
}
