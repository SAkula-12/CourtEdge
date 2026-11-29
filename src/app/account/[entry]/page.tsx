import { notFound, redirect } from 'next/navigation';
import { AuthenticationScreen } from '@/components/account/AuthenticationScreen';
import { getAccountView } from '@/lib/account/session';
import type { AuthMode } from '@/components/account/AuthenticationScreen';
import type { ReactNode } from 'react';

interface EntryProps {
  params: Promise<{ entry: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}

function isAuthMode(entry: string): entry is AuthMode {
  return entry === 'login' || entry === 'register' || entry === 'recover' || entry === 'password';
}

export default async function AccountEntry({ params, searchParams }: Readonly<EntryProps>): Promise<ReactNode> {
  const [{ entry }, { status }] = await Promise.all([params, searchParams]);
  if (!isAuthMode(entry)) notFound();

  const view = await getAccountView();
  if ((view.state === 'active' || view.state === 'pending') && entry !== 'password') redirect('/account');
  return <AuthenticationScreen mode={entry} view={view} status={status} />;
}
