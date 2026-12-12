import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { ArrowLeftRight, ChevronDown, ChevronLeft, Search, X } from 'lucide-react';
import { useData } from '../../../contexts/DataContext';
import type { Player } from '../../../types';
import { getHeadToHead, pointsShare, type HeadToHead } from '../../../lib/rivalry';
import { PlayerAvatar } from './PlayerAvatar';

const ease = [0.22, 1, 0.36, 1] as const;
const A_COLOR = 'var(--brand)';
const B_COLOR = 'var(--team-b)';

interface HeadToHeadScreenProps {
  initialA: string;
  initialB?: string | null;
  onBack: () => void;
  onOpenPlayer: (id: string) => void;
}

type Scope = 'season' | 'all';

export function HeadToHeadScreen({ initialA, initialB, onBack, onOpenPlayer }: HeadToHeadScreenProps) {
  const { players, matches, goals, allMatches, allGoals, seasons, getPlayersForSeason, activeSeason } = useData();
  const [aId, setAId] = useState(initialA);
  const [bId, setBId] = useState<string | null>(initialB ?? null);
  const [scope, setScope] = useState<Scope>('season');
  const [picking, setPicking] = useState<'a' | 'b' | null>(initialB ? null : 'b');

  const roster = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) map.set(p.id, p);
    for (const s of seasons) for (const p of getPlayersForSeason(s.id)) if (!map.has(p.id)) map.set(p.id, p);
    return map;
  }, [players, seasons, getPlayersForSeason]);

  const scopedMatches = scope === 'season' ? matches : allMatches;
  const scopedGoals = scope === 'season' ? goals : allGoals;
  const a = roster.get(aId);
  const b = bId ? roster.get(bId) : undefined;
  const h2h = useMemo(
    () => (bId ? getHeadToHead(scopedMatches, scopedGoals, aId, bId) : null),
    [scopedMatches, scopedGoals, aId, bId],
  );

  const swap = () => {
    if (!bId) return;
    setAId(bId);
    setBId(aId);
  };

  const pick = (id: string) => {
    if (picking === 'a') {
      if (id === bId) setBId(aId);
      setAId(id);
    } else {
      if (id === aId) setAId(bId ?? aId);
      setBId(id);
    }
    setPicking(null);
  };

  const ag = h2h?.against;
  const agTotal = ag ? Math.max(1, ag.played) : 1;

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-0.5 text-[15px] font-medium text-[var(--brand)] hover:underline"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={2.25} />
          Back
        </button>
        <div className="flex p-1 rounded-full bg-[var(--surface-2)] text-[13px] font-semibold">
          {(
            [
              ['season', `Season ${activeSeason.name}`],
              ['all', 'All time'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setScope(key)}
              className={`relative px-3.5 py-1.5 rounded-full transition-colors ${scope === key ? 'text-black' : 'text-[#a1a1a6]'}`}
            >
              {scope === key && (
                <motion.span
                  layoutId="h2h-scope"
                  className="absolute inset-0 rounded-full bg-[#f5f5f7]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Hero */}
      <motion.section
        className="pitch-hero mt-5 px-5 sm:px-12 pt-10 pb-8"
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease }}
      >
        <p className="eyebrow text-center">Head-to-head</p>

        <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-8 mt-6">
          <Side player={a} onPick={() => setPicking('a')} onOpen={() => onOpenPlayer(aId)} color={A_COLOR} />
          <div className="flex flex-col items-center gap-3 pt-8 sm:pt-10">
            <span className="text-[15px] font-semibold text-[#a1a1a6]">vs</span>
            <button
              type="button"
              onClick={swap}
              disabled={!bId}
              aria-label="Swap sides"
              className="w-9 h-9 rounded-full border border-white/20 flex items-center justify-center hover:bg-white/[0.06] transition disabled:opacity-30"
            >
              <ArrowLeftRight className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          <Side player={b} onPick={() => setPicking('b')} onOpen={() => bId && onOpenPlayer(bId)} color={B_COLOR} />
        </div>

        {ag && (
          <div className="max-w-xl mx-auto mt-10">
            <div className="tabular grid grid-cols-3 text-center">
              <Count value={ag.aWins} label="wins" />
              <Count value={ag.draws} label="draws" muted />
              <Count value={ag.bWins} label="wins" />
            </div>
            <div className="flex h-3 rounded-full overflow-hidden gap-[3px] mt-6 bg-white/[0.06]">
              <motion.span
                style={{ background: A_COLOR }}
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: ag.aWins / agTotal }}
                transition={{ duration: 0.9, ease, delay: 0.3 }}
              />
              <motion.span
                className="bg-[#48484a]"
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: ag.draws / agTotal }}
                transition={{ duration: 0.9, ease, delay: 0.3 }}
              />
              <motion.span
                style={{ background: B_COLOR }}
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: ag.bWins / agTotal }}
                transition={{ duration: 0.9, ease, delay: 0.3 }}
              />
            </div>
            <p className="tabular text-center text-[13px] text-[#a1a1a6] mt-3">
              {ag.played
                ? `${ag.played} ${ag.played === 1 ? 'match' : 'matches'} on opposite teams · goals ${ag.aGoals}–${ag.bGoals}`
                : 'Never played on opposite teams'}
            </p>
          </div>
        )}
      </motion.section>

      {h2h && a && b && (
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-5 mt-4 lg:mt-5"
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } }}
        >
          <Tile className="sm:col-span-2">
            <div className="flex items-baseline justify-between">
              <p className="eyebrow">Compared</p>
              <p className="text-[13px] text-[#a1a1a6]">
                <span className="text-[var(--brand)]">●</span> {a.name}
                <span className="ml-4 text-[var(--team-b)]">●</span> {b.name}
              </p>
            </div>
            <div className="mt-5 grid gap-x-10 gap-y-4 md:grid-cols-2">
              {statRows(h2h).map((row, i) => (
                <StatRow key={row.label} {...row} index={i} />
              ))}
            </div>
          </Tile>

          <Tile>
            <p className="eyebrow">As teammates</p>
            {h2h.together.played ? (
              <>
                <p className="tabular text-6xl font-extrabold tracking-[-0.04em] leading-none mt-3">
                  {Math.round(pointsShare(h2h.together) * 100)}%
                </p>
                <p className="text-[15px] text-[#a1a1a6] mt-2">of points won together</p>
                <ul className="tabular mt-5 space-y-2 text-[15px]">
                  <Row
                    label="Record"
                    value={`${h2h.together.wins}W ${h2h.together.draws}D ${h2h.together.losses}L`}
                  />
                  <Row label={`${firstName(a)} → ${firstName(b)}`} value={`${h2h.together.aToB} assists`} />
                  <Row label={`${firstName(b)} → ${firstName(a)}`} value={`${h2h.together.bToA} assists`} />
                </ul>
              </>
            ) : (
              <p className="text-sm text-[#a1a1a6] mt-3">Never played on the same team</p>
            )}
          </Tile>

          <Tile>
            <p className="eyebrow">Edge</p>
            <Edge h2h={h2h} a={a} b={b} />
          </Tile>

          <Tile className="sm:col-span-2">
            <p className="eyebrow">Matches together</p>
            {h2h.meetings.length === 0 ? (
              <p className="text-sm text-[#a1a1a6] mt-3">No shared matches yet</p>
            ) : (
              <ul className="tabular mt-2 text-[15px]">
                {h2h.meetings.slice(0, 8).map((m) => {
                  const detail = [lineText(firstName(a), m.aLine), lineText(firstName(b), m.bLine)].filter(Boolean).join(' · ');
                  const mvp = m.match.mvpId === aId ? a : m.match.mvpId === bId ? b : null;
                  return (
                    <li key={m.match.id} className="flex items-center gap-4 py-3 border-b border-white/[0.06] last:border-0">
                      <span className={`form-dot ${m.result} !w-2.5 !h-2.5 shrink-0`} aria-label={m.result} />
                      <span className="w-14 text-[#a1a1a6] shrink-0">{format(m.match.date, 'MMM d')}</span>
                      <span className="w-[4.5rem] shrink-0 text-[13px] text-[#a1a1a6]">
                        {m.type === 'vs' ? 'Opponents' : 'Teammates'}
                      </span>
                      <span className="font-semibold shrink-0">
                        {m.aScore}–{m.bScore}
                      </span>
                      <span className="flex-1 min-w-0 truncate text-[#a1a1a6] hidden sm:inline">{detail}</span>
                      {mvp && (
                        <span className="ml-auto px-2.5 py-1 rounded-full bg-[rgba(48,209,88,0.14)] text-[var(--brand)] text-xs font-semibold shrink-0">
                          MVP · {firstName(mvp)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-[13px] text-[#a1a1a6] mt-3">Result and score from {a.name}'s side.</p>
          </Tile>
        </motion.div>
      )}

      <PlayerPicker
        open={picking !== null}
        players={[...roster.values()]}
        excludeId={picking === 'a' ? bId : aId}
        onPick={pick}
        onClose={() => setPicking(null)}
      />
    </div>
  );
}

function firstName(p: Player) {
  return p.nickname || p.name.split(' ')[0];
}

function lineText(name: string, line: { goals: number; assists: number }) {
  const parts = [line.goals && `${line.goals}G`, line.assists && `${line.assists}A`].filter(Boolean);
  return parts.length ? `${name} ${parts.join(' ')}` : '';
}

const per = (n: number, played: number) => (played ? n / played : 0);

function statRows(h: HeadToHead) {
  const int = (v: number) => String(v);
  return [
    { label: 'Appearances', a: h.a.played, b: h.b.played, fmt: int },
    { label: 'Win rate', a: per(h.a.wins, h.a.played), b: per(h.b.wins, h.b.played), fmt: (v: number) => `${Math.round(v * 100)}%` },
    { label: 'Goals', a: h.a.goals, b: h.b.goals, fmt: int },
    { label: 'Assists', a: h.a.assists, b: h.b.assists, fmt: int },
    {
      label: 'G+A per match',
      a: per(h.a.goals + h.a.assists, h.a.played),
      b: per(h.b.goals + h.b.assists, h.b.played),
      fmt: (v: number) => v.toFixed(2),
    },
    { label: 'Saves', a: h.a.saves, b: h.b.saves, fmt: int },
    { label: 'MVP', a: h.a.mvps, b: h.b.mvps, fmt: int },
    { label: 'Avg rating', a: h.a.avgRating, b: h.b.avgRating, fmt: (v: number) => v.toFixed(1) },
  ];
}

function Side({
  player,
  color,
  onPick,
  onOpen,
}: {
  player?: Player;
  color: string;
  onPick: () => void;
  onOpen: () => void;
}) {
  return (
    <div className="flex flex-col items-center text-center min-w-0">
      {player ? (
        <button type="button" onClick={onOpen} aria-label={`Open ${player.name}`} className="rounded-full">
          <PlayerAvatar player={player} size={112} className="!w-20 !h-20 sm:!w-28 sm:!h-28 !text-3xl sm:!text-4xl" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onPick}
          className="w-20 h-20 sm:w-28 sm:h-28 rounded-full border border-dashed border-white/25 flex items-center justify-center text-[15px] text-[#a1a1a6] hover:bg-white/[0.04] transition"
        >
          Pick
        </button>
      )}
      <button
        type="button"
        onClick={onPick}
        className="mt-4 inline-flex items-center gap-1 max-w-full hover:opacity-80 transition"
      >
        <span className="text-xl sm:text-3xl font-extrabold tracking-[-0.03em] truncate">{player?.name ?? 'Choose player'}</span>
        <ChevronDown className="w-4 h-4 shrink-0 text-[#a1a1a6]" strokeWidth={2} />
      </button>
      <span className="mt-2 h-1 w-8 rounded-full" style={{ background: color }} />
    </div>
  );
}

function Count({ value, label, muted = false }: { value: number; label: string; muted?: boolean }) {
  return (
    <div>
      <p className={`text-5xl sm:text-6xl font-extrabold tracking-[-0.04em] leading-none ${muted ? 'text-[#a1a1a6]' : ''}`}>{value}</p>
      <p className="text-[13px] text-[#a1a1a6] mt-2">{label}</p>
    </div>
  );
}

function StatRow({
  label,
  a,
  b,
  fmt,
  index,
}: {
  label: string;
  a: number;
  b: number;
  fmt: (v: number) => string;
  index: number;
}) {
  const total = a + b;
  const share = total > 0 ? a / total : 0.5;
  return (
    <div>
      <div className="tabular flex items-baseline justify-between text-[15px]">
        <span className={a >= b ? 'font-bold' : 'text-[#a1a1a6]'}>{fmt(a)}</span>
        <span className="text-[13px] text-[#a1a1a6]">{label}</span>
        <span className={b >= a ? 'font-bold' : 'text-[#a1a1a6]'}>{fmt(b)}</span>
      </div>
      <div className="flex h-1.5 rounded-full overflow-hidden gap-[3px] mt-2 bg-[var(--surface-2)]">
        <motion.span
          style={{ background: A_COLOR, opacity: a >= b ? 1 : 0.35 }}
          initial={{ flexGrow: 0 }}
          animate={{ flexGrow: total > 0 ? share : 0 }}
          transition={{ duration: 0.8, ease, delay: 0.15 + index * 0.04 }}
        />
        <motion.span
          style={{ background: B_COLOR, opacity: b >= a ? 1 : 0.35 }}
          initial={{ flexGrow: 0 }}
          animate={{ flexGrow: total > 0 ? 1 - share : 0 }}
          transition={{ duration: 0.8, ease, delay: 0.15 + index * 0.04 }}
        />
      </div>
    </div>
  );
}

function Edge({ h2h, a, b }: { h2h: HeadToHead; a: Player; b: Player }) {
  const rows = statRows(h2h).filter((r) => r.label !== 'Appearances');
  const aPts = rows.filter((r) => r.a > r.b).length + (h2h.against.aWins > h2h.against.bWins ? 1 : 0);
  const bPts = rows.filter((r) => r.b > r.a).length + (h2h.against.bWins > h2h.against.aWins ? 1 : 0);
  const total = rows.length + 1;
  const leader = aPts === bPts ? null : aPts > bPts ? a : b;

  return (
    <>
      <p className="text-3xl font-extrabold tracking-[-0.03em] mt-3 truncate">{leader ? leader.name : 'Dead even'}</p>
      <p className="text-[15px] text-[#a1a1a6] mt-1">
        {leader ? `ahead in ${Math.max(aPts, bPts)} of ${total} categories` : `${aPts}–${bPts} across ${total} categories`}
      </p>
      <ul className="tabular mt-5 space-y-2 text-[15px]">
        <Row label={`${firstName(a)} categories`} value={String(aPts)} />
        <Row label={`${firstName(b)} categories`} value={String(bPts)} />
        <Row label="Level" value={String(total - aPts - bPts)} />
      </ul>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex justify-between gap-4">
      <span className="text-[#a1a1a6] truncate">{label}</span>
      <span className="shrink-0">{value}</span>
    </li>
  );
}

function Tile({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <motion.article
      className={`bento ${className}`}
      variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease } } }}
    >
      {children}
    </motion.article>
  );
}

function PlayerPicker({
  open,
  players,
  excludeId,
  onPick,
  onClose,
}: {
  open: boolean;
  players: Player[];
  excludeId: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const list = players
    .filter((p) => p.id !== excludeId)
    .filter((p) => `${p.name} ${p.nickname ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => (x.status === y.status ? x.name.localeCompare(y.name) : x.status === 'active' ? -1 : 1));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="w-full sm:max-w-md max-h-[75vh] flex flex-col glass rounded-t-[2rem] sm:rounded-[2rem] p-5 shadow-2xl"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.25, ease }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="font-bold text-lg tracking-tight">Choose player</p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2.5">
              <Search className="w-4 h-4 text-[#a1a1a6]" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search"
                className="bg-transparent outline-none flex-1 text-[15px]"
              />
            </label>
            <ul className="mt-2 overflow-y-auto divide-y divide-white/10">
              {list.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onPick(p.id)} className="w-full flex items-center gap-3 py-2.5 text-left hover:opacity-80">
                    <PlayerAvatar player={p} size={36} />
                    <span className="flex-1 min-w-0 font-semibold truncate">{p.name}</span>
                    <span className="text-[13px] text-[#a1a1a6]">{p.position ?? ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
