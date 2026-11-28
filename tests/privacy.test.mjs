import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST } from '../src/app/api/share/teaser/route.ts';
import { formatDisplayName, isVoiceDictationAllowed } from '../src/lib/privacy.ts';

test('disabled teaser returns unavailable without accepting contact data', async () => {
  const response = await POST({
    json() {
      assert.fail('The disabled route must leave the request body unread');
    },
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'Email delivery is unavailable.' });
});

test('junior migration strips legacy contact and location while preserving local profiles', async () => {
  const records = new Map();
  const location = { cityName: 'Test', country: 'Test', lat: 1, lng: 1 };
  const profile = {
    id: 'test-profile',
    name: 'Test Player',
    age: 16,
    location,
    parentConsent: {
      status: 'APPROVED',
      parentEmail: 'synthetic@example.test',
      permissions: { matchDataSharing: true },
    },
  };
  const storageKey = 'courtedge-profile';
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => records.get(key) ?? null,
      setItem: (key, value) => records.set(key, value),
      removeItem: (key) => records.delete(key),
    },
  });

  try {
    records.set(storageKey, JSON.stringify({
      version: 0,
      state: { profile, hasCompletedOnboarding: true },
    }));
    const { useProfileStore } = await import('../src/stores/profileStore.ts');
    const restored = useProfileStore.getState().profile;
    assert.equal(restored.name, profile.name);
    assert.equal(restored.isMinor, true);
    assert.equal(restored.location, undefined);
    assert.deepEqual(restored.parentConsent, {
      status: 'PENDING',
      permissions: {
        publicNameDisplay: false,
        matchDataSharing: false,
        locationProcessing: false,
        recruitingDiscoverability: false,
      },
    });
    assert.equal(JSON.parse(records.get(storageKey)).version, 2);
    assert.equal(records.get(storageKey).includes('synthetic@example.test'), false);

    useProfileStore.getState().setProfile({ ...profile, age: 25, parentConsent: undefined });
    assert.deepEqual(useProfileStore.getState().profile.location, { cityName: 'Test', country: 'Test' });
    assert.equal(useProfileStore.getState().profile.isMinor, false);

    // Fail closed when age is NaN or undefined with missing isMinor
    useProfileStore.getState().setProfile({ ...profile, age: Number.NaN, location });
    assert.equal(useProfileStore.getState().profile.isMinor, true);
    assert.equal(useProfileStore.getState().profile.location, undefined);

    useProfileStore.getState().setProfile({ ...profile, age: undefined, isMinor: undefined, location });
    assert.equal(useProfileStore.getState().profile.isMinor, true);
    assert.equal(useProfileStore.getState().profile.location, undefined);

    // Fail closed on boundary / invalid numeric ages (0, -5, 17.9)
    for (const invalidAge of [0, -5, 17.9, 18.5, 100]) {
      useProfileStore.getState().setProfile({ ...profile, age: invalidAge, location });
      assert.equal(useProfileStore.getState().profile.isMinor, true);
      assert.equal(useProfileStore.getState().profile.location, undefined);
    }
    records.set(storageKey, JSON.stringify({
      version: 2,
      state: {
        profile: { ...profile, age: undefined, isMinor: false },
        hasCompletedOnboarding: 'true',
        resetProfile: 'ignored',
      },
    }));
    await useProfileStore.persist.rehydrate();
    assert.equal(useProfileStore.getState().profile.isMinor, true);
    assert.equal(useProfileStore.getState().profile.location, undefined);
    assert.equal(useProfileStore.getState().profile.parentConsent.parentEmail, undefined);
    assert.equal(useProfileStore.getState().hasCompletedOnboarding, false);
    assert.equal(typeof useProfileStore.getState().resetProfile, 'function');
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
});

test('local approval cannot authorize junior display or cloud voice', () => {
  assert.equal(
    formatDisplayName({
      name: 'Alex Rivera',
      age: 15,
      isMinor: true,
      parentConsent: {
        status: 'PENDING',
        permissions: {
          publicNameDisplay: true,
          matchDataSharing: false,
          locationProcessing: false,
          recruitingDiscoverability: false,
        },
      },
    }),
    'Alex R.',
  );
  assert.equal(
    formatDisplayName({
      name: 'Alex Rivera',
      age: 15,
      isMinor: true,
      parentConsent: {
        status: 'APPROVED',
        permissions: {
          publicNameDisplay: true,
          matchDataSharing: false,
          locationProcessing: false,
          recruitingDiscoverability: false,
        },
      },
    }),
    'Alex R.',
  );
  assert.equal(formatDisplayName({ name: 'Alex Rivera', age: 18 }), 'Alex Rivera');
  assert.equal(formatDisplayName({ name: 'Alex Rivera', isMinor: false }), 'Alex R.');
  for (const age of [undefined, Number.NaN, Infinity, 12, 13, 17, 18.5, 100, '18']) {
    assert.equal(isVoiceDictationAllowed({ age }), false);
  }
  assert.equal(isVoiceDictationAllowed(null), false);
  assert.equal(isVoiceDictationAllowed({ age: 18 }), true);
});
