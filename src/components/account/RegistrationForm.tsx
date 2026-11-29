'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AccountForm } from './AccountForm';
import styles from './account.module.css';

const choices = [
  { value: 'under13', label: 'Under 13' },
  { value: 'teen', label: '13–17' },
  { value: 'adult', label: '18 or older' },
] as const;

const noopSubscribe = (): (() => void) => () => {};

export function RegistrationForm(): ReactNode {
  const [stage, setStage] = useState<'age' | 'account'>('age');
  const [ineligible, setIneligible] = useState(false);
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const ageHeading = useRef<HTMLLegendElement>(null);
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);

  function screenAge(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const category = new FormData(event.currentTarget).get('age_category');
    if (category === 'adult') {
      setStage('account');
      setIneligible(false);
      requestAnimationFrame(() => accountHeading.current?.focus());
    } else {
      setIneligible(true);
    }
  }

  function changeAge(): void {
    setStage('age');
    requestAnimationFrame(() => ageHeading.current?.focus());
  }

  if (stage === 'account') {
    return (
      <div className={styles.form}>
        <h2 ref={accountHeading} tabIndex={-1} className={styles.sectionTitle}>2 of 2 · Invitation and sign-in</h2>
        <AccountForm action="register" label="Send verification email">
          <input type="hidden" name="age_category" value="adult" />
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
        <div className={styles.actions}><button type="button" className="ce-secondary ce-action" onClick={changeAge}>Back to age category</button></div>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={screenAge}>
      <fieldset aria-describedby="age-explanation">
        <legend ref={ageHeading} tabIndex={-1} className={styles.sectionTitle}>1 of 2 · Age eligibility</legend>
        <p id="age-explanation" className={`${styles.description} mb-3 mt-1`}>Choose your age category to check if you can register. CourtEdge uses your answer to determine eligibility.</p>
        {choices.map(({ value, label }) => (
          <label key={value} className={styles.choice}>
            <input type="radio" name="age_category" value={value} required />
            {label}
          </label>
        ))}
      </fieldset>
      {ineligible && <p role="alert" className={styles.notice} data-tone="warning">Account registration is unavailable for this age category. You can continue using CourtEdge in this browser.</p>}
      <noscript><p className={styles.help}>Enable JavaScript to check age eligibility before registering.</p></noscript>
      <div className={styles.actions}><button type="submit" disabled={!ready} className="ce-primary ce-action">Check eligibility</button></div>
    </form>
  );
}
