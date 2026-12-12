import type { Goal, Match } from '../types';
import { compareMatchesAsc, compareMatchesDesc } from './matchOrder';

export type ResultCode = 'W' | 'D' | 'L';
type Side = 'A' | 'B';

function completed(matches: Match[]) {
  return matches.filter((m) => m.status === 'completed');
}

export function sideOf(match: Match, playerId: string): Side | null {
  if (match.teamA.playerIds.includes(playerId)) return 'A';
  if (match.teamB.playerIds.includes(playerId)) return 'B';
  return null;
}

export function resultFor(match: Match, side: Side): ResultCode {
  const a = match.teamA.score ?? 0;
  const b = match.teamB.score ?? 0;
  if (a === b) return 'D';
  return (side === 'A') === a > b ? 'W' : 'L';
}

function goalsByMatch(goals: Goal[]) {
  const map = new Map<string, Goal[]>();
  for (const g of goals) {
    const list = map.get(g.matchId);
    if (list) list.push(g);
    else map.set(g.matchId, [g]);
  }
  return map;
}

function lineFor(match: Match, matchGoals: Goal[], playerId: string) {
  const g = matchGoals.filter((x) => x.scorerId === playerId && !x.ownGoal).length;
  const a = matchGoals.filter((x) => x.assistId === playerId).length;
  const s = match.saves?.find((x) => x.playerId === playerId)?.saves ?? 0;
  return { goals: g, assists: a, saves: s };
}

/** FotMob-style 0–10 match rating. Starts at 6, moves with result and output. */
export function matchRating(result: ResultCode, goals: number, assists: number, saves: number, mvp: boolean) {
  const raw =
    6 + (result === 'W' ? 0.8 : result === 'L' ? -0.8 : 0) + goals * 0.7 + assists * 0.5 + saves * 0.12 + (mvp ? 0.8 : 0);
  return Math.round(Math.min(10, Math.max(3, raw)) * 10) / 10;
}

export interface FormPoint {
  match: Match;
  result: ResultCode;
  goals: number;
  assists: number;
  saves: number;
  mvp: boolean;
  rating: number;
  teamScore: number;
  oppScore: number;
}

/** Last `limit` completed matches for a player, oldest → newest. */
export function getFormSeries(matches: Match[], goals: Goal[], playerId: string, limit = 10): FormPoint[] {
  const byMatch = goalsByMatch(goals);
  return completed(matches)
    .filter((m) => sideOf(m, playerId))
    .sort(compareMatchesAsc)
    .slice(-limit)
    .map((match) => {
      const side = sideOf(match, playerId)!;
      const result = resultFor(match, side);
      const line = lineFor(match, byMatch.get(match.id) ?? [], playerId);
      const mvp = match.mvpId === playerId || match.awards?.mvp?.winnerId === playerId;
      const teamScore = (side === 'A' ? match.teamA.score : match.teamB.score) ?? 0;
      const oppScore = (side === 'A' ? match.teamB.score : match.teamA.score) ?? 0;
      return { match, result, ...line, mvp, rating: matchRating(result, line.goals, line.assists, line.saves, mvp), teamScore, oppScore };
    });
}

export interface Record3 {
  played: number;
  wins: number;
  draws: number;
  losses: number;
}

const emptyRecord = (): Record3 => ({ played: 0, wins: 0, draws: 0, losses: 0 });

function add(rec: Record3, r: ResultCode) {
  rec.played += 1;
  if (r === 'W') rec.wins += 1;
  else if (r === 'D') rec.draws += 1;
  else rec.losses += 1;
}

/** Points-per-game share (0–1): win = 3, draw = 1. */
export function pointsShare(rec: Record3) {
  return rec.played ? (rec.wins * 3 + rec.draws) / (rec.played * 3) : 0;
}

export interface PlayerBattleStats extends Record3 {
  goals: number;
  assists: number;
  saves: number;
  mvps: number;
  avgRating: number;
}

export interface Meeting {
  match: Match;
  type: 'vs' | 'together';
  /** From player A's point of view. */
  result: ResultCode;
  aScore: number;
  bScore: number;
  aLine: { goals: number; assists: number; saves: number };
  bLine: { goals: number; assists: number; saves: number };
}

export interface HeadToHead {
  against: { aWins: number; draws: number; bWins: number; played: number; aGoals: number; bGoals: number };
  together: Record3 & { aToB: number; bToA: number };
  a: PlayerBattleStats;
  b: PlayerBattleStats;
  meetings: Meeting[];
}

function battleStats(matches: Match[], byMatch: Map<string, Goal[]>, playerId: string): PlayerBattleStats {
  const rec: PlayerBattleStats = { ...emptyRecord(), goals: 0, assists: 0, saves: 0, mvps: 0, avgRating: 0 };
  let ratingSum = 0;
  for (const m of matches) {
    const side = sideOf(m, playerId);
    if (!side) continue;
    const r = resultFor(m, side);
    add(rec, r);
    const line = lineFor(m, byMatch.get(m.id) ?? [], playerId);
    const mvp = m.mvpId === playerId || m.awards?.mvp?.winnerId === playerId;
    rec.goals += line.goals;
    rec.assists += line.assists;
    rec.saves += line.saves;
    if (mvp) rec.mvps += 1;
    ratingSum += matchRating(r, line.goals, line.assists, line.saves, mvp);
  }
  rec.avgRating = rec.played ? Math.round((ratingSum / rec.played) * 10) / 10 : 0;
  return rec;
}

