import { CreditCard, Settings2, Shield, SlidersHorizontal, Target, UserRound } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountForm, ConfirmAccountAction } from './AccountForm';
import { AccountStatus, BrowserProfileLink } from './AccountNotice';
import { AccountPrivacy } from './AccountPrivacy';
import { GuestMatchImportNotice } from './GuestMatchImportNotice';
import styles from './account.module.css';

const sections = [
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'tennis', label: 'Tennis profile', icon: Target },
  { id: 'membership', label: 'Membership & billing', icon: CreditCard },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
  { id: 'privacy', label: 'Privacy & data', icon: Settings2 },
] as const;

type Section = (typeof sections)[number]['id'];

interface BillingPlan {
  id: string;
  label: string;
  amount: number;
  currency: string;
  interval: string;
  intervalCount: number;
}

export interface AccountWorkspaceView {
  email?: string;
  googleEnabled: boolean;
  googleLinked?: boolean;
  billingEnabled?: boolean;
  billingPlans?: BillingPlan[];
  hasBillingCustomer?: boolean;
  exportAvailable?: boolean;
  exportEmailEnabled?: boolean;
  deletionEnabled: boolean;
  account?: { id: string; display_name: string | null; state: 'active' | 'deleting' | 'suspended' };
  profile?: object | null;
  preferences?: object | null;
  membership?: { status: string; plan_label: string | null; renewal_at: string | null; cancel_at_period_end: boolean } | null;
  entitlements?: { feature: string; valid_until: string; usage_limit: number | null }[];
  deletion?: { id: string; state: 'code' | 'verified' | 'archive_ready' | 'queued'; canResend: boolean } | null;
}

interface WorkspaceProps {
  view: AccountWorkspaceView;
  section?: string | string[];
  status?: string | string[];
  preview?: boolean;
}

const tennisOptions = [
  { name: 'experience', label: 'Playing experience', choices: [['beginner', 'Just starting'], ['developing', 'Developing'], ['experienced', 'Experienced']] },
  { name: 'competitive_level', label: 'Competitive level', choices: [['recreational', 'Recreational'], ['club', 'Club or league'], ['school', 'School'], ['tournament', 'Tournament']] },
  { name: 'dominant_hand', label: 'Dominant hand', choices: [['right', 'Right'], ['left', 'Left'], ['both', 'Both']] },
  { name: 'backhand', label: 'Backhand', choices: [['one-handed', 'One-handed'], ['two-handed', 'Two-handed']] },
  { name: 'surface', label: 'Preferred surface', choices: [['hard', 'Hard'], ['clay', 'Clay'], ['grass', 'Grass'], ['other', 'Other']] },
  { name: 'play_frequency', label: 'Playing frequency', choices: [['occasional', 'Occasionally'], ['weekly', 'Weekly'], ['several', 'Several times a week']] },
  { name: 'practice_frequency', label: 'Practice frequency', choices: [['occasional', 'Occasionally'], ['weekly', 'Weekly'], ['several', 'Several times a week']] },
] as const;

const preferenceOptions = [
  { name: 'scoring_format', label: 'Game scoring', choices: [['ad', 'Advantage'], ['no-ad', 'No-ad']] },
  { name: 'third_set_format', label: 'Deciding set', choices: [['full-set', 'Full set'], ['10-point-match-tiebreak', '10-point match tiebreak']] },
] as const;

const membershipStates: Readonly<Record<string, string>> = {
  active: 'Active', trialing: 'Trial', past_due: 'Past due', unpaid: 'Unpaid', paused: 'Paused',
  canceled: 'Cancelled', cancelled: 'Cancelled', incomplete: 'Incomplete', incomplete_expired: 'Expired',
  reconciliation_required: 'Billing needs review',
};

