import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountForm } from '@/components/account/AccountForm';
import { AccountAvailability, AccountStatus, BrowserProfileLink } from '@/components/account/AccountNotice';
import { AccountWorkspace } from '@/components/account/AccountWorkspace';
import { getAccountView } from '@/lib/account/session';
import styles from '@/components/account/account.module.css';

interface AccountPageProps {
  searchParams: Promise<{ section?: string | string[]; status?: string | string[] }>;
}

export default async function AccountPage({ searchParams }: Readonly<AccountPageProps>): Promise<ReactNode> {
  const { section, status } = await searchParams;
  const view = await getAccountView(section === 'membership');
  if (view.state === 'active' && view.account?.state === 'active') return <AccountWorkspace view={view} section={section} status={status} />;
  return (
    <div className={`ce-page ${styles.page}`}>
      <header className={styles.header}>
        <h1 className="ce-title">CourtEdge account</h1>
        {view.state === 'signed-out' && <p className={styles.subtitle}>Sign in to manage your private tennis account.</p>}
      </header>
      <AccountStatus code={status} />
      {view.state === 'signed-out' && (
        <div className={styles.actions}>
          <Link href="/account/login" prefetch={false} className="ce-primary ce-action">Sign in</Link>
          {(view.registrationEnabled || view.googleRegistrationEnabled) && <Link href="/account/register" prefetch={false} className="ce-secondary ce-action">Use an invitation</Link>}
          <BrowserProfileLink />
        </div>
      )}
      {view.state === 'pending' && (
        <section aria-labelledby="pending-account" className={styles.section}>
          <h2 id="pending-account" className={styles.sectionTitle}>Account access pending</h2>
          <p className={styles.description}>Account access requires a verified email and an approved invitation. Check your verification email if you recently registered.</p>
          <div className={styles.actions}><AccountForm action="signout" label="Sign out" variant="secondary" /><BrowserProfileLink /></div>
        </section>
      )}
      {view.state === 'active' && view.account?.state === 'deleting' ? (
        <section aria-labelledby="deleting-account" className={styles.section}>
          <h2 id="deleting-account" className={styles.sectionTitle}>Account deletion pending</h2>
          <p className={styles.description}>Account access is restricted while your deletion request is processed. CourtEdge will email you when it finishes.</p>
          <div className={styles.actions}><AccountForm action="signout" label="Sign out" variant="secondary" /><BrowserProfileLink /></div>
        </section>
      ) : (view.state === 'disabled' || view.state === 'unavailable' || view.state === 'active') && <AccountAvailability disabled={view.state === 'disabled'} />}
    </div>
  );
}
