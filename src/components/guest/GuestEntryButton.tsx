'use client';

import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { startGuestSession } from '@/lib/guest/guestSession';

export function GuestEntryButton({ label = 'Try as Guest (No Sign-Up)', href = '/gametime' }: { label?: string; href?: string }) {
  const router = useRouter();

  return (
    <button
      type="button"
      className="ce-secondary ce-action"
      onClick={() => {
        startGuestSession();
        router.push(href);
      }}
    >
      <Play size={15} aria-hidden="true" />
      {label}
    </button>
  );
}
