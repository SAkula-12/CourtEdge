---
name: courtedge-scoring-change
description: Guides CourtEdge tennis scoring, match-state, persistence, undo, recovery, or live-sync changes in high-risk files.
---

# CourtEdge Scoring Change

Use this for tennis-rule behavior or changes to `src/stores/matchStore.ts`, `src/models/types.ts`, `src/lib/db.ts`, or `src/hooks/useLiveMatch.ts`.

1. Confirm the request explicitly authorizes the behavior change. Read the relevant ADRs, status/checkpoint, full target file, and installed framework docs where applicable.
2. Assign the Scoring Engine as the sole writer for the high-risk files. Keep overlapping shared-file work sequential.
3. Preserve tennis scoring invariants, reversible state, persistence relationships, reload recovery, sync validation, and local-first behavior. Use synthetic data; do not weaken rules to pass tests.
4. Define acceptance cases before implementation, including relevant score boundaries, undo/replay, persistence/reload, malformed sync payloads, and incomplete matches.
5. Require an independent QA review and Tech Lead approval. If the Tech Lead implemented the change, appoint a different final approver.
6. Record exact automated and browser checks, outcomes, remaining risks, and the next authorized action in the active checkpoint.

Do not add camera, video, tracking, pose, or machine-learning vision behavior. Computer vision is indefinitely locked.
