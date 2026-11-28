import type { PlayerProfile } from '@/models/types';

export function hasEligibleAdultAge(age: unknown): boolean {
  return typeof age === 'number' && Number.isInteger(age) && age >= 18 && age <= 99;
}

/** Browser-local approval records cannot authorize public display of a junior name. */
export function formatDisplayName(
  profile: Pick<PlayerProfile, 'name' | 'age' | 'isMinor' | 'parentConsent'> | null | undefined,
): string {
  if (!profile || typeof profile.name !== 'string') return 'Player';
  const trimmed = profile.name.trim();
  if (!trimmed) return 'Player';
  if (hasEligibleAdultAge(profile.age)) return trimmed;

  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() ?? '';
  return lastInitial ? `${parts[0]} ${lastInitial}.` : parts[0];
}

/** Browser-vendor dictation requires a valid adult age on the local profile. */
export function isVoiceDictationAllowed(
  profile: Pick<PlayerProfile, 'age'> | null | undefined,
): boolean {
  return hasEligibleAdultAge(profile?.age);
}
