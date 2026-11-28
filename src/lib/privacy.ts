import type { PlayerProfile } from '@/models/types';

/**
 * Redacts a junior player's full name to "First Name + Last Initial" unless
 * parental consent is explicitly APPROVED with publicNameDisplay enabled.
 */
export function formatDisplayName(
  profile: Pick<PlayerProfile, 'name' | 'age' | 'isMinor' | 'parentConsent'> | null | undefined,
): string {
  if (!profile || typeof profile.name !== 'string') return 'Player';
  const trimmed = profile.name.trim();
  if (!trimmed) return 'Player';

  const hasAdultAge = typeof profile.age === 'number' && Number.isFinite(profile.age) && profile.age >= 18;
  const isMinor = profile.age === undefined ? profile.isMinor !== false : !hasAdultAge;

  const isPublicApproved =
    profile.parentConsent?.status === 'APPROVED' &&
    profile.parentConsent.permissions?.publicNameDisplay === true;

  if (!isMinor || isPublicApproved) {
    return trimmed;
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) {
    return parts[0];
  }
  const first = parts[0];
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() ?? '';
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

/**
 * Returns true if browser-vendor cloud speech dictation is permitted for this profile.
 * Blocks unconsented under-13 voice-to-cloud processing (COPPA 16 CFR § 312.2).
 */
export function isVoiceDictationAllowed(
  profile: Pick<PlayerProfile, 'age'> | null | undefined,
): boolean {
  if (!profile) return true;
  if (typeof profile.age === 'number' && Number.isFinite(profile.age) && profile.age < 13) {
    return false;
  }
  return true;
}
