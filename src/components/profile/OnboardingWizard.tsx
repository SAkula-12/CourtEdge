'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useProfileStore } from '@/stores/profileStore';
import type { PlayerProfile, LocationData } from '@/models/types';
import { hasEligibleAdultAge } from '@/lib/privacy';
import GlobalCitySearch from '@/components/profile/GlobalCitySearch';

const PRIMARY_GOALS = [
  'Reach Target UTR',
  'Make School Team',
  'Prepare for College Tennis',
  'Improve Competitive Results',
];

const SUB_GOALS = [
  'Improve Second Serve',
  'Reduce Unforced Errors',
  'Better Backhand Positioning',
  'Compete More Frequently',
  'Improve Net Play',
  'Better Mental Toughness',
  'Serve Consistency',
  'Return of Serve',
];

const WEAKNESSES = [
  'High Backhand Balls',
  'Second Serve Under Pressure',
  'Volley Technique',
  'Net Approaches',
  'Overhead Smash',
  'Drop Shot Defense',
  'Tiebreak Composure',
  'First Serve Percentage',
];

const STEPS = ['Player details', 'Tennis background', 'Goals', 'Areas to improve'];

function Choice({ label, selected, onClick }: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={selected
        ? 'ce-secondary inline-flex max-w-full items-center gap-2 px-3 !border-[var(--ce-accent)] !bg-[var(--ce-surface-raised)] text-left'
        : 'ce-secondary max-w-full px-3 text-left'}
    >
      {selected && <Check size={15} className="shrink-0" aria-hidden="true" />}
      <span className="min-w-0 break-words">{label}</span>
    </button>
  );
}

const labelClass = 'grid min-w-0 content-start gap-2 text-sm font-medium';

function InputLabel({ text, optional }: { text: string; optional?: boolean }) {
  return <span>{text}{optional && <span className="ce-muted font-normal"> (optional)</span>}</span>;
}

function toggleValue(value: string, values: string[]) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

interface OnboardingWizardProps {
  onClose: () => void;
  existingProfile?: PlayerProfile | null;
}

