import { useState } from 'react';
import {
  formatClassificationLabel, formatShotTypeLabel, parseValidTimestampMs,
  type FlagType, type MatchAnalytics, type PlayerSide,
} from '@/lib/analytics';
import { Rate, Section, Table, dateLabel, opponentLabel } from './TennisUI';
import styles from './tennis.module.css';

const flagLabels: Record<FlagType, string> = {
  CRITICAL: 'Critical', IMPORTANT: 'Important', WORTH_REVIEWING: 'Worth reviewing', SYSTEM_DETECTED: 'System detected',
};

type PointFilter = 'all' | 'flagged' | 'pressure';

export function PointReview({ data }: { data: MatchAnalytics }) {
  const [filter, setFilter] = useState<PointFilter>('all');
  const [set, setSet] = useState('');
  const [limit, setLimit] = useState(50);
  const [noteLimit, setNoteLimit] = useState(30);
  const name = (side: PlayerSide) => side === 'PLAYER' ? data.displayPlayerName : opponentLabel(data.normalizedOpponent);
  const points = data.timeline.points.filter((point) => set === '' || String(point.setNumber) === set);
  const pressure = points.filter((point) => point.pressure.isHighLeverage);
  const flagged = points.filter((point) => point.flags.length > 0);
  const visible = filter === 'pressure' ? pressure : filter === 'flagged' ? flagged : points;
  const filters: [PointFilter, string, number][] = [
    ['all', 'All', points.length], ['flagged', 'Flagged', flagged.length], ['pressure', 'Pressure', pressure.length],
  ];

  return <>
    <Section title="Play-by-play">
      {data.timeline.games.length > 0 && <details className={styles.disclosure}>
        <summary>View game-by-game summary</summary>
        <Table label="Game-by-game summary" columns={['Game', 'Starting server', 'Recorded winner', 'Logged points']}
          rows={data.timeline.games.map((game) => ({ key: game.game.id, cells: [
            game.isMatchTiebreak ? `Set ${game.setNumber} · Match tiebreak` : `Set ${game.setNumber} · Game ${game.game.gameNumber}${game.isTiebreak ? ' (tiebreak)' : ''}`,
            name(game.startingServer), game.winner ? name(game.winner) : 'No completed result', game.points.length,
          ] }))} />
      </details>}
      <div className={styles.actions} role="group" aria-label="Point filters">
        {filters.map(([value, label, count]) => <button key={value} type="button" aria-pressed={filter === value} className="ce-secondary ce-action"
          onClick={() => { setFilter(value); setLimit(50); }}>{label} ({count})</button>)}
        {data.timeline.sets.length > 1 && <label className={styles.field}>Set<select className="ce-field" value={set}
          onChange={(event) => { setSet(event.target.value); setLimit(50); }}>
          <option value="">All sets</option>
          {data.timeline.sets.map(({ id, setNumber }) => <option key={id} value={setNumber}>Set {setNumber}</option>)}
        </select></label>}
      </div>
      {visible.length === 0 ? <p className="ce-muted text-sm">{data.totalPoints === 0 ? 'No points were recorded for this match.' : 'No points match these filters.'}</p>
        : <ol className={styles.logList}>{visible.slice(0, limit).map((point) => {
          const context = point.pressure;
          const situations = [
            context.isPlayerMatchPoint || context.isOpponentMatchPoint ? 'Match point' : null,
            context.isPlayerSetPoint || context.isOpponentSetPoint ? 'Set point' : null,
            context.isBreakPointForPlayer || context.isBreakPointAgainstPlayer ? 'Break point' : null,
            context.isNoAdDecidingPoint ? 'No-ad deciding point' : null,
            point.isTiebreak ? 'Tiebreak' : null,
          ].filter(Boolean);
          return <li key={point.id} className={styles.logRow}>
            <p className="ce-muted text-xs">Set {point.setNumber} · Game {point.gameNumber} · Point {point.pointNumber} · {point.prePointScore.displayScore}</p>
            <p className="text-sm"><strong>{name(point.winner)} won</strong> · {point.classificationValid ? formatClassificationLabel(point.normalizedClassification) : 'Unclassified'}{point.normalizedShotType && point.normalizedShotType !== 'UNTAGGED' && ` · ${formatShotTypeLabel(point.normalizedShotType)}`}</p>
            <p className="ce-muted text-xs">Serving: {name(point.server)}</p>
            {(situations.length > 0 || point.flags.length > 0) && <p className={styles.caution}>{[...situations, ...point.flags.map((flag) => flagLabels[flag])].join(' · ')}</p>}
            {point.note && <p className={`text-sm ${styles.note}`}>{point.note}</p>}
          </li>;
        })}</ol>}
      {visible.length > limit && <button className="ce-secondary ce-action justify-self-start" type="button" onClick={() => setLimit((value) => value + 50)}>Show more points ({visible.length - limit} remaining)</button>}
    </Section>
    <Section title="Flagged points" intro="Flags are counted independently because a point can have multiple flags.">
      {data.flags.totalFlaggedPoints === 0 ? <p className="ce-muted text-sm">No flagged points recorded.</p> : <>
        <p className="ce-muted text-sm">{data.flags.totalFlaggedPoints} distinct flagged points</p>
        <Table label="Flagged points" columns={['Flag', 'Points won']} rows={(Object.keys(flagLabels) as FlagType[]).map((flag) => ({
          key: flag, cells: [flagLabels[flag], <Rate key="rate" stat={data.flags.byFlag[flag].proportion} hideSmall />],
        }))} />
      </>}
    </Section>
    <Section title="Match notes">
      {data.notes.quickTagCounts.length > 0 && <p className="ce-muted text-sm">{data.notes.quickTagCounts.map(({ tag, count }) => `${tag} (${count})`).join(' · ')}</p>}
      {data.notes.items.length === 0 ? <p className="ce-muted text-sm">No notes recorded.</p> : <ol className={styles.logList}>{data.notes.items.slice(0, noteLimit).map((note) => <li key={`${note.source}-${note.id}`} className={styles.logRow}>
        <p className="ce-muted text-xs">{note.scope === 'POINT' ? 'Point note' : note.scope === 'GAME' ? 'Game note' : 'Match note'}{note.scoreContext && ` · ${note.scoreContext}`}{note.createdAt && ` · ${dateLabel(parseValidTimestampMs(note.createdAt))}`}</p>
        <p className={`text-sm ${styles.note}`}>{note.text}</p>
      </li>)}</ol>}
      {data.notes.items.length > noteLimit && <button className="ce-secondary ce-action justify-self-start" type="button" onClick={() => setNoteLimit((value) => value + 30)}>Show more notes ({data.notes.items.length - noteLimit} remaining)</button>}
    </Section>
  </>;
}
