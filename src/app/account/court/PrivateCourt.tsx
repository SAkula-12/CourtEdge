'use client';

import { useEffect, useRef, useState } from 'react';
import GameTime from '@/app/gametime/page';
import { MatchDetail } from '@/components/data/MatchDetail';
import { TennisWorkspace } from '@/components/data/TennisWorkspace';
import { initialCourt, startCourt } from '@/lib/account-cache/courtSession';
import { CourtLink } from '@/lib/account-cache/CourtLink';

export function PrivateCourt({ history, matchId }: { history?: boolean; matchId?: string }) {
  const [state, setState] = useState(initialCourt);
  const control = useRef<ReturnType<typeof startCourt> | null>(null);
  useEffect(() => {
    const session = startCourt(setState);
    control.current = session;
    return () => { session.close(); control.current = null; };
  }, []);
  return <>
    <section className="ce-page pb-1" aria-label="Account synchronization">
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="ce-muted text-sm">{state.message}</p>
        {state.ready && <button disabled={state.busy} className="ce-secondary ce-action" onClick={() => void control.current?.sync()}>Sync now</button>}
        <CourtLink href="/account" className="ce-secondary ce-action">Account settings</CourtLink>
      </div>
      {state.unresolved.map(id => <fieldset key={id} className="mt-3">
        <legend>Both devices changed match {id.slice(0,8)}. Choose the version to keep.</legend>
        {[false,true].map(useCloud => <button key={String(useCloud)} disabled={state.busy}
          className="ce-secondary ce-action mr-2" onClick={() => void control.current?.sync({ id, useCloud })}>
          {useCloud ? 'Keep cloud version' : 'Keep this device’s version'}
        </button>)}
      </fieldset>)}
    </section>
    {state.ready && (matchId ? <MatchDetail matchId={matchId} /> : history ? <TennisWorkspace /> : <GameTime />)}
  </>;
}
