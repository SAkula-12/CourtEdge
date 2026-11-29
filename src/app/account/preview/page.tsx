import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AccountWorkspace } from '@/components/account/AccountWorkspace';
import type { AccountWorkspaceView } from '@/components/account/AccountWorkspace';

const example: AccountWorkspaceView = {
  email: 'player@example.test',
  googleEnabled: false,
  deletionEnabled: false,
  account: { id: 'preview', age_category: 'teen', display_name: 'Sample player', state: 'active' },
  profile: { experience: 'developing', competitive_level: 'club', rating: '', dominant_hand: 'right', backhand: 'two-handed', surface: 'hard', play_frequency: 'weekly', practice_frequency: 'weekly', goals: 'Build a more consistent second serve.' },
  preferences: { scoring_format: 'ad', third_set_format: '10-point-match-tiebreak' },
};

export default async function AccountPreview({ searchParams }: Readonly<{ searchParams: Promise<{ section?: string | string[] }> }>): Promise<ReactNode> {
  if (process.env.NODE_ENV !== 'development') notFound();
  const requestHeaders = await headers();
  const host = requestHeaders.get('host') ?? '';
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) notFound();
  const { section } = await searchParams;
  return <AccountWorkspace view={example} section={section} preview />;
}
