'use client';

import type { LocationData } from '@/models/types';

interface GlobalCitySearchProps {
  value?: LocationData;
  onChange: (location: LocationData) => void;
}

export default function GlobalCitySearch({ value, onChange }: GlobalCitySearchProps) {
  return (
    <fieldset className="min-w-0 border-t border-[var(--ce-border)] pt-3">
      <legend className="text-sm font-medium">
        Location <span className="ce-muted font-normal">(optional)</span>
      </legend>
      <p className="ce-muted mb-3 text-sm">These details stay in this browser.</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          City
          <input
            className="ce-field w-full"
            maxLength={80}
            value={value?.cityName ?? ''}
            onChange={(event) => onChange({ cityName: event.target.value, country: value?.country ?? '' })}
          />
        </label>
        <label className="grid min-w-0 gap-2 text-sm font-medium">
          Country
          <input
            className="ce-field w-full"
            maxLength={80}
            value={value?.country ?? ''}
            onChange={(event) => onChange({ cityName: value?.cityName ?? '', country: event.target.value })}
          />
        </label>
      </div>
    </fieldset>
  );
}
