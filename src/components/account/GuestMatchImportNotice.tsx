'use client';

import { useEffect, useState } from 'react';
import { CourtLink } from '@/lib/account-cache/CourtLink';
import { countCompletedLocalMatches } from '@/lib/guest/matchBackup';
import { MatchExportActions } from '@/components/guest/MatchExportActions';

export function GuestMatchImportNotice() {
  const [guestMatchCount, setGuestMatchCount] = useState(0);

  useEffect(() => {
    let active = true;
    countCompletedLocalMatches()
      .then((count) => { if (active) setGuestMatchCount(count); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  if (guestMatchCount === 0) return null;

  return (
    <aside
      aria-label="Local guest match preserved"
      className="rounded-lg border p-4 grid gap-3 mb-4"
      style={{ borderColor: 'var(--ce-accent)', background: 'var(--ce-surface)' }}
    >
      <div>
        <p className="text-sm font-semibold">
          {guestMatchCount} local guest match{guestMatchCount === 1 ? '' : 'es'} preserved on this device
        </p>
        <p className="ce-muted text-xs mt-1">
          Your guest match is safe in local storage. Download a backup file or open your private court to view and upload saved matches.
        </p>
      </div>
      <MatchExportActions />
      <div className="flex flex-wrap gap-2">
        <CourtLink href="/account/court" className="ce-primary ce-action">
          Open Private Court
        </CourtLink>
      </div>
    </aside>
  );
}