export default function OnboardingWizard({ onClose, existingProfile }: OnboardingWizardProps) {
  const setProfile = useProfileStore((s) => s.setProfile);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState('');

  const [name, setName] = useState(existingProfile?.name ?? '');
  const [age, setAge] = useState<number | ''>(existingProfile?.age ?? '');
  const [location, setLocation] = useState<LocationData | undefined>(existingProfile?.location);
  const [utr, setUtr] = useState<number | ''>(existingProfile?.utr ?? '');
  const [dominantHand, setDominantHand] = useState(existingProfile?.dominantHand);
  const [backhandType, setBackhandType] = useState(existingProfile?.backhandType);
  const [yearsPlaying, setYearsPlaying] = useState<number | ''>(existingProfile?.yearsPlaying ?? '');
  const [competitiveStatus, setCompetitiveStatus] = useState(existingProfile?.competitiveStatus);
  const existingGoal = existingProfile?.primaryGoal ?? '';
  const isCustomGoal = !!existingGoal && !PRIMARY_GOALS.includes(existingGoal);
  const [primaryGoal, setPrimaryGoal] = useState(isCustomGoal ? '__custom__' : existingGoal);
  const [customGoal, setCustomGoal] = useState(isCustomGoal ? existingGoal : '');
  const [subGoals, setSubGoals] = useState(existingProfile?.subGoals ?? []);
  const [weaknesses, setWeaknesses] = useState(existingProfile?.selfIdentifiedWeaknesses ?? []);
  const [customWeakness, setCustomWeakness] = useState('');

  const isMinor = !hasEligibleAdultAge(age);
  const validAge = typeof age === 'number' && Number.isInteger(age) && age >= 5 && age <= 99;
  const resolvedGoal = (primaryGoal === '__custom__' ? customGoal : primaryGoal).trim();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    closeButtonRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    const cancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    dialog?.addEventListener('cancel', cancel);
    return () => dialog?.removeEventListener('cancel', cancel);
  }, [onClose]);

  useEffect(() => {
    if (currentStep > 0) headingRef.current?.focus();
  }, [currentStep]);

  function changeStep(step: number) {
    setError('');
    setCurrentStep(step);
    if (step === 0) requestAnimationFrame(() => headingRef.current?.focus());
  }

  function addCustomWeakness() {
    const trimmed = customWeakness.trim();
    if (trimmed && !weaknesses.includes(trimmed)) {
      setWeaknesses((previous) => [...previous, trimmed]);
      setCustomWeakness('');
    }
  }

  function handleNext() {
    if (currentStep === 0) {
      if (name.trim().length < 2) {
        setError('Enter a name with at least two characters.');
        return;
      }
      if (!validAge) {
        setError('Enter an age between 5 and 99 in whole years.');
        return;
      }
      if (typeof utr === 'number' && (utr < 1 || utr > 16)) {
        setError('Enter a UTR from 1 to 16, or leave it blank.');
        return;
      }
    }
    if (currentStep === 1) {
      if (!dominantHand || !backhandType) {
        setError('Choose your dominant hand and backhand.');
        return;
      }
      if (typeof yearsPlaying === 'number' && (!Number.isInteger(yearsPlaying) || yearsPlaying < 0 || yearsPlaying > 60)) {
        setError('Enter years playing as a whole number from 0 to 60, or leave it blank.');
        return;
      }
    }
    if (currentStep === 2 && !resolvedGoal) {
      setError('Choose a primary goal or enter your own.');
      return;
    }
    changeStep(currentStep + 1);
  }

  function handleFinish() {
    if (!validAge || !dominantHand || !backhandType) return;
    const profile: PlayerProfile = {
      id: existingProfile?.id ?? crypto.randomUUID(),
      userId: existingProfile?.userId ?? 'local-user',
      name: name.trim(),
      age,
      location: !isMinor && (location?.cityName.trim() || location?.country.trim()) ? location : undefined,
      utr: typeof utr === 'number' ? utr : undefined,
      dominantHand,
      backhandType,
      yearsPlaying: typeof yearsPlaying === 'number' ? yearsPlaying : undefined,
      competitiveStatus,
      primaryGoal: resolvedGoal,
      subGoals,
      selfIdentifiedWeaknesses: weaknesses,
      isMinor,
      parentConsent: existingProfile?.parentConsent,
      onboardingComplete: true,
      createdAt: existingProfile?.createdAt ?? new Date(),
    };

    try {
      setProfile(profile);
      onClose();
    } catch {
      setError('This browser could not save your profile. Check browser storage settings and try again.');
    }
  }

  const lastStep = currentStep === STEPS.length - 1;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="profile-onboarding-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border border-[var(--ce-border)] bg-[var(--ce-surface)] text-[var(--ce-text)] backdrop:bg-black/65"

    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (lastStep) handleFinish();
          else handleNext();
        }}
        className="grid max-h-[calc(100dvh-2rem)] min-h-0 grid-rows-[auto_minmax(0,1fr)_auto]"
      >
        <header className="border-b border-[var(--ce-border)] px-4 pb-4 pt-3 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <h2 id="profile-onboarding-title" className="text-lg font-semibold">
              {existingProfile?.onboardingComplete ? 'Edit profile' : 'Set up your profile'}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close profile setup"
              title="Close profile setup"
              className="ce-secondary inline-grid min-h-11 min-w-11 place-items-center"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex gap-1" aria-hidden="true">
            {STEPS.map((step, index) => (
              <span key={step} className={index <= currentStep
                ? 'h-0.5 flex-1 bg-[var(--ce-accent)]'
                : 'h-0.5 flex-1 bg-[var(--ce-border)]'} />
            ))}
          </div>
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
          <p className="ce-muted text-xs tabular-nums">Step {currentStep + 1} of {STEPS.length}</p>
          <h3 ref={headingRef} tabIndex={-1} className="mb-4 mt-1 text-lg font-semibold">{STEPS[currentStep]}</h3>

          {currentStep === 0 && (
            <div className="grid gap-4">
              <label className={labelClass}>
                <InputLabel text="Name" />
                <input type="text" required minLength={2} autoComplete="off" value={name}
                  className="ce-field w-full" onChange={(event) => setName(event.target.value)} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelClass}>
                  <InputLabel text="Age" />
                  <input type="number" required min={5} max={99} inputMode="numeric" value={age}
                    aria-describedby="onboarding-age-help" className="ce-field w-full"
                    onChange={(event) => setAge(event.target.value === '' ? '' : Number(event.target.value))} />
                </label>
                <label className={labelClass}>
                  <InputLabel text="UTR" optional />
                  <input type="number" min={1} max={16} step={0.1} inputMode="decimal" value={utr}
                    className="ce-field w-full"
                    onChange={(event) => setUtr(event.target.value === '' ? '' : Number(event.target.value))} />
                </label>
              </div>
              <p id="onboarding-age-help" className="ce-muted text-sm">Age determines which privacy protections apply.</p>
              {!isMinor && <GlobalCitySearch value={location} onChange={setLocation} />}
              {validAge && isMinor && (
                <p className="border-l-2 border-[var(--ce-warning)] pl-3 text-sm leading-6">
                  Junior profiles stay in this browser. Location, dictation, sharing and verified guardian approval are unavailable.
                </p>
              )}
            </div>
          )}

          {currentStep === 1 && (
            <div className="grid gap-4">
              <label className={labelClass}>
                <InputLabel text="Dominant hand" />
                <select required className="ce-field w-full" value={dominantHand ?? ''}
                  onChange={(event) => setDominantHand(event.target.value as PlayerProfile['dominantHand'])}>
                  <option value="">Select a hand</option>
                  <option value="LEFT">Left</option>
                  <option value="RIGHT">Right</option>
                </select>
              </label>
              <label className={labelClass}>
                <InputLabel text="Backhand" />
                <select required className="ce-field w-full" value={backhandType ?? ''}
                  onChange={(event) => setBackhandType(event.target.value as PlayerProfile['backhandType'])}>
                  <option value="">Select a backhand</option>
                  <option value="ONE_HANDED">One-handed</option>
                  <option value="TWO_HANDED">Two-handed</option>
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  <InputLabel text="Years playing" optional />
                  <input type="number" min={0} max={60} inputMode="numeric" value={yearsPlaying}
                    className="ce-field w-full"
                    onChange={(event) => setYearsPlaying(event.target.value === '' ? '' : Number(event.target.value))} />
                </label>
                <label className={labelClass}>
                  <InputLabel text="Play type" optional />
                  <select className="ce-field w-full" value={competitiveStatus ?? ''}
                    onChange={(event) => setCompetitiveStatus((event.target.value || undefined) as PlayerProfile['competitiveStatus'])}>
                    <option value="">Not set</option>
                    <option value="COMPETITIVE">Competitive</option>
                    <option value="RECREATIONAL">Recreational</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {currentStep === 2 && (
            <div className="grid gap-5">
              <label className={labelClass}>
                <InputLabel text="Primary goal" />
                <select required className="ce-field w-full" value={primaryGoal} onChange={(event) => setPrimaryGoal(event.target.value)}>
                  <option value="">Select a goal</option>
                  {PRIMARY_GOALS.map((goal) => <option key={goal} value={goal}>{goal}</option>)}
                  <option value="__custom__">Write my own</option>
                </select>
              </label>
              {primaryGoal === '__custom__' && (
                <label className={labelClass}>
                  <InputLabel text="Your primary goal" />
                  <input type="text" required value={customGoal} className="ce-field w-full" onChange={(event) => setCustomGoal(event.target.value)} />
                </label>
              )}
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-medium"><InputLabel text="Additional goals" optional /></legend>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...SUB_GOALS, ...subGoals])).map((goal) => (
                    <Choice key={goal} label={goal} selected={subGoals.includes(goal)}
                      onClick={() => setSubGoals((previous) => toggleValue(goal, previous))} />
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {lastStep && (
            <div className="grid gap-4">
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-medium"><InputLabel text="Training focus" optional /></legend>
                <div className="flex flex-wrap gap-2">
                  {[...WEAKNESSES, ...weaknesses.filter((value) => !WEAKNESSES.includes(value))].map((value) => (
                    <Choice key={value} label={value} selected={weaknesses.includes(value)}
                      onClick={() => setWeaknesses((previous) => toggleValue(value, previous))} />
                  ))}
                </div>
              </fieldset>
              <label className={labelClass}>
                <InputLabel text="Custom focus" optional />
                <input type="text" value={customWeakness} className="ce-field w-full"
                  onChange={(event) => setCustomWeakness(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addCustomWeakness();
                    }
                  }} />
              </label>
              <button type="button" onClick={addCustomWeakness} disabled={!customWeakness.trim()}
                className="ce-secondary justify-self-start px-4">Add focus</button>
            </div>
          )}
        </div>

        <footer className="border-t border-[var(--ce-border)] px-4 py-3 sm:px-6">
          {error && <p role="alert" className="mb-3 text-sm text-[var(--ce-danger)]">{error}</p>}
          <div className="flex justify-between gap-2">
            <button type="button" onClick={() => currentStep === 0 ? onClose() : changeStep(currentStep - 1)}
              className="ce-secondary px-4">
              {currentStep === 0 ? 'Cancel' : 'Back'}
            </button>
            <button type="submit" className="ce-primary px-4">
              {lastStep ? 'Save profile' : 'Continue'}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