export function getHeadToHead(matches: Match[], goals: Goal[], aId: string, bId: string): HeadToHead {
  const done = completed(matches);
  const byMatch = goalsByMatch(goals);
  const against = { aWins: 0, draws: 0, bWins: 0, played: 0, aGoals: 0, bGoals: 0 };
  const together = { ...emptyRecord(), aToB: 0, bToA: 0 };
  const meetings: Meeting[] = [];

  for (const m of [...done].sort(compareMatchesDesc)) {
    const sa = sideOf(m, aId);
    const sb = sideOf(m, bId);
    if (!sa || !sb) continue;
    const mg = byMatch.get(m.id) ?? [];
    const result = resultFor(m, sa);
    const aLine = lineFor(m, mg, aId);
    const bLine = lineFor(m, mg, bId);
    const aScore = (sa === 'A' ? m.teamA.score : m.teamB.score) ?? 0;
    const bScore = (sa === 'A' ? m.teamB.score : m.teamA.score) ?? 0;

    if (sa === sb) {
      add(together, result);
      together.aToB += mg.filter((g) => g.assistId === aId && g.scorerId === bId).length;
      together.bToA += mg.filter((g) => g.assistId === bId && g.scorerId === aId).length;
      meetings.push({ match: m, type: 'together', result, aScore, bScore, aLine, bLine });
    } else {
      against.played += 1;
      if (result === 'W') against.aWins += 1;
      else if (result === 'L') against.bWins += 1;
      else against.draws += 1;
      against.aGoals += aLine.goals;
      against.bGoals += bLine.goals;
      meetings.push({ match: m, type: 'vs', result, aScore, bScore, aLine, bLine });
    }
  }

  return {
    against,
    together,
    a: battleStats(done, byMatch, aId),
    b: battleStats(done, byMatch, bId),
    meetings,
  };
}

export interface PartnerStat extends Record3 {
  partnerId: string;
  share: number;
  /** Goals where one assisted the other. */
  links: number;
}

export interface ChemistryReport {
  partners: PartnerStat[];
  rivals: Array<Record3 & { opponentId: string; share: number }>;
}

/** Teammate and opponent records for one player, sorted best → worst. */
export function getChemistry(matches: Match[], goals: Goal[], playerId: string, minPlayed = 2): ChemistryReport {
  const byMatch = goalsByMatch(goals);
  const partners = new Map<string, PartnerStat>();
  const rivals = new Map<string, Record3>();

  for (const m of completed(matches)) {
    const side = sideOf(m, playerId);
    if (!side) continue;
    const r = resultFor(m, side);
    const mine = side === 'A' ? m.teamA.playerIds : m.teamB.playerIds;
    const theirs = side === 'A' ? m.teamB.playerIds : m.teamA.playerIds;
    const mg = byMatch.get(m.id) ?? [];

    for (const id of mine) {
      if (id === playerId) continue;
      const p = partners.get(id) ?? { ...emptyRecord(), partnerId: id, share: 0, links: 0 };
      add(p, r);
      p.links += mg.filter(
        (g) => (g.scorerId === playerId && g.assistId === id) || (g.scorerId === id && g.assistId === playerId),
      ).length;
      partners.set(id, p);
    }
    for (const id of theirs) {
      const rec = rivals.get(id) ?? emptyRecord();
      add(rec, r);
      rivals.set(id, rec);
    }
  }

  const rank = <T extends Record3 & { share: number }>(a: T, b: T) => b.share - a.share || b.played - a.played;

  return {
    partners: [...partners.values()]
      .filter((p) => p.played >= minPlayed)
      .map((p) => ({ ...p, share: pointsShare(p) }))
      .sort(rank),
    rivals: [...rivals.entries()]
      .filter(([, r]) => r.played >= minPlayed)
      .map(([opponentId, r]) => ({ ...r, opponentId, share: pointsShare(r) }))
      .sort(rank),
  };
}

export interface DuoStat extends Record3 {
  ids: [string, string];
  share: number;
  links: number;
}

/** Every teammate pair in the given matches, sorted best → worst. */
export function getDuos(matches: Match[], goals: Goal[], minPlayed = 3): DuoStat[] {
  const byMatch = goalsByMatch(goals);
  const duos = new Map<string, DuoStat>();

  for (const m of completed(matches)) {
    const mg = byMatch.get(m.id) ?? [];
    for (const side of ['A', 'B'] as const) {
      const ids = [...(side === 'A' ? m.teamA.playerIds : m.teamB.playerIds)].sort();
      const r = resultFor(m, side);
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const key = `${ids[i]}|${ids[j]}`;
          const d = duos.get(key) ?? { ...emptyRecord(), ids: [ids[i], ids[j]] as [string, string], share: 0, links: 0 };
          add(d, r);
          d.links += mg.filter(
            (g) => (g.scorerId === ids[i] && g.assistId === ids[j]) || (g.scorerId === ids[j] && g.assistId === ids[i]),
          ).length;
          duos.set(key, d);
        }
      }
    }
  }

  return [...duos.values()]
    .filter((d) => d.played >= minPlayed)
    .map((d) => ({ ...d, share: pointsShare(d) }))
    .sort((a, b) => b.share - a.share || b.played - a.played || b.links - a.links);
}
