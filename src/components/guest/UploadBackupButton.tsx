'use client';

import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { importCourtEdgeBackup } from '@/lib/guest/matchBackup';

export function UploadBackupButton({ onImported }: { onImported?: () => void }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { importedMatches, importedPoints } = await importCourtEdgeBackup(text);
      setIsError(false);
      setMessage(`Loaded ${importedMatches} match${importedMatches === 1 ? '' : 'es'} (${importedPoints} points).`);
      onImported?.();
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : 'Invalid CourtEdge match backup file.');
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept=".json,.txt,application/json,text/plain"
        className="hidden"
        onChange={handleFileChange}
        aria-label="Choose saved CourtEdge match JSON or TXT file"
      />
      <button
        type="button"
        className="ce-secondary ce-action"
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={15} aria-hidden="true" />
        Upload Match File
      </button>
      {message && (
        <span role="status" className="text-xs" style={{ color: isError ? 'var(--ce-danger)' : 'var(--ce-success)' }}>
          {message}
        </span>
      )}
    </div>
  );
}
