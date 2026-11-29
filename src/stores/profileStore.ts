import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { PlayerProfile } from '@/models/types';

/* ------------------------------------------------------------------ */
/*  Profile Store — persisted to localStorage (Phase 1b)              */
/* ------------------------------------------------------------------ */

interface ProfileState {
  profile: PlayerProfile | null;
  /** Has the user completed the onboarding wizard at least once? */
  hasCompletedOnboarding: boolean;

  /* Actions */
  setProfile: (profile: PlayerProfile) => void;
  updateGoals: (primaryGoal: string, subGoals: string[]) => void;
  updateWeaknesses: (weaknesses: string[]) => void;
  resetProfile: () => void;
}

function containJuniorProfile(profile: PlayerProfile): PlayerProfile {
  const isMinor = !(
    typeof profile.age === 'number' && Number.isInteger(profile.age) &&
    profile.age >= 18 && profile.age <= 99
  );
  if (!isMinor) {
    const location = profile.location;
    return {
      ...profile,
      isMinor: false,
      location: typeof location?.cityName === 'string' && typeof location.country === 'string'
        ? { cityName: location.cityName, country: location.country }
        : undefined,
      parentConsent: undefined,
    };
  }

  return {
    ...profile,
    isMinor,
    location: undefined,
    parentConsent: {
      status: profile.parentConsent?.status === 'DENIED' ? 'DENIED' : 'PENDING',
      permissions: {
        publicNameDisplay: false,
        matchDataSharing: false,
        locationProcessing: false,
        recruitingDiscoverability: false,
      },
    },
  };
}

function normalizePersistedProfile(value: unknown) {
  const stored = value as Partial<Pick<ProfileState, 'profile' | 'hasCompletedOnboarding'>> | null;
  const profile = stored?.profile;
  const validProfile = profile && typeof profile.id === 'string' && typeof profile.name === 'string'
    ? containJuniorProfile(profile)
    : null;
  return {
    profile: validProfile,
    hasCompletedOnboarding: validProfile !== null && stored?.hasCompletedOnboarding === true,
  };
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      profile: null,
      hasCompletedOnboarding: false,

      setProfile: (profile) =>
        set({
          profile: containJuniorProfile(profile),
          hasCompletedOnboarding: profile.onboardingComplete ?? false,
        }),

      updateGoals: (primaryGoal, subGoals) =>
        set((state) => ({
          profile: state.profile
            ? { ...state.profile, primaryGoal, subGoals }
            : state.profile,
        })),

      updateWeaknesses: (weaknesses) =>
        set((state) => ({
          profile: state.profile
            ? { ...state.profile, selfIdentifiedWeaknesses: weaknesses }
            : state.profile,
        })),

      resetProfile: () =>
        set({ profile: null, hasCompletedOnboarding: false }),
    }),
    {
      name: 'courtedge-profile',
      version: 2,
      migrate: normalizePersistedProfile,
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...normalizePersistedProfile(persistedState),
      }),
      storage: createJSONStorage(() => {
        // Account scoring is a separate document. Guest profile data (including
        // self-reported age) must never personalize or authorize its court.
        if (typeof window !== 'undefined' && /^\/account\/court(?:\/|$)/.test(window.location.pathname)) {
          return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
        }
        return localStorage;
      }),
    }
  )
);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.storageArea === window.localStorage && event.newValue === null &&
        (event.key === 'courtedge-profile' || event.key === null)) {
      void useProfileStore.persist.rehydrate();
    }
  });
}
