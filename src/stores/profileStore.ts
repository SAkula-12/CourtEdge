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
  const hasAdultAge =
    typeof profile.age === 'number' && Number.isFinite(profile.age) && profile.age >= 18;
  const isMinor = profile.age === undefined ? profile.isMinor !== false : !hasAdultAge;
  if (!isMinor) return { ...profile, isMinor: false };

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
      version: 1,
      migrate: (persistedState) => {
        const state = persistedState as Pick<ProfileState, 'profile' | 'hasCompletedOnboarding'>;
        return {
          profile: state.profile ? containJuniorProfile(state.profile) : null,
          hasCompletedOnboarding: state.hasCompletedOnboarding ?? false,
        };
      },
      storage: createJSONStorage(() => localStorage),
    }
  )
);
