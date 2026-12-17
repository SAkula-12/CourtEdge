'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check, Copy, Mail, Pencil } from 'lucide-react';
import { useProfileStore } from '@/stores/profileStore';
import { useMatchStore } from '@/stores/matchStore';
import { db } from '@/lib/db';
import { formatDisplayName, hasEligibleAdultAge } from '@/lib/privacy';
import OnboardingWizard from '@/components/profile/OnboardingWizard';
import { UploadBackupButton } from '@/components/guest/UploadBackupButton';
import { TournamentQRCard } from '@/components/guest/TournamentQRCard';

const subscribe = () => () => {};
const LAST_LOCAL_DELETE_KEY = 'courtedge:lastLocalDeleteAt';
const LAST_LOCAL_DELETE_EVENT = 'courtedge-last-local-delete';

function subscribeLastLocalDelete(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(LAST_LOCAL_DELETE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(LAST_LOCAL_DELETE_EVENT, callback);
  };
}

function getLastLocalDeleteSnapshot(): string | null {
  try {
    return localStorage.getItem(LAST_LOCAL_DELETE_KEY);
  } catch {
    return null;
  }
}

function formatDeleteTimestamp(iso: string): string | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(ms);
}

function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 border-t border-[var(--ce-border)] py-3 sm:gap-6">
      <dt className="text-sm text-[var(--ce-text-muted)]">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

function ValueList({ values }: { values?: string[] }) {
  if (!values?.length) return 'Not set';
  return (
    <ul className="space-y-1">
      {values.map((value, index) => <li key={index}>{value}</li>)}
    </ul>
  );
}

