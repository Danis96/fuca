import type { Match } from '../types';

function timeToMinutes(time: string | undefined) {
  const [h, m] = (time ?? '').split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (Number.isFinite(m) ? m : 0) : 0;
}

/** Oldest first. Ties on date fall back to kickoff time, then creation time, so order is stable everywhere. */
export function compareMatchesAsc(a: Pick<Match, 'date' | 'time' | 'createdAt'>, b: Pick<Match, 'date' | 'time' | 'createdAt'>) {
  return (
    a.date.getTime() - b.date.getTime() ||
    timeToMinutes(a.time) - timeToMinutes(b.time) ||
    (a.createdAt?.getTime?.() ?? 0) - (b.createdAt?.getTime?.() ?? 0)
  );
}

/** Newest first. */
export function compareMatchesDesc(a: Pick<Match, 'date' | 'time' | 'createdAt'>, b: Pick<Match, 'date' | 'time' | 'createdAt'>) {
  return compareMatchesAsc(b, a);
}
