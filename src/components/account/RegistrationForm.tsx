import type { ReactNode } from 'react';
import { AccountForm } from './AccountForm';
import styles from './account.module.css';

export function RegistrationForm(): ReactNode {
  return (
    <AccountForm action="register" label="Send verification email">
      <label className={styles.label}>Invitation code
        <input className={`ce-field ${styles.control}`} name="invite_code" autoComplete="off" maxLength={128} required />
      </label>
      <label className={styles.label}>Email
        <input className={`ce-field ${styles.control}`} type="email" name="email" autoComplete="email" maxLength={254} required />
        <span className={styles.help}>Enter the email address associated with your invitation.</span>
      </label>
      <label className={styles.label}>Password
        <input className={`ce-field ${styles.control}`} type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required />
        <span className={styles.help}>Use at least 12 characters.</span>
      </label>
    </AccountForm>
  );
}