function textValue(record: object | null | undefined, name: string): string {
  if (!record || !Object.hasOwn(record, name)) return '';
  const value = (record as Record<string, unknown>)[name];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function Row({ label, children }: Readonly<{ label: string; children: ReactNode }>): ReactNode {
  return <div className={styles.row}><dt>{label}</dt><dd>{children}</dd></div>;
}

function Panel({ title, description, children }: Readonly<{ title: string; description?: string; children: ReactNode }>): ReactNode {
  return (
    <section id="account-settings-content" aria-labelledby="settings-title" className={styles.section}>
      <h2 id="settings-title" className={styles.sectionTitle}>{title}</h2>
      {description && <p className={styles.description}>{description}</p>}
      {children}
    </section>
  );
}

export function AccountWorkspace({ view, section, status, preview = false }: Readonly<WorkspaceProps>): ReactNode {
  const active: Section = sections.find((item) => item.id === section)?.id ?? 'account';
  const base = preview ? '/account/preview' : '/account';
  const onboarding = !preview && !!view.account && !view.account.display_name;

  return (
    <div className={`ce-page ${styles.page}`}>
      <header className={styles.header}>
        <h1 className="ce-title">CourtEdge account</h1>
        <p className={styles.subtitle}>{onboarding ? 'Create your private account profile.' : 'Manage your identity, tennis profile and account settings.'}</p>
      </header>
      {preview && <p className={styles.notice} data-tone="warning"><strong>Interface preview.</strong> Example data only. Sign-in, payments and account changes are disabled.</p>}
      {!preview && !onboarding && <GuestMatchImportNotice />}
      <AccountStatus code={status} />
      {onboarding ? <AccountOverview view={view} preview={false} onboarding /> : (
        <div className={styles.workspace}>
          <nav aria-label="Account settings" className={styles.navigation}>
            {sections.map(({ id, label, icon: Icon }) => (
              <Link key={id} href={id === 'account' ? base : `${base}?section=${id}`} prefetch={false} aria-current={active === id ? 'page' : undefined}>
                <Icon aria-hidden="true" />{label}
              </Link>
            ))}
          </nav>
          {active === 'account' && <AccountOverview view={view} preview={preview} onboarding={false} />}
          {active === 'tennis' && <TennisProfile data={view.profile} preview={preview} />}
          {active === 'membership' && <Membership view={view} preview={preview} />}
          {active === 'security' && <Security googleEnabled={view.googleEnabled} googleLinked={view.googleLinked === true} preview={preview} />}
          {active === 'preferences' && <Preferences data={view.preferences} preview={preview} />}
          {active === 'privacy' && <Panel title="Privacy & data" description="Your account and tennis records are private."><AccountPrivacy view={view} preview={preview} /></Panel>}
        </div>
      )}
    </div>
  );
}

function AccountOverview({ view, preview, onboarding }: Readonly<{ view: AccountWorkspaceView; preview: boolean; onboarding: boolean }>): ReactNode {
  return (
    <Panel title={onboarding ? 'Required · Display name' : 'Account information'} description={onboarding ? 'Choose a display name to continue. You can use an alias and add tennis details later.' : 'These details are visible to you in your account.'}>
      {!onboarding && (
        <dl className={styles.panel}>
          <Row label="Email">{view.email ?? 'Unavailable'}</Row>
          <Row label="Identity status">{preview ? 'Example identity' : 'Email verified'}</Row>
          <Row label="Account status">{preview ? 'Preview only' : 'Active'}</Row>
          <Row label="Display name">{view.account?.display_name ?? 'None set'}</Row>
        </dl>
      )}
      {!preview && (
        <div className={onboarding ? undefined : styles.splitSection}>
          <AccountForm action="profile" label={onboarding ? 'Save and continue' : 'Save display name'}>
            <input type="hidden" name="scope" value="account" />
            <label className={styles.label}>Display name
              <input name="display_name" className={`ce-field ${styles.control}`} maxLength={60} defaultValue={view.account?.display_name ?? ''} autoComplete="nickname" required />
            </label>
          </AccountForm>
        </div>
      )}
      {!onboarding && !preview && (
        <div className={styles.splitSection}>
          <h3>Account scoring</h3>
          <p className={styles.description}>Match scores and notes sync to your private account. Avoid including names or personal details in notes. Guest records in this browser stay separate.</p>
          <div className={styles.actions}>
            {/* Use a fresh document to initialize the account-scoped browser workspace. */}
            {/* eslint-disable @next/next/no-html-link-for-pages */}
            <a href="/account/court" className="ce-primary ce-action">Open account GameTime</a>
            <a href="/account/court/history" className="ce-secondary ce-action">Open account My Tennis</a>
            {/* eslint-enable @next/next/no-html-link-for-pages */}
          </div>
        </div>
      )}
      <div className={styles.splitSection}><BrowserProfileLink /></div>
    </Panel>
  );
}

function TennisProfile({ data, preview }: Readonly<{ data?: object | null; preview: boolean }>): ReactNode {
  return (
    <Panel title="Tennis profile" description="Every field is optional. Only add information you want to keep in your private account.">
      {preview ? (
        <dl className={styles.panel}>
          {tennisOptions.map(({ name, label, choices }) => <Row key={name} label={label}>{choices.find(([value]) => value === textValue(data, name))?.[1] ?? 'None set'}</Row>)}
          <Row label="Rating">{textValue(data, 'rating') || 'None set'}</Row>
          <Row label="Training goals">{textValue(data, 'goals') || 'None set'}</Row>
          <Row label="Areas to improve">{textValue(data, 'improvement') || 'None set'}</Row>
        </dl>
      ) : (
        <AccountForm action="profile" label="Save tennis profile">
          <input type="hidden" name="scope" value="tennis" />
          <div className={styles.formGroup}>
            {tennisOptions.map(({ name, label, choices }) => (
              <label key={name} className={styles.label}>{label}
                <select className={`ce-field ${styles.control}`} name={name} defaultValue={textValue(data, name)}>
                  <option value="">Leave blank</option>
                  {choices.map(([value, option]) => <option key={value} value={value}>{option}</option>)}
                </select>
              </label>
            ))}
            <label className={styles.label}>Rating
              <input className={`ce-field ${styles.control}`} name="rating" maxLength={32} defaultValue={textValue(data, 'rating')} />
              <span className={styles.help}>Include the rating system, such as UTR.</span>
            </label>
            <label className={styles.label}>Training goals
              <textarea className={`ce-field ${styles.control}`} name="goals" maxLength={300} defaultValue={textValue(data, 'goals')} />
            </label>
            <label className={styles.label}>Areas to improve
              <textarea className={`ce-field ${styles.control}`} name="improvement" maxLength={300} defaultValue={textValue(data, 'improvement')} />
            </label>
          </div>
        </AccountForm>
      )}
    </Panel>
  );
}

function Membership({ view, preview }: Readonly<{ view: AccountWorkspaceView; preview: boolean }>): ReactNode {
  const { membership: data, entitlements, billingPlans, hasBillingCustomer } = view;
  const billingEnabled = !preview && view.billingEnabled === true;
  const canCheckout = data === null || data?.status === 'canceled' || data?.status === 'incomplete_expired';
  const status = data === undefined ? 'Membership unavailable' : data === null ? 'No subscription' : Object.hasOwn(membershipStates, data.status) ? membershipStates[data.status] : 'Status unavailable';
  const renewal = data?.renewal_at ? new Date(data.renewal_at) : null;
  const renewalLabel = renewal && Number.isFinite(renewal.getTime()) ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(renewal) : null;

  return (
    <Panel title="Membership & billing" description="Membership information comes from your account.">
      <dl className={styles.panel}>
        <Row label="Subscription status">{status}</Row>
        {data?.plan_label && <Row label="Plan">{data.plan_label}</Row>}
        {renewalLabel && <Row label={data?.cancel_at_period_end ? 'Access ends' : 'Renewal date'}>{renewalLabel}</Row>}
      </dl>
      {data?.status === 'reconciliation_required' && (
        <p className={styles.description}>Billing could not be reconciled. No membership features are available until it is reviewed.</p>
      )}
      {entitlements !== undefined && (
        <div className={styles.splitSection}>
          <h3>Available features</h3>
          {entitlements.length > 0 ? (
            <dl className={styles.panel}>{entitlements.map(({ feature, usage_limit }) => <Row key={feature} label={feature}>{usage_limit === null ? 'Available' : `Usage limit ${usage_limit}`}</Row>)}</dl>
          ) : <p className={styles.description}>No membership features are assigned to this account.</p>}
        </div>
      )}
      <div className={styles.splitSection}>
        <div
          className="rounded-lg border p-3.5 mb-3"
          style={{ borderColor: 'var(--ce-accent)', background: 'var(--ce-surface-raised)' }}
        >
          <p className="text-sm font-semibold">Tournament Beta &mdash; All Features Free</p>
          <p className="ce-muted text-xs mt-1">
            All match scoring, My Tennis analytics, and AI Coach features are free during Tournament Beta. No credit card or subscription is required.
          </p>
        </div>
        <h3>Plans and billing</h3>
        {billingEnabled ? (
          <details className="mt-2">
            <summary className="text-xs ce-muted cursor-pointer">Developer sandbox controls (test mode only)</summary>
            <div className="mt-3 grid gap-3">
              <p className={styles.description}>Stripe test mode is enabled. Use test payment details. No money will be charged.</p>
              {billingPlans && billingPlans.length > 0 && (
                <ul className={styles.planList} aria-label="Available test plans">
                  {billingPlans.map((plan) => (
                    <li className={styles.plan} key={plan.id}>
                      <div>
                        <h4>{plan.label}</h4>
                        <span className={styles.description}>{new Intl.NumberFormat('en-US', { style: 'currency', currency: plan.currency }).format(plan.amount)} every {plan.intervalCount === 1 ? plan.interval : `${plan.intervalCount} ${plan.interval}s`}</span>
                      </div>
                      {canCheckout && (
                        <AccountForm action="billing/checkout" label={`Choose ${plan.label}`}>
                          <input type="hidden" name="price_id" value={plan.id} />
                        </AccountForm>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {hasBillingCustomer && (
                <>
                  <p className={styles.description}>Use the Stripe billing portal to change or cancel your test subscription, view invoices or update test payment details.</p>
                  <AccountForm action="billing/portal" label="Open Stripe test billing portal" variant="secondary" />
                </>
              )}
            </div>
          </details>
        ) : <p className={styles.description}>Paid billing is disabled during Tournament Beta.</p>}
      </div>
    </Panel>
  );
}

function Security({ googleEnabled, googleLinked, preview }: Readonly<{ googleEnabled: boolean; googleLinked: boolean; preview: boolean }>): ReactNode {
  return (
    <Panel title="Security" description="Manage your sign-in methods and sessions.">
      <div className={styles.splitSection}>
        <h3>Sign-in methods</h3>
        {googleLinked ? <p className={styles.description}>Your Google identity is linked to this account.</p> : googleEnabled && !preview ? (
          <>
            <p className={styles.description}>Use your current password to confirm it’s you before linking Google.</p>
            <AccountForm action="google-link" label="Link Google" variant="secondary">
              <label className={styles.label}>Current password
                <input type="password" className={`ce-field ${styles.control}`} name="password" autoComplete="current-password" maxLength={128} required />
              </label>
            </AccountForm>
          </>
        ) : <p className={styles.description}>Google account linking is unavailable here.</p>}
      </div>
      <div className={styles.splitSection}>
        <h3>Sessions</h3>
        <p className={styles.description}>Sign out when you finish using a shared device. Use sign out everywhere if you lose access to a device.</p>
        {!preview && (
          <div className={styles.actions}>
            <AccountForm action="signout" label="Sign out" variant="secondary" />
            <ConfirmAccountAction action="signout-all" title="Sign out everywhere?" description="You will need to sign in again on this and other devices." openerLabel="Sign out everywhere" label="Sign out everywhere" variant="secondary" />
          </div>
        )}
      </div>
    </Panel>
  );
}

function Preferences({ data, preview }: Readonly<{ data?: object | null; preview: boolean }>): ReactNode {
  return (
    <Panel title="Preferences" description="Keep your preferred rules on your account. Check the match setup before scoring.">
      {preview ? (
        <dl className={styles.panel}>{preferenceOptions.map(({ name, label, choices }) => (
          <Row key={name} label={label}>{choices.find(([value]) => value === textValue(data, name))?.[1] ?? 'Use match defaults'}</Row>
        ))}</dl>
      ) : (
        <AccountForm action="preferences" label="Save preferences">
          <div className={styles.formGroup}>
            {preferenceOptions.map(({ name, label, choices }) => (
              <label key={name} className={styles.label}>{label}
                <select className={`ce-field ${styles.control}`} name={name} defaultValue={textValue(data, name)}>
                  <option value="">Use match defaults</option>
                  {choices.map(([value, option]) => <option key={value} value={value}>{option}</option>)}
                </select>
              </label>
            ))}
          </div>
        </AccountForm>
      )}
    </Panel>
  );
}
