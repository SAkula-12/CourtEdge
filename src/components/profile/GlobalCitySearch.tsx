'use client';

import type { LocationData } from '@/models/types';

interface GlobalCitySearchProps {
  value?: LocationData;
  onChange: (location: LocationData) => void;
}

export default function GlobalCitySearch({ value, onChange }: GlobalCitySearchProps) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-white">City and country (optional)</legend>
      <p className="text-xs text-slate-400">These details stay in this browser.</p>
      <label className="block text-sm text-slate-300">
        City
        <input
          className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white"
          maxLength={80}
          value={value?.cityName ?? ''}
          onChange={(event) => onChange({ cityName: event.target.value, country: value?.country ?? '' })}
        />
      </label>
      <label className="block text-sm text-slate-300">
        Country
        <input
          className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white"
          maxLength={80}
          value={value?.country ?? ''}
          onChange={(event) => onChange({ cityName: value?.cityName ?? '', country: event.target.value })}
        />
      </label>
    </fieldset>
  );
}
