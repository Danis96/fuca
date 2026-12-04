import { motion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import { useData } from '../../contexts/DataContext';
import { useAuth } from '../../contexts/AuthContext';
import { getTotalPoints } from '../../lib/playerStats';
import {
  getBestPartnership,
  getBiggestWin,
  getDailyStoryFeed,
  getLatestWeeklyAwardWinners,
  getPlayerRecentForm,
  getTopFormPlayer,
} from '../../lib/storyStats';
import type { Match, Player } from '../../types';
import { compareMatchesAsc, compareMatchesDesc } from '../../lib/matchOrder';

interface DashboardHomeProps {
  onNavigate?: (page: string) => void;
  onOpenRsvp?: (matchId: string) => void;
}

const ease = [0.22, 1, 0.36, 1] as const;

export function DashboardHome({ onNavigate, onOpenRsvp }: DashboardHomeProps) {
  const { players, matches, goals, activeSeason } = useData();
  const { userProfile } = useAuth();

  const completed = matches
    .filter((m) => m.status === 'completed')
    .sort(compareMatchesDesc);
  const upcomingMatch = matches
    .filter((m) => m.status === 'scheduled')
    .sort(compareMatchesAsc)[0];
  const lastMatch = completed[0];

  const activePlayers = players.filter((p) => p.status === 'active');
  const topScorer = [...players].sort((a, b) => b.totalGoals - a.totalGoals)[0];
  const topFormPlayer = getTopFormPlayer(players, matches, goals);
  const biggestWin = getBiggestWin(matches);
  const bestPartnership = getBestPartnership(players, matches, goals);
  const latestWeeklyAwards = getLatestWeeklyAwardWinners(players, matches);
  const dailyStoryFeed = getDailyStoryFeed(players, matches, goals);
  const table = [...players].sort((a, b) => getTotalPoints(b) - getTotalPoints(a)).slice(0, 3);
  const maxPoints = Math.max(1, ...table.map((p) => getTotalPoints(p)));

  const playerName = (id?: string) => players.find((p) => p.id === id)?.name ?? 'Unknown';
  const firstName = userProfile?.displayName?.split(' ')[0];

  const lastMatchScorers = lastMatch
    ? Object.values(
        goals
          .filter((g) => g.matchId === lastMatch.id)
          .reduce<Record<string, { name: string; team: 'A' | 'B'; minutes: string[]; count: number }>>((acc, g) => {
            const key = `${g.team}-${g.ownGoal ? 'og' : g.scorerId ?? 'unknown'}`;
            const name = g.ownGoal ? 'Own goal' : playerName(g.scorerId);
            acc[key] ??= { name, team: g.team, minutes: [], count: 0 };
            acc[key].count += 1;
            if (g.minute != null) acc[key].minutes.push(`${g.minute}'`);
            return acc;
          }, {}),
      ).sort((a, b) => b.count - a.count)
    : [];

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <motion.p
        className="eyebrow mb-2 px-1"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        Season {activeSeason.name}
        {firstName ? ` · Welcome back, ${firstName}` : ''}
      </motion.p>

      <NextMatchHero
        match={upcomingMatch}
        onOpenRsvp={onOpenRsvp}
        onNavigate={onNavigate}
      />

      <motion.div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5 mt-4 lg:mt-5"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.15 } } }}
      >
        {/* Last match */}
        <Bento className="sm:col-span-2 lg:row-span-2 flex flex-col">
          <p className="eyebrow">
            Last match{lastMatch ? ` · ${format(lastMatch.date, 'MMM d')}` : ''}
          </p>
          {lastMatch ? (
            <>
              <div className="flex items-center justify-between gap-3 my-8">
                <TeamLabel match={lastMatch} side="A" />
                <div className="tabular text-7xl sm:text-8xl font-extrabold tracking-[-0.05em] leading-none whitespace-nowrap">
                  <CountUp value={lastMatch.teamA.score ?? 0} />
                  <span className="text-[#48484a] mx-3">–</span>
                  <span className="text-[var(--team-b)]">
                    <CountUp value={lastMatch.teamB.score ?? 0} />
                  </span>
                </div>
                <TeamLabel match={lastMatch} side="B" />
              </div>
              {lastMatchScorers.length > 0 && (
                <ul className="border-t border-white/10 pt-5 space-y-3 text-[15px]">
                  {lastMatchScorers.map((s) => (
                    <li key={`${s.team}-${s.name}`} className="flex justify-between gap-4">
                      <span className={s.team === 'B' ? 'text-[var(--team-b)]' : ''}>
                        {s.name}
                        <span className="text-[#a1a1a6]"> · {s.count} {s.count === 1 ? 'goal' : 'goals'}</span>
                      </span>
                      <span className="tabular text-[#a1a1a6]">{s.minutes.join('  ')}</span>
                    </li>
                  ))}
                </ul>
              )}
              <LinkButton className="mt-auto pt-6" onClick={() => onNavigate?.('matches')}>
                All matches
              </LinkButton>
            </>
          ) : (
            <EmptyText>No completed matches yet.</EmptyText>
          )}
        </Bento>

        {/* Top scorer */}
        <Bento className="sm:col-span-2 flex items-center gap-6">
          {topScorer && (
            <span
              aria-hidden="true"
              className="tabular absolute -right-2 -bottom-12 text-[200px] font-extrabold leading-none tracking-[-0.06em] text-white/[0.04] select-none"
            >
              {topScorer.totalGoals}
            </span>
          )}
          <Avatar player={topScorer} size="w-20 h-20 text-2xl" />
          <div className="relative min-w-0">
            <p className="eyebrow">Top scorer</p>
            <p className="text-3xl font-bold tracking-tight mt-1 truncate">{topScorer?.name ?? '—'}</p>
            {topScorer && (
              <p className="tabular text-[15px] text-[#a1a1a6] mt-1">
                <span className="text-[var(--brand)] font-semibold">{topScorer.totalGoals} goals</span> ·{' '}
                {topScorer.totalAssists} assists
              </p>
            )}
          </div>
        </Bento>

        {/* In form */}
        <Bento>
          <p className="eyebrow">In form</p>
          {topFormPlayer?.player ? (
            <>
              <p className="text-2xl font-bold tracking-tight mt-2 truncate">{topFormPlayer.player.name}</p>
              <FormDots player={topFormPlayer.player} matches={matches} />
            </>
          ) : (
            <EmptyText>Play more matches to unlock form.</EmptyText>
          )}
        </Bento>

        {/* Played */}
        <Bento>
          <p className="eyebrow">Played</p>
          <p className="tabular text-6xl font-extrabold tracking-[-0.04em] leading-none mt-3">
            <CountUp value={completed.length} />
          </p>
          <p className="text-sm text-[#a1a1a6] mt-2">
            matches · {activePlayers.length} players
          </p>
        </Bento>

        {/* Table rings */}
        <Bento className="sm:col-span-2">
          <div className="flex items-baseline justify-between">
            <p className="eyebrow">Table</p>
            <LinkButton onClick={() => onNavigate?.('leaderboard')}>See all</LinkButton>
          </div>
          {table.length > 0 ? (
            <>
              <div className="flex justify-around gap-4 mt-6 flex-wrap">
                {table.map((player, i) => {
                  const points = getTotalPoints(player);
                  const attendance = completed.length ? player.matchesPlayed / completed.length : 0;
                  return (
                    <div key={player.id} className="text-center">
                      <Rings
                        outer={points / maxPoints}
                        inner={attendance}
                        label={`${player.name}: ${points} points, ${Math.round(attendance * 100)}% attendance`}
                      />
                      <p className="font-semibold text-[15px] mt-2.5">
                        {i + 1} · {player.name}
                      </p>
                      <p className="tabular text-[13px] text-[#a1a1a6]">{points} pts</p>
                    </div>
                  );
                })}
              </div>
              <p className="text-[13px] text-[#a1a1a6] text-center mt-5">
                <span className="text-[var(--brand)]">●</span> Points
                <span className="ml-4 text-[var(--team-b)]">●</span> Attendance
              </p>
            </>
          ) : (
            <EmptyText>No players yet.</EmptyText>
          )}
        </Bento>

        {/* Best duo + biggest win */}
        <Bento className="sm:col-span-2">
          <p className="eyebrow">Best duo</p>
          {bestPartnership?.players[0] && bestPartnership.players[1] ? (
            <div className="flex items-center mt-5">
              <Avatar player={bestPartnership.players[0]} size="w-14 h-14" ring />
              <Avatar player={bestPartnership.players[1]} size="w-14 h-14 -ml-3.5" ring />
              <div className="ml-4 min-w-0">
                <p className="text-xl font-bold tracking-tight truncate">
                  {bestPartnership.players[0].name} + {bestPartnership.players[1].name}
                </p>
                <p className="tabular text-sm text-[#a1a1a6]">
                  {bestPartnership.linkedGoals} goal combos · {bestPartnership.wins} wins together
                </p>
              </div>
            </div>
          ) : (
            <EmptyText>Needs assisted goals to find chemistry.</EmptyText>
          )}
          <div className="border-t border-white/10 mt-6 pt-5">
            <p className="eyebrow">Biggest win</p>
            {biggestWin ? (
              <p className="tabular text-xl font-bold mt-2">
                {biggestWin.match.teamA.name || 'Team A'} {biggestWin.match.teamA.score ?? 0}–
                {biggestWin.match.teamB.score ?? 0} {biggestWin.match.teamB.name || 'Team B'}
                <span className="text-sm text-[#a1a1a6] font-normal"> · {format(biggestWin.match.date, 'MMM d')}</span>
              </p>
            ) : (
              <EmptyText>No result yet.</EmptyText>
            )}
          </div>
        </Bento>

        {/* Weekly awards */}
        <Bento className="sm:col-span-2">
          <p className="eyebrow">
            Weekly awards{latestWeeklyAwards ? ` · ${format(latestWeeklyAwards.match.date, 'MMM d')}` : ''}
          </p>
          {latestWeeklyAwards ? (
            <ul className="mt-4 divide-y divide-white/10">
              {latestWeeklyAwards.items.map((item) => (
                <li key={item.key} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-[13px] text-[#a1a1a6]">{item.title}</p>
                    <p className="font-semibold truncate">{item.winner?.name ?? 'No winner'}</p>
                  </div>
                  <Avatar player={item.winner ?? undefined} size="w-10 h-10 text-sm" />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyText>Record a match result to crown winners.</EmptyText>
          )}
        </Bento>

        {/* Story feed */}
        <Bento className="sm:col-span-2">
          <p className="eyebrow">Today's stories</p>
          {dailyStoryFeed.length > 0 ? (
            <ul className="mt-4 divide-y divide-white/10">
              {dailyStoryFeed.map((item) => (
                <li key={item.id} className="py-3">
                  <p className="font-semibold leading-snug text-balance">{item.headline}</p>
                  <p className="text-sm text-[#a1a1a6] mt-0.5">{item.subline}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyText>No stories yet.</EmptyText>
          )}
        </Bento>
      </motion.div>
    </div>
  );
}

/* ---------- Hero ---------- */

function getKickoff(match: Match) {
  if (match.kickoffAtIso) return new Date(match.kickoffAtIso);
  const kickoff = new Date(match.date);
  const [h, m] = (match.time || '').split(':').map(Number);
  if (!Number.isNaN(h)) kickoff.setHours(h, Number.isNaN(m) ? 0 : m, 0, 0);
  return kickoff;
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

function NextMatchHero({
  match,
  onOpenRsvp,
  onNavigate,
}: {
  match?: Match;
  onOpenRsvp?: (matchId: string) => void;
  onNavigate?: (page: string) => void;
}) {
  const now = useNow(30_000);
  const kickoff = match ? getKickoff(match) : null;
  const diff = kickoff ? Math.max(0, kickoff.getTime() - now) : 0;
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const confirmed = match?.rsvps?.filter((r) => r.status === 'in').length ?? 0;

  return (
    <motion.section
      className="pitch-hero px-6 py-14 sm:px-16 sm:py-20 text-center"
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease }}
    >
      <PitchLines />
      <div className="relative">
        <p className="eyebrow !text-[var(--brand)]">Next match</p>
        {match && kickoff ? (
          <>
            <h1 className="mt-4 text-5xl sm:text-7xl lg:text-[88px] font-extrabold tracking-[-0.045em] leading-none">
              {format(kickoff, 'EEEE, MMM d')}
            </h1>
            <p className="mt-4 text-lg sm:text-xl text-[#a1a1a6]">
              {format(kickoff, 'HH:mm')} · {match.location}
            </p>
            <div className="tabular flex justify-center gap-2.5 sm:gap-3 mt-10">
              <CountdownTile value={days} label="Days" />
              <CountdownTile value={hours} label="Hours" />
              <CountdownTile value={minutes} label="Min" />
            </div>
            <div className="flex justify-center gap-3 mt-10 flex-wrap">
              <button type="button" className="btn-primary" onClick={() => onOpenRsvp?.(match.id)}>
                RSVP
              </button>
              <button type="button" className="btn-ghost" onClick={() => onNavigate?.('matches')}>
                Match details
              </button>
            </div>
            <p className="tabular text-sm text-[#a1a1a6] mt-5">
              {confirmed} {confirmed === 1 ? 'player' : 'players'} confirmed
            </p>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-5xl sm:text-7xl font-extrabold tracking-[-0.045em] leading-none">
              No match scheduled
            </h1>
            <p className="mt-4 text-lg text-[#a1a1a6]">The pitch is quiet. For now.</p>
            <button type="button" className="btn-primary mt-10" onClick={() => onNavigate?.('matches')}>
              Go to matches
            </button>
          </>
        )}
      </div>
    </motion.section>
  );
}

function PitchLines() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 520"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full opacity-[0.09]"
    >
      <g fill="none" stroke="#fff" strokeWidth="2">
        <rect x="40" y="40" width="1120" height="440" rx="4" />
        <line x1="600" y1="40" x2="600" y2="480" />
        <circle cx="600" cy="260" r="90" />
        <rect x="40" y="150" width="130" height="220" />
        <rect x="1030" y="150" width="130" height="220" />
      </g>
    </svg>
  );
}

function CountdownTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="countdown-tile">
      <div className="text-4xl sm:text-5xl font-bold tracking-[-0.03em]">{String(value).padStart(2, '0')}</div>
      <div className="text-[11px] uppercase tracking-[0.1em] text-[#a1a1a6] mt-1">{label}</div>
    </div>
  );
}

/* ---------- Building blocks ---------- */

function Bento({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <motion.article
      className={`bento ${className}`}
      variants={{
        hidden: { opacity: 0, y: 18 },
        show: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
      }}
      whileHover={{ y: -3, transition: { type: 'spring', stiffness: 400, damping: 30 } }}
    >
      {children}
    </motion.article>
  );
}

function TeamLabel({ match, side }: { match: Match; side: 'A' | 'B' }) {
  const team = side === 'A' ? match.teamA : match.teamB;
  const other = side === 'A' ? match.teamB : match.teamA;
  const won = (team.score ?? 0) > (other.score ?? 0);
  return (
    <div className="flex-1 min-w-0 text-center">
      <p className={`font-semibold truncate ${side === 'B' ? 'text-[var(--team-b)]' : ''}`}>
        {team.name || `Team ${side}`}
      </p>
      <p className="text-[13px] text-[#a1a1a6] mt-1">{won ? 'Winner' : ' '}</p>
    </div>
  );
}

function FormDots({ player, matches }: { player: Player; matches: Match[] }) {
  const form = getPlayerRecentForm(matches, player.id, 5);
  const words = { W: 'win', D: 'draw', L: 'loss' } as const;
  return (
    <div
      role="img"
      aria-label={`Last ${form.length}: ${form.map((f) => words[f.result]).join(', ')}`}
      className="flex gap-1.5 mt-4"
    >
      {form.map((f) => (
        <span key={f.match.id} className={`form-dot ${f.result}`} />
      ))}
    </div>
  );
}

function Rings({ outer, inner, label }: { outer: number; inner: number; label: string }) {
  const ring = (r: number, value: number, color: string, delay: number) => {
    const c = 2 * Math.PI * r;
    return (
      <>
        <circle cx="56" cy="56" r={r} fill="none" stroke="#1c1c1e" strokeWidth="12" />
        <motion.circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, value))) }}
          transition={{ duration: 1.1, ease, delay }}
          transform="rotate(-90 56 56)"
        />
      </>
    );
  };
  return (
    <svg role="img" aria-label={label} width="112" height="112" viewBox="0 0 112 112" className="mx-auto">
      {ring(48, outer, 'var(--brand)', 0.3)}
      {ring(32, inner, 'var(--team-b)', 0.45)}
    </svg>
  );
}

function Avatar({
  player,
  size,
  ring = false,
}: {
  player?: { name: string; avatar?: string } | null;
  size: string;
  ring?: boolean;
}) {
  return (
    <div
      className={`${size} shrink-0 rounded-full overflow-hidden bg-[#2c2c2e] flex items-center justify-center font-bold ${
        ring ? 'border-[3px] border-[var(--surface)]' : ''
      }`}
    >
      {player?.avatar ? (
        <img src={player.avatar} alt="" className="w-full h-full object-cover" />
      ) : (
        player?.name.charAt(0).toUpperCase() ?? '—'
      )}
    </div>
  );
}

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const duration = 700;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}

function LinkButton({
  children,
  onClick,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-0.5 text-[15px] font-medium text-[var(--brand)] hover:underline self-start ${className}`}
    >
      {children}
      <ChevronRight className="w-4 h-4" strokeWidth={2} />
    </button>
  );
}

function EmptyText({ children }: { children: ReactNode }) {
  return <p className="text-sm text-[#a1a1a6] mt-3">{children}</p>;
}
