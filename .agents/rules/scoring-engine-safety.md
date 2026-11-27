---
trigger: glob
globs: "**/src/stores/matchStore.ts, **/src/models/types.ts, **/src/lib/db.ts, **/src/hooks/useLiveMatch.ts"
description: "Mandatory high-risk safeguards when inspecting or modifying tennis scoring logic, domain models, IndexedDB schema, or BroadcastChannel live sync."
---

# High-Risk Core Domain Guardrails

These files govern CourtEdge's live tennis scoring engine, domain contracts, and persistence layer. Any modification is classified **HIGH RISK**:

1. **Owner & Lock:** Only `courtedge-scoring-engine` should implement changes here (sequentially, never in parallel with another writer). Read the entire target file before proposing or making edits.
2. **Tennis Rules & Undo Invariants:**
   - Verify normal games (`0/15/30/40/Game`), deuce (`ad` and `no-ad`), tiebreaks at `6-6` (7-pt win-by-2), deciding-set `10-point-match-tiebreak`, server rotation, and `standard`/`coman`/`manual` side-switch rules.
   - Every scoring mutation MUST remain cleanly reversible via the undo snapshot stack without corrupting scores, server state, or Dexie rows.
3. **Schema & Sync Integrity:** Preserve `matchId -> setId -> gameId -> pointId` referential integrity in `src/lib/db.ts` and `BroadcastChannel` compatibility in `src/hooks/useLiveMatch.ts`.
4. **Double Review Gate:** Require BOTH `courtedge-qa` (full checklist + scoring edge-case audit) AND `courtedge-tech-lead` final approval before completion.
