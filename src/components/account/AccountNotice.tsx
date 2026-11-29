import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './account.module.css';

interface Notice {
  text: string;
  tone: 'success' | 'warning' | 'danger';
}

const messages: Record<string, Notice> = {
  'confirm-email': { text: 'Check your inbox for a verification link if the invitation and email are eligible.', tone: 'success' },
  'recovery-sent': { text: 'If this email belongs to an eligible account, recovery instructions will arrive in its inbox.', tone: 'success' },
  'delivery-failed': { text: 'The verification email could not be sent. Ask whoever issued your invitation for help.', tone: 'danger' },
  'password-saved': { text: 'Your password has been updated.', tone: 'success' },
  'signed-out': { text: 'You have signed out of this session.', tone: 'success' },
  'signed-out-all': { text: 'You have signed out of all sessions.', tone: 'success' },
  'signed-in': { text: 'You are signed in.', tone: 'success' },
  'saved': { text: 'Your changes were saved.', tone: 'success' },
  'cleared': { text: 'Your tennis profile details were removed.', tone: 'success' },
  'code-sent': { text: 'Check your verified email for a temporary deletion code.', tone: 'success' },
  'code-verified': { text: 'Your deletion code was verified.', tone: 'success' },
  'archive-ready': { text: 'Your archive is ready. Follow the instructions sent to your verified email.', tone: 'success' },
  'archive-sent': { text: 'A temporary archive link was sent to your verified email. Save your copy before confirming deletion.', tone: 'success' },
  'export-sent': { text: 'A temporary download link was sent to your verified email.', tone: 'success' },
  'deletion-confirmed': { text: 'Your deletion request was accepted.', tone: 'success' },
  'linked': { text: 'Your Google sign-in was linked.', tone: 'success' },
  'invalid-age': { text: 'This age category is ineligible for development registration.', tone: 'warning' },
  'invalid-code': { text: 'The code could not be verified. Check the latest email and try again.', tone: 'danger' },
  'invalid-recovery': { text: 'This recovery link could not be used. Request a fresh link.', tone: 'danger' },
  'reauthenticate': { text: 'Confirm your password or sign in again before retrying this request.', tone: 'warning' },
  'session-revocation-failed': { text: 'CourtEdge could not confirm that your sessions ended. Sign in again if prompted and use Sign out everywhere in Security.', tone: 'warning' },
  'billing-blocked': { text: 'Deletion is on hold while CourtEdge checks your subscription renewal.', tone: 'warning' },
  'billing-failed': { text: 'Stripe test billing could not be opened. Try again or check your membership status.', tone: 'danger' },
  'billing-returned': { text: 'You returned from Stripe. Membership changes appear after CourtEdge receives confirmation.', tone: 'success' },
  'billing-canceled': { text: 'You left Stripe checkout. You can reopen it here.', tone: 'warning' },
  'request-failed': { text: 'The request could not be completed. Check your details and try again.', tone: 'danger' },
  'unavailable': { text: 'This service is currently unavailable.', tone: 'warning' },
};

export function AccountStatus({ code }: Readonly<{ code?: string | string[] }>): ReactNode {
  const message = typeof code === 'string' && Object.hasOwn(messages, code) ? messages[code] : undefined;
  return message ? <p role={message.tone === 'danger' ? 'alert' : 'status'} className={styles.notice} data-tone={message.tone}>{message.text}</p> : null;
}

export function BrowserProfileLink(): ReactNode {
  return <Link href="/profile" prefetch={false} className={styles.inlineLink}>Back to this browser’s profile</Link>;
}

export function AccountAvailability({ disabled }: Readonly<{ disabled: boolean }>): ReactNode {
  return (
    <section aria-labelledby="account-availability" className={styles.section}>
      <h2 id="account-availability" className={styles.sectionTitle}>Account availability</h2>
      <p className={styles.description}>{disabled
        ? 'Account services are disabled in this environment. GameTime and My Tennis are available with records stored in this browser.'
        : 'Your account could not be loaded. Try again when you have a connection.'}</p>
      <div className={styles.actions}>
        {disabled && process.env.NODE_ENV === 'development' && <Link href="/account/preview" className="ce-secondary ce-action" prefetch={false}>Open interface preview</Link>}
        <BrowserProfileLink />
      </div>
    </section>
  );
}
