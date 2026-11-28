'use client';

import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { db } from '@/lib/db';

type Result<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T };

export function useLocalAnalytics<T>(load: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result<T>>({ state: 'loading' });

  useEffect(() => {
    let deleted = false;
    const subscription = liveQuery(load).subscribe({
      next: (data) => { if (!deleted) setResult({ state: 'ready', data }); },
      error: () => { if (!deleted) setResult({ state: 'error' }); },
    });
    // A remote database deletion can close Dexie before queries are invalidated.
    const onVersionChange = (event: IDBVersionChangeEvent) => {
      if (event.newVersion !== null) return;
      deleted = true;
      subscription.unsubscribe();
      setResult({ state: 'error' });
    };
    db.on('versionchange', onVersionChange);
    return () => {
      subscription.unsubscribe();
      db.on('versionchange').unsubscribe(onVersionChange);
    };
  }, [load, attempt]);

  function retry() {
    setResult({ state: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  return { ...result, retry };
}