export default function ProfilePage() {
  const profile = useProfileStore((s) => s.profile);
  const hasCompletedOnboarding = useProfileStore((s) => s.hasCompletedOnboarding);
  const resetProfile = useProfileStore((s) => s.resetProfile);
  const [showWizard, setShowWizard] = useState(false);
  const [wizardDismissed, setWizardDismissed] = useState(false);
  const [confirmation, setConfirmation] = useState<'reset' | 'delete'>('reset');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [dataStatus, setDataStatus] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const confirmationRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const setupButtonRef = useRef<HTMLButtonElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const confirmationOpenerRef = useRef<HTMLElement | null>(null);
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const hasProfile = mounted && hasCompletedOnboarding && profile !== null;
  const wizardOpen = !isDeleting && (showWizard || (mounted && !hasCompletedOnboarding && !wizardDismissed));
  const adultProfile = hasEligibleAdultAge(profile?.age);
  const savedDeleteIso = useSyncExternalStore(subscribeLastLocalDelete, getLastLocalDeleteSnapshot, () => null);
  const savedDeleteFormatted = savedDeleteIso ? formatDeleteTimestamp(savedDeleteIso) : null;
  const effectiveStatus = dataStatus ?? (savedDeleteFormatted
    ? `Profile and match data deleted from this browser on ${savedDeleteFormatted}.`
    : null);

  function requestConfirmation(action: 'reset' | 'delete') {
    confirmationOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setConfirmation(action);
    confirmationRef.current?.showModal();
    requestAnimationFrame(() => cancelButtonRef.current?.focus());
  }

  function cancelConfirmation() {
    confirmationRef.current?.close();
    requestAnimationFrame(() => {
      if (confirmationOpenerRef.current?.isConnected) {
        confirmationOpenerRef.current.focus();
      }
    });
  }

  async function confirmDataAction() {
    confirmationRef.current?.close();
    setDeleteError(null);
    setDataStatus(null);
    setWizardDismissed(true);
    if (confirmation === 'reset') {
      try {
        resetProfile();
        setDataStatus('Profile reset. Local matches are still available.');
      } catch {
        setDeleteError('The profile reset could not be saved. Try again.');
      }
      requestAnimationFrame(() => setupButtonRef.current?.focus());
      return;
    }

    setIsDeleting(true);
    let matchesDeleted = false;
    let profileDeleted = false;
    try {
      await db.delete();
      matchesDeleted = true;
      useMatchStore.getState().resetMatch();
      useMatchStore.setState({
        unsyncedCount: 0,
        pendingApprovalRequest: null,
        waitingForApproval: null,
        writeError: null,
      });
    } catch {
      // Keep the profile cleanup independent from IndexedDB availability.
    }
    try {
      resetProfile();
    } catch {
      // Zustand updates the in-memory profile before attempting its storage write.
    }
    try {
      localStorage.removeItem('courtedge-profile');
      profileDeleted = true;
    } catch {
      // Report the remaining storage explicitly.
    }
    if (!matchesDeleted || !profileDeleted) {
      setDeleteError('Local deletion could not be confirmed for all records. Close other CourtEdge tabs and try again.');
    } else {
      try {
        await db.open();
        const nowIso = new Date().toISOString();
        try {
          localStorage.setItem(LAST_LOCAL_DELETE_KEY, nowIso);
          window.dispatchEvent(new Event(LAST_LOCAL_DELETE_EVENT));
        } catch {
          // Ignore storage write errors
        }
        const formatted = formatDeleteTimestamp(nowIso) ?? nowIso;
        setDataStatus(`Profile and match data deleted from this browser on ${formatted}.`);
      } catch {
        setDeleteError('Local records were deleted, but match storage could not restart. Reload CourtEdge to try again.');
      }
    }
    setIsDeleting(false);
    requestAnimationFrame(() => deleteButtonRef.current?.focus());
  }

  return (
    <div className="ce-page">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--ce-border)] pb-4">
        <h1 className="ce-title">Player profile</h1>
        {hasProfile && (
          <button ref={editButtonRef} type="button" disabled={isDeleting} onClick={() => setShowWizard(true)} className="ce-secondary inline-flex items-center gap-2 px-4">
            <Pencil size={16} aria-hidden="true" />
            Edit profile
          </button>
        )}
      </header>

      <section aria-label="Tournament Beta status" className="rounded-lg border px-4 py-3 mt-4 mb-2 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--ce-accent)', background: 'var(--ce-surface)' }}>
        <span className="text-sm font-semibold">Tournament Beta &mdash; All Features Free</span>
        <span className="ce-muted text-xs">Scoring, My Tennis analytics, and AI Coach are unlocked with no credit card required.</span>
      </section>

      <div className="my-4">
        <TournamentQRCard />
      </div>

      <section
        id="founder-contact"
        aria-labelledby="founder-contact-title"
        className="my-4 rounded-xl border p-4 sm:p-5 grid gap-3"
        style={{ borderColor: 'var(--ce-border)', background: 'var(--ce-surface)' }}
      >
        <h2 id="founder-contact-title" className="text-lg font-semibold">Love this app?</h2>
        <p className="ce-muted text-sm">
          Have feedback, feature requests, or want CourtEdge at your tournament? Contact the owner, Sathvik Akula, for more info:
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="mailto:akula.sathvik@gmail.com?subject=CourtEdge%20Feedback"
            className="ce-secondary ce-action"
          >
            <Mail size={15} aria-hidden="true" />
            akula.sathvik@gmail.com
          </a>
          <button
            type="button"
            className="ce-secondary ce-action"
            onClick={async () => {
              const email = 'akula.sathvik@gmail.com';
              let copied = false;
              try {
                if (navigator.clipboard?.writeText) {
                  await navigator.clipboard.writeText(email);
                  copied = true;
                }
              } catch {
                // Fall back to execCommand for restricted mobile Safari contexts
              }
              if (!copied) {
                try {
                  const ta = document.createElement('textarea');
                  ta.value = email;
                  ta.setAttribute('readonly', '');
                  ta.style.position = 'fixed';
                  ta.style.opacity = '0';
                  document.body.appendChild(ta);
                  ta.select();
                  copied = document.execCommand('copy');
                  ta.remove();
                } catch {
                  // Ignore copy failure
                }
              }
              if (copied) {
                setEmailCopied(true);
                setTimeout(() => setEmailCopied(false), 2500);
              }
            }}
          >
            {emailCopied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {emailCopied ? 'Copied!' : 'Copy Email'}
          </button>
        </div>
      </section>

      <section aria-labelledby="account-entry" className="ce-home-start">
        <div>
          <h2 id="account-entry">CourtEdge account</h2>
          <p className="ce-muted">Manage your sign-in and private tennis profile. Guest records in this browser stay separate from your account.</p>
        </div>
        <Link href="/account" prefetch={false} className="ce-secondary ce-action">Open account</Link>
      </section>

      {!mounted ? (
        <p role="status" className="ce-muted pt-6 text-sm">Loading local profile…</p>
      ) : (
        <div className="grid min-w-0 gap-x-12 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            {hasProfile ? (
              <>
                <section aria-labelledby="player-details" className="py-6">
                  <h2 id="player-details" className="mb-4 text-lg font-semibold">Player details</h2>
                  <dl>
                    <SettingRow label="Name">{formatDisplayName(profile)}</SettingRow>
                    <SettingRow label="UTR">{profile.utr ?? 'Not set'}</SettingRow>
                    <SettingRow label="Dominant hand">{profile.dominantHand === 'LEFT' ? 'Left' : profile.dominantHand === 'RIGHT' ? 'Right' : 'Not set'}</SettingRow>
                    <SettingRow label="Backhand">{profile.backhandType === 'ONE_HANDED' ? 'One-handed' : profile.backhandType === 'TWO_HANDED' ? 'Two-handed' : 'Not set'}</SettingRow>
                    <SettingRow label="Years playing">{profile.yearsPlaying ?? 'Not set'}</SettingRow>
                    <SettingRow label="Play type">{profile.competitiveStatus === 'COMPETITIVE' ? 'Competitive' : profile.competitiveStatus === 'RECREATIONAL' ? 'Recreational' : 'Not set'}</SettingRow>
                    {adultProfile && <SettingRow label="City and country">{[profile.location?.cityName, profile.location?.country].filter(Boolean).join(', ') || 'Not set'}</SettingRow>}
                  </dl>
                </section>

                <section aria-labelledby="training-focus" className="pb-6">
                  <h2 id="training-focus" className="mb-4 text-lg font-semibold">Training focus</h2>
                  <dl>
                    <SettingRow label="Primary goal">{profile.primaryGoal || 'Not set'}</SettingRow>
                    <SettingRow label="Additional goals"><ValueList values={profile.subGoals} /></SettingRow>
                    <SettingRow label="Areas to improve"><ValueList values={profile.selfIdentifiedWeaknesses} /></SettingRow>
                  </dl>
                </section>
              </>
            ) : (
              <section className="py-6">
                <h2 className="text-lg font-semibold">No profile on this device</h2>
                <p className="ce-muted mt-2 max-w-md text-sm leading-6">Set up a player profile to save your tennis preferences in this browser.</p>
                <button ref={setupButtonRef} type="button" disabled={isDeleting} onClick={() => setShowWizard(true)} className="ce-primary mt-4 px-4">
                  Set up profile
                </button>
              </section>
            )}
          </div>

          <section aria-labelledby="privacy-settings" className="min-w-0 py-6">
            <h2 id="privacy-settings" className="mb-2 text-lg font-semibold">Privacy and data</h2>
            <p className="ce-muted mb-4 text-sm leading-6">Profiles and matches are stored in this browser.</p>
            {hasProfile && (
              <dl>
                <SettingRow label="Profile sharing">Unavailable</SettingRow>
                {!adultProfile && (
                  <>
                    <SettingRow label="Profile type">Junior or age unconfirmed</SettingRow>
                    <SettingRow label="Guardian verification">Unavailable</SettingRow>
                    <SettingRow label="Location and dictation">Disabled</SettingRow>
                  </>
                )}
              </dl>
            )}
            <div className="mt-4 grid gap-4 border-t border-[var(--ce-border)] pt-4">
              {hasProfile && (
                <div>
                  <button type="button" className="ce-secondary px-4" disabled={isDeleting} onClick={() => requestConfirmation('reset')}>Reset profile</button>
                  <p className="ce-muted mt-2 text-sm">Keeps your local matches.</p>
                </div>
              )}
              <div>
                <UploadBackupButton />
                <p className="ce-muted mt-2 text-sm">Import a saved .json or .txt CourtEdge match backup into this browser.</p>
              </div>
              <div>
                <button
                  ref={deleteButtonRef}
                  type="button"
                  className="ce-secondary px-4 !text-[var(--ce-danger)]"
                  disabled={isDeleting}
                  onClick={() => requestConfirmation('delete')}
                >
                  {isDeleting ? 'Deleting local data…' : 'Delete local data'}
                </button>
                <p className="ce-muted mt-2 text-sm">Removes the player profile and all matches from this browser.</p>
              </div>
            </div>
            {deleteError && <p role="alert" className="mt-4 text-sm text-[var(--ce-danger)]">{deleteError}</p>}
            {effectiveStatus && <p role="status" className="mt-4 text-sm text-[var(--ce-success)]">{effectiveStatus}</p>}
          </section>
        </div>
      )}

      <dialog
        ref={confirmationRef}
        aria-labelledby="confirm-data-title"
        aria-describedby="confirm-data-description"
        onCancel={(event) => {
          event.preventDefault();
          cancelConfirmation();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-[var(--ce-border)] bg-[var(--ce-surface)] p-6 text-[var(--ce-text)] backdrop:bg-black/65"
      >
        <h2 id="confirm-data-title" className="text-lg font-semibold">{confirmation === 'reset' ? 'Reset profile?' : 'Delete local data?'}</h2>
        <p id="confirm-data-description" className="ce-muted mt-2 text-sm leading-6">
          {confirmation === 'reset'
            ? 'This removes player settings. Local match history stays in this browser.'
            : 'Close other CourtEdge tabs before continuing. This permanently removes the local profile and matches in this browser.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button ref={cancelButtonRef} type="button" className="ce-secondary px-4" onClick={cancelConfirmation}>Cancel</button>
          <button type="button" className="ce-secondary px-4 !text-[var(--ce-danger)]" onClick={confirmDataAction}>{confirmation === 'reset' ? 'Reset profile' : 'Delete data'}</button>
        </div>
      </dialog>

      {wizardOpen && (
        <OnboardingWizard
          onClose={() => {
            setShowWizard(false);
            setWizardDismissed(true);
            requestAnimationFrame(() => (editButtonRef.current ?? setupButtonRef.current)?.focus());
          }}
          existingProfile={profile}
        />
      )}
    </div>
  );
}
