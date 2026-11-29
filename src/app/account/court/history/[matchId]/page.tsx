import { notFound } from 'next/navigation';
import { isUuid } from '@/lib/account-cache/graph';
import { PrivateCourt } from '../../PrivateCourt';

export default async function CourtMatchPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  if (!isUuid(matchId)) notFound();
  return <PrivateCourt matchId={matchId} />;
}
