import type { ReactNode } from 'react';
import { AccountForm } from './AccountForm';
import styles from './account.module.css';

interface RegistrationProps {
  emailEnabled: boolean;
  googleEnabled: boolean;
}

export function RegistrationForm({ emailEnabled, googleEnabled }: Readonly<RegistrationProps>): ReactNode {
  return (
    <>
      {emailEnabled && (
        <section className={styles.form} aria-labelledby="register-email-heading">
          <h2 id="register-email-heading" className={styles.sectionTitle}>Register with email</h2>
          <AccountForm action="register" label="Send verification email">
            <InvitationFields method="email" />
            <label className={styles.label}>Password
              <input className={`ce-field ${styles.control}`} type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required />
              <span className={styles.help}>Use at least 12 characters.</span>
            </label>
          </AccountForm>
        </section>
      )}
      {googleEnabled && (
        <section className={`${styles.form} ${emailEnabled ? styles.registrationDivider : ''}`} aria-labelledby="register-google-heading">
          <h2 id="register-google-heading" className={styles.sectionTitle}>Register with Google</h2>
          <AccountForm action="google-register" label="Continue with Google" variant={emailEnabled ? 'secondary' : 'primary'}>
            <InvitationFields method="google" />
          </AccountForm>
        </section>
      )}
    </>
  );
}

function InvitationFields({ method }: Readonly<{ method: 'email' | 'google' }>): ReactNode {
  const emailId = `register-${method}-email`;
  const helpId = `${emailId}-help`;
  return (
    <>
      <label className={styles.label}>Invitation code
        <input className={`ce-field ${styles.control}`} name="invite_code" autoComplete="off" maxLength={128} required />
      </label>
      <div className={styles.label}>
        <label htmlFor={emailId}>{method === 'google' ? 'Google account email' : 'Email'}</label>
        <input id={emailId} aria-describedby={helpId} className={`ce-field ${styles.control}`} type="email" name="email" autoComplete="email" maxLength={254} required />
        <span id={helpId} className={styles.help}>{method === 'google'
          ? 'Enter the email address on your invitation and select the same account in Google.'
          : 'Enter the email address on your invitation.'}</span>
      </div>
    </>
  );
}
