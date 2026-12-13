"use client";

import { useEffect, useRef, useState } from "react";

type Result = "COMPLETED" | "CANCEL";

interface FinishMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerName: string;
  opponentName: string;
  onSelectOption: (reason: Result) => void;
}

export function FinishMatchModal({ isOpen, onClose, playerName, opponentName, onSelectOption }: FinishMatchModalProps) {
  if (!isOpen) return null;
  return <FinishMatchDialog onClose={onClose} playerName={playerName} opponentName={opponentName} onSelectOption={onSelectOption} />;
}

function FinishMatchDialog({ onClose, playerName, opponentName, onSelectOption }: Omit<FinishMatchModalProps, "isOpen">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<Result | null>(null);

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  useEffect(() => { back.current?.focus(); }, [selection]);

  useEffect(() => {
    const element = dialog.current;
    const cancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    element?.addEventListener("cancel", cancel);
    return () => element?.removeEventListener("cancel", cancel);
  }, [onClose]);

  const choices: Record<Result, string> = {
    COMPLETED: "Complete & Save Game",
    CANCEL: "Cancel / Discard Game",
  };

  return (
    <dialog
      ref={dialog}
      className="ce-dialog"
      aria-labelledby="finish-match-title"
    >
      <h2 id="finish-match-title">{selection ? `Confirm: ${choices[selection]}` : "Finish match"}</h2>
      <p className="ce-muted">
        {selection === "CANCEL"
          ? "Discard this in-progress match? Scoring stops and the match will not be saved as completed."
          : selection === "COMPLETED"
            ? `Save ${playerName} vs ${opponentName} to local storage for My Tennis and AI Coach?`
            : "Choose how to finish this match."}
      </p>
      {selection ? (
        <div className="ce-dialog-actions">
          <button ref={back} className="ce-secondary ce-action" onClick={() => setSelection(null)}>Back</button>
          <button
            className={selection === "CANCEL" ? "ce-danger-button ce-action" : "ce-primary ce-action"}
            onClick={() => onSelectOption(selection)}
          >
            {selection === "CANCEL" ? "Discard match" : "Complete & Save"}
          </button>
        </div>
      ) : (
        <>
          <div className="ce-dialog-options">
            <button className="ce-primary ce-action" onClick={() => onSelectOption("COMPLETED")}>
              Complete &amp; Save Game
            </button>
            <button className="ce-danger-button ce-action" onClick={() => setSelection("CANCEL")}>
              Cancel / Discard Game
            </button>
          </div>
          <button ref={back} className="ce-secondary ce-action" onClick={onClose}>Return to scoring</button>
        </>
      )}
    </dialog>
  );
}
