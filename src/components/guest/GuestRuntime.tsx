'use client';

import { useEffect } from 'react';
import { startGuestSession } from '@/lib/guest/guestSession';

export function GuestRuntime() {
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('guest') === '1') {
        startGuestSession();
      }
    } catch {
      // Ignore URL parsing errors
    }

    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-fatal if browser blocks SW registration
      });
    }
  }, []);

  return null;
}
