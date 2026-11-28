import Link from 'next/link';
import { MatchDetail } from '@/components/data/MatchDetail';
import { isValidMatchId } from '@/lib/analytics/matchId';

export default async function MatchPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  if (!isValidMatchId(matchId)) {
    return (
      <div className="ce-page">
        <h1 className="ce-title">Match not found</h1>
        <p className="ce-muted my-4">This match link is invalid.</p>
        <Link href="/data?tab=history" className="ce-secondary ce-action">Back to match history</Link>
      </div>
    );
  }
  return <MatchDetail key={matchId} matchId={matchId} />;
}
