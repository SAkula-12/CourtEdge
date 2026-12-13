import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountForm } from './AccountForm';
import { AccountAvailability, AccountStatus, BrowserProfileLink } from './AccountNotice';
import { RegistrationForm } from './RegistrationForm';
import { GuestEntryButton } from '@/components/guest/GuestEntryButton';
import styles from './account.module.css';

export const authModes = ['login', 'register', 'recover', 'password'] as const;
export type AuthMode = (typeof authModes)[number];

interface AuthView {
  state: 'disabled' | 'signed-out' | 'pending' | 'active' | 'unavailable';
  googleEnabled: boolean;
  registrationEnabled: boolean;
  googleRegistrationEnabled?: boolean;
  canRequestRecovery?: boolean;
  recoveryEnabled?: boolean;
}

const titles: Record<AuthMode, string> = {
  login: 'Sign in',
  register: 'Create your account',
  recover: 'Reset your password',
  password: 'Choose a new password',
};

export function AuthenticationScreen({ mode, view, status }: Readonly<{ mode: AuthMode; view: AuthView; status?: string | string[] }>): ReactNode {
  return (
    <div className={`ce-page ${styles.auth}`}>
      <header className={styles.header}>
        <h1 className="ce-title">{titles[mode]}</h1>
        {mode === 'register' && <p className={styles.subtitle}>Registration is by invitation during development.</p>}
        {mode === 'recover' && <p className={styles.subtitle}>Enter the email address on your CourtEdge account.</p>}
      </header>
      <AccountStatus code={status} />
      {view.state === 'disabled' || view.state === 'unavailable'
        ? <>
            <AccountAvailability disabled={view.state === 'disabled'} />
            <div className="mt-4"><GuestEntryButton /></div>
          </>
        : <AuthContent mode={mode} view={view} />}
    </div>
  );
}

function AuthContent({ mode, view }: Readonly<{ mode: AuthMode; view: AuthView }>): ReactNode {
  const canRegister = view.registrationEnabled || view.googleRegistrationEnabled === true;
  if (mode === 'register' && !canRegister) {
    return <><p className={styles.description}>Registrations are closed in this environment.</p><Link href="/account/login" className={styles.inlineLink}>Back to sign in</Link></>;
  }
  if (mode === 'recover' && !view.canRequestRecovery) {
    return <><p className={styles.description}>Password recovery is unavailable in this environment.</p><Link href="/account/login" className={styles.inlineLink}>Back to sign in</Link></>;
  }
  if (mode === 'password' && !view.recoveryEnabled) {
    return <><p className={styles.description}>Open the recovery link from your inbox to choose a new password.</p><Link href={view.canRequestRecovery ? '/account/recover' : '/account/login'} className={styles.inlineLink}>{view.canRequestRecovery ? 'Request a fresh link' : 'Back to sign in'}</Link></>;
  }
  const actions = { login: 'Sign in', recover: 'Send recovery email', password: 'Update password' };
  return (
    <div className={styles.form}>
      {mode === 'register' ? <RegistrationForm emailEnabled={view.registrationEnabled} googleEnabled={view.googleRegistrationEnabled === true} /> : (
        <AccountForm action={mode} label={actions[mode]}>
          {mode !== 'password' && (
            <label className={styles.label}>Email
              <input className={`ce-field ${styles.control}`} name="email" type="email" autoComplete="email" maxLength={254} required />
            </label>
          )}
          {mode !== 'recover' && (
            <label className={styles.label}>{mode === 'password' ? 'New password' : 'Password'}
              <input className={`ce-field ${styles.control}`} name="password" type="password" autoComplete={mode === 'password' ? 'new-password' : 'current-password'} minLength={mode === 'password' ? 12 : undefined} maxLength={128} required />
              {mode === 'password' && <span className={styles.help}>Use at least 12 characters.</span>}
            </label>
          )}
        </AccountForm>
      )}
      {mode === 'login' && view.googleEnabled && (
        <AccountForm action="google" label="Continue with Google" variant="secondary" />
      )}
      <div className={styles.actions}>
        <GuestEntryButton />
        {mode === 'login' && view.canRequestRecovery && <Link href="/account/recover" prefetch={false} className={styles.inlineLink}>Forgot password?</Link>}
        {mode === 'login' && canRegister && <Link href="/account/register" prefetch={false} className={styles.inlineLink}>Use an invitation</Link>}
        {mode !== 'login' && <Link href="/account/login" prefetch={false} className={styles.inlineLink}>Back to sign in</Link>}
        <BrowserProfileLink />
      </div>
    </div>
  );
}
