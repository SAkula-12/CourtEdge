'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import styles from './account.module.css';

interface FormProps {
  action: string;
  children?: ReactNode;
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
}

const buttonClasses = { primary: 'ce-primary', secondary: 'ce-secondary', danger: 'ce-danger-button' };

export function AccountForm({ action, children, label, variant = 'primary' }: Readonly<FormProps>): ReactNode {
  const pending = useRef(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    function restore(event: PageTransitionEvent): void {
      if (event.persisted) {
        pending.current = false;
        setSubmitting(false);
      }
    }

    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>): void {
    if (pending.current) {
      event.preventDefault();
      return;
    }
    pending.current = true;
    setSubmitting(true);
  }

  return (
    <form action={`/api/account/${action}`} method="post" className={styles.form} onSubmit={submit} aria-busy={submitting || undefined}>
      {children}
      <div className={styles.actions}>
        <button type="submit" disabled={submitting} className={`${buttonClasses[variant]} ce-action`}>
          {submitting ? 'Submitting…' : label}
        </button>
      </div>
    </form>
  );
}

interface ConfirmProps extends FormProps {
  title: string;
  description: string;
  openerLabel: string;
}

export function ConfirmAccountAction({ action, children, label, title, description, openerLabel, variant = 'danger' }: Readonly<ConfirmProps>): ReactNode {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();
  const heading = `${id}-title`;
  const explanation = `${id}-description`;

  function open(): void {
    dialog.current?.showModal();
    cancel.current?.focus();
  }

  return (
    <>
      <button ref={opener} type="button" className={`${buttonClasses[variant]} ce-action`} onClick={open}>{openerLabel}</button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={heading} aria-describedby={explanation} onClose={() => opener.current?.focus()}>
        <h3 id={heading} className={styles.sectionTitle}>{title}</h3>
        <p id={explanation} className={styles.description}>{description}</p>
        <div className={styles.actions}>
          <button ref={cancel} type="button" className="ce-secondary ce-action" onClick={() => dialog.current?.close()}>Cancel</button>
          <AccountForm action={action} label={label} variant={variant}>{children}</AccountForm>
        </div>
      </dialog>
    </>
  );
}
