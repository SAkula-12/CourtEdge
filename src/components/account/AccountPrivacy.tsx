import type { ReactNode } from 'react';
import { AccountForm, ConfirmAccountAction } from './AccountForm';
import type { AccountWorkspaceView } from './AccountWorkspace';
import styles from './account.module.css';

export function AccountPrivacy({ view, preview }: Readonly<{ view: AccountWorkspaceView; preview: boolean }>): ReactNode {
  return (
    <>
      <div className={styles.splitSection}>
        <h3>Export match history</h3>
        <p className={styles.description}>Save a portable copy of your account’s match history and performance statistics.</p>
        {!preview && (view.exportAvailable || view.exportEmailEnabled) ? (
          <div className={styles.actions}>
            {view.exportAvailable && <a href="/api/account/privacy/export" download className="ce-secondary ce-action">Download match history</a>}
            {view.exportEmailEnabled && <AccountForm action="privacy/export-email" label="Email a download link" variant="secondary" />}
          </div>
        ) : <p className={styles.help}>Account exports are unavailable in this environment.</p>}
      </div>
      <div className={styles.dangerSection}>
        <h3>Clear tennis profile</h3>
        <p className={`${styles.description} mt-1 mb-3`}>Remove your optional tennis profile details. Your sign-in, match history and account stay available.</p>
        {!preview && <ConfirmAccountAction action="clear-tennis" title="Clear optional tennis details?" description="This removes your saved tennis profile details from your account." openerLabel="Clear tennis profile" label="Clear details" />}
      </div>
      <div className={styles.dangerSection}>
        <h3>Delete account</h3>
        <p className={`${styles.description} mt-1 mb-3`}>Deleting your account ends account access and removes your account profile and match history. You can save a copy first. Guest records in this browser stay separate.</p>
        {view.deletionEnabled && !preview
          ? <DeletionSteps deletion={view.deletion} />
          : <p className={styles.help}>Account deletion is unavailable in this environment.</p>}
      </div>
    </>
  );
}

function DeletionSteps({ deletion }: Readonly<{ deletion?: AccountWorkspaceView['deletion'] }>): ReactNode {
  if (!deletion) {
    return (
      <AccountForm action="privacy/delete-start" label="Send a deletion code" variant="secondary">
        <label className={styles.label}>Current password
          <input className={`ce-field ${styles.control}`} type="password" name="password" autoComplete="current-password" maxLength={128} />
          <span className={styles.help}>If you just signed in with Google, you can leave this blank.</span>
        </label>
      </AccountForm>
    );
  }
  if (deletion.state === 'queued') {
    return <p role="status" className={styles.notice}>Deletion is pending. You will receive a confirmation when it finishes.</p>;
  }
  if (deletion.state === 'code') {
    return (
      <div className={styles.form}>
        <AccountForm action="privacy/delete-code" label="Verify deletion code">
          <input type="hidden" name="request_id" value={deletion.id} />
          <label className={styles.label}>Deletion code
            <input className={`ce-field ${styles.control}`} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8} required />
            <span className={styles.help}>Enter the 8-digit code from your verified email.</span>
          </label>
        </AccountForm>
        {deletion.canResend && <AccountForm action="privacy/delete-resend" label="Send a new code" variant="secondary">
          <input type="hidden" name="request_id" value={deletion.id} />
        </AccountForm>}
      </div>
    );
  }
  const archiveReady = deletion.state === 'archive_ready';
  return (
    <div className={styles.form}>
      {archiveReady
        ? <p className={styles.description}>Save the archive from your email before deleting. You must be signed in to download it.</p>
        : <AccountForm action="privacy/delete-confirm" label="Email an archive link" variant="secondary">
          <input type="hidden" name="request_id" value={deletion.id} />
          <input type="hidden" name="export" value="prepare" />
        </AccountForm>}
      <div className={styles.actions}>
        <ConfirmAccountAction
          action="privacy/delete-confirm"
          title="Permanently delete this account?"
          description="You will lose access to this account and its tennis records. You can cancel now to keep the account."
          openerLabel={archiveReady ? 'Delete account' : 'Delete without an export'}
          label="Confirm account deletion"
        >
          <input type="hidden" name="request_id" value={deletion.id} />
          <input type="hidden" name="confirm" value="delete" />
          <input type="hidden" name="export" value={archiveReady ? 'ready' : 'skip'} />
        </ConfirmAccountAction>
      </div>
    </div>
  );
}
