Published the Phase 2 ("My Tennis") Measurement Contract to `c:\Users\akula\CourtEdge\.courtedge\analytics-measurement-contract.md` for Tech Lead & Scoring review. No application TypeScript has been written.

### Key Findings & Contract Decisions (Verified Against Codebase)
1. **Natural Match Completion Gap (`src/stores/matchStore.ts:814-817`):** When a match ends naturally on match point inside `confirmPoint()`, `db.matches.update(matchId, { status: 'COMPLETED' })` is called **without** setting `winner` or `completionReason` (those are only set inside `finishMatch()`). Therefore, `resolveMatchOutcome()` resolves decided matches from `completionReason`/`DBMatch.winner` first, and falls back to `DBSet.winner` (or `DBGame.winner` for legacy records) when `DBMatch.winner` is absent on a `COMPLETED` match.
2. **Match W-L vs. Point Performance Separation:**
   - `PLAYER_FORFEIT` / `OPPONENT_FORFEIT` decide Match W-L via `DBMatch.winner` without inventing points or finalizing incomplete `DBSet` rows.
   - `ABANDONED` (`CANCEL`), `SUSPENDED`, and `IN_PROGRESS` (including legacy `'in-progress'`) are always excluded from Match W-L (`isDecided = false`), while logged points/completed games remain inspectable via explicit status filter pills.
3. **Classification Polarity & Defensive Guards (`ScoringInterface.tsx:349-369`, `matchStore.ts:534-540`):**
   - Player UE = `UNFORCED_ERROR && winner === 'OPPONENT'`; Opponent UE = `UNFORCED_ERROR && winner === 'PLAYER'`; Forced Errors split similarly on `winner`.
   - `ACE` is strictly gated on `winner === server` (corrupted records failing this are excluded from Aces and `N_classified`).
   - `DOUBLE_FAULT`, `OPPONENT_WINNER`, and `OPPONENT_FORCED_ERROR` are not emitted by current UI and are handled defensively for legacy/synthetic rows; `shotType` breakdown supports all 9 UI `SHOT_TYPES` + legacy `types.ts` values on Winners only.
4. **Score-State Replay & Tiebreaks:** `replayMatchTimeline()` sorts `(setNumber, gameNumber, pointNumber, validTimestamp, id)` and reconstructs pre-point Break/Set/Match Points, No-Ad deciding points (retroactively fixing live `detectPressureContext`), Tiebreaks (`isTiebreak`, `isMatchTiebreak`, `tiebreakTargetPoints`), and within-match streaks/momentum. Set tiebreaks count as `1` game in `Games W-L`; 10-pt match tiebreaks count in `Sets W-L` & `Tiebreaks W-L` (excluded from `Games W-L`); all tiebreaks are excluded from Service/Return Games Held/Broken.
5. **Statistical Safeguards & Qualitative Rules:** Dual denominators (`N_total`, `N_classified`, `N_winners,tagged`), `null` on zero denominators, 95% Wilson CIs, $n_{\min}$ gates (15 pts single-match, 4 pressure opps / 3 games, 30 pts + 2 matches for splits, 40+ pts & $|z|\ge 1.645, |\Delta|\ge 6\text{pp}$ for trends), independent flag parsing (avoiding `DBPoint.isCritical` conflation), and factual-only notes/excerpts.
6. **Explicitly Excluded:** Serve speed, shot placement/direction, 1st/2nd serve %, shot-type breakdown on errors, pause/rain duration, weather/indoor/opponent-hand splits, causal claims, win probability, and note sentiment.

Ready for Tech Lead & Scoring Engine review before implementing `src/lib/analytics/`.
