import { motion } from 'motion/react';
import { format } from 'date-fns';
import { ChevronLeft, Swords } from 'lucide-react';
import { getChemistry, getFormSeries } from '../../lib/rivalry';
import { FormChart } from './rivalry/FormChart';
import { ChemistryPanel } from './rivalry/ChemistryPanel';
import { useData } from '../../contexts/DataContext';
import { PlayerStatsLine } from '../../types';
import { getPlayerAwardCounts } from '../../lib/matchAwards';
import { getSavePoints, getTotalPoints } from '../../lib/playerStats';
import { getPlayerCurrentStreak, getPlayerMvpCount, getPlayerRecentForm } from '../../lib/storyStats';
import { compareMatchesDesc } from '../../lib/matchOrder';

interface PlayerProfileScreenProps {
  playerId: string;
  seasonId?: string;
  onBack: () => void;
  onCompare?: (playerId: string, rivalId?: string) => void;
}

const positionShort: Record<string, string> = {
  Forward: 'FWD',
  Midfielder: 'MID',
  Defender: 'DEF',
  Goalkeeper: 'GK',
};

const ease = [0.22, 1, 0.36, 1] as const;

export function PlayerProfileScreen({ playerId, seasonId, onBack, onCompare }: PlayerProfileScreenProps) {
  const { players: activePlayers, matches: activeMatches, goals: activeGoals, allMatches, allGoals, activeSeason, seasons, getPlayersForSeason } = useData();
  const viewedSeason = seasons.find((season) => season.id === seasonId) ?? activeSeason;
  const players = seasonId ? getPlayersForSeason(viewedSeason.id) : activePlayers;
  const matches = seasonId ? allMatches.filter((match) => match.seasonId === viewedSeason.id) : activeMatches;
  const viewedMatchIds = new Set(matches.map((match) => match.id));
  const goals = seasonId ? allGoals.filter((goal) => viewedMatchIds.has(goal.matchId)) : activeGoals;
  const player = players.find((p) => p.id === playerId);

  if (!player) {
    return (
      <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
        <BackButton onBack={onBack} />
        <p className="text-[#a1a1a6] mt-6">Player not found</p>
      </div>
    );
  }

  const playerMatches = matches
    .filter(
      (m) =>
        m.status === 'completed' &&
        (m.teamA.playerIds.includes(playerId) || m.teamB.playerIds.includes(playerId)),
    )
    .sort(compareMatchesDesc);
  const recentForm = getPlayerRecentForm(matches, playerId, 5);
  const formSeries = getFormSeries(matches, goals, playerId, 10);
  const chemistry = getChemistry(matches, goals, playerId, 2);
  const playersById = new Map(players.map((p) => [p.id, p]));
  const streak = getPlayerCurrentStreak(matches, playerId);
  const mvpCount = getPlayerMvpCount(matches, playerId);
  const awardCounts = getPlayerAwardCounts(matches, playerId);
  const manualStatsAdjustment = player.manualStatsAdjustment;
  const hasManualAdjustment = hasNonZeroStatAdjustment(manualStatsAdjustment);
  const totalPoints = getTotalPoints(player);
  const winRate = player.matchesPlayed > 0 ? `${Math.round((player.wins / player.matchesPlayed) * 100)}%` : '—';
  const contribution =
    player.matchesPlayed > 0 ? ((player.totalGoals + player.totalAssists) / player.matchesPlayed).toFixed(2) : '0.00';
  const recordTotal = Math.max(1, player.wins + player.draws + player.losses);
  const streakWord = { W: 'win', D: 'draw', L: 'loss' } as const;

  const cardStats = [
    { label: 'GOL', value: player.totalGoals },
    { label: 'AST', value: player.totalAssists },
    { label: 'SAV', value: player.totalSaves },
    { label: 'APP', value: player.matchesPlayed },
    { label: 'WIN', value: winRate },
    { label: 'OTK', value: player.cancellations, warn: player.cancellations > 0 },
  ];

  const awards = [
    { label: 'Baller', value: awardCounts.scorer },
    { label: 'Wizard', value: awardCounts.assist },
    { label: 'Brick Wall', value: awardCounts.goalkeeper },
    { label: 'MVP', value: Math.max(mvpCount, awardCounts.mvp) },
  ];

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <BackButton onBack={onBack} />
        {onCompare && (
          <button
            type="button"
            onClick={() => onCompare(playerId)}
            className="inline-flex items-center gap-1.5 text-[15px] font-medium text-[var(--brand)] hover:underline"
          >
            <Swords className="w-4 h-4" strokeWidth={2} />
            Head-to-head
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-4 lg:gap-5 mt-5 items-start">
        {/* Player card */}
        <motion.section
          aria-label="Player card"
          className="relative overflow-hidden w-full lg:w-[380px] shrink-0 rounded-[2.25rem] p-8 border border-white/10"
          style={{ background: 'linear-gradient(160deg, #1a3a24 0%, #0b140e 45%, #050505 100%)' }}
          initial={{ opacity: 0, y: 16, rotateX: 8 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={{ duration: 0.6, ease }}
        >
          <div className="flex justify-between items-start">
            <div>
              <div className="tabular text-7xl font-extrabold tracking-[-0.05em] leading-[0.9]">{totalPoints}</div>
              <div className="text-xs font-semibold tracking-[0.1em] text-[var(--brand)] mt-1.5">TOTAL PTS</div>
              <div className="text-xl font-bold mt-4">
                {player.position ? positionShort[player.position] ?? player.position : '—'}
              </div>
            </div>
            <div className="text-right">
              <span className="inline-block px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold">
                {player.status === 'active' ? 'Active' : 'Inactive'}
              </span>
              <p className="text-xs text-[#a1a1a6] mt-2">Sezona {viewedSeason.name}</p>
            </div>
          </div>
          <div className="w-44 h-44 mx-auto mt-2 rounded-full bg-white/[0.06] overflow-hidden flex items-center justify-center text-6xl font-extrabold text-white/50">
            {player.avatar ? (
              <img src={player.avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              player.name.charAt(0).toUpperCase()
            )}
          </div>
          <h1 className="text-center text-4xl font-extrabold tracking-[-0.04em] mt-6">{player.name}</h1>
          <p className="text-center text-[15px] text-[#a1a1a6] mt-1">
            {player.nickname ? `"${player.nickname}"` : ' '}
          </p>
          <div className="tabular grid grid-cols-3 gap-x-2 gap-y-4 mt-7 pt-6 border-t border-white/[0.12] text-center">
            {cardStats.map((s) => (
              <div key={s.label}>
                <div className={`text-[26px] font-extrabold ${s.warn ? 'text-[#ff9f0a]' : ''}`}>{s.value}</div>
                <div className="text-xs tracking-[0.06em] text-[#a1a1a6]">{s.label}</div>
              </div>
            ))}
          </div>
        </motion.section>

        {/* Detail bento */}
        <motion.div
          className="flex-1 min-w-0 basis-[520px] grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-5 content-start"
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } }}
        >
          <Tile>
            <p className="eyebrow">Current form</p>
            {recentForm.length > 0 ? (
              <div className="flex gap-2 mt-4">
                {recentForm.map(({ match, result }) => (
                  <span
                    key={match.id}
                    className={`form-dot ${result} !w-7 !h-7`}
                    title={`${format(match.date, 'MMM dd')} · ${result}`}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#a1a1a6] mt-3">No recent form yet</p>
            )}
            <p className="text-[15px] text-[#a1a1a6] mt-4">
              Streak{' '}
              <span className="text-[var(--foreground)] font-semibold">
                {streak.type !== 'none' && streak.count > 0
                  ? `${streak.count} ${streakWord[streak.type]}${streak.count === 1 ? '' : streak.type === 'L' ? 'es' : 's'}`
                  : '—'}
              </span>
            </p>
          </Tile>

          <Tile>
            <p className="eyebrow">Contribution / match</p>
            <p className="tabular text-6xl font-extrabold tracking-[-0.04em] leading-none mt-3">{contribution}</p>
            <p className="text-[15px] text-[#a1a1a6] mt-2">goals + assists per game</p>
          </Tile>

          <Tile>
            <p className="eyebrow">Match record</p>
            <div className="flex h-3 rounded-full overflow-hidden gap-[3px] mt-5 bg-[var(--surface-2)]">
              <motion.span
                className="bg-[var(--brand)]"
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: player.wins / recordTotal }}
                transition={{ duration: 0.9, ease }}
              />
              <motion.span
                className="bg-[#48484a]"
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: player.draws / recordTotal }}
                transition={{ duration: 0.9, ease }}
              />
              <motion.span
                className="bg-[#ff453a]"
                initial={{ flexGrow: 0 }}
                animate={{ flexGrow: player.losses / recordTotal }}
                transition={{ duration: 0.9, ease }}
              />
            </div>
            <div className="tabular flex justify-between mt-3 text-[15px]">
              <span><b>{player.wins}</b> <span className="text-[#a1a1a6]">W</span></span>
              <span><b>{player.draws}</b> <span className="text-[#a1a1a6]">D</span></span>
              <span><b>{player.losses}</b> <span className="text-[#a1a1a6]">L</span></span>
            </div>
          </Tile>

          <Tile>
            <p className="eyebrow">Points breakdown</p>
            <ul className="tabular mt-3 space-y-2 text-[15px]">
              <Row label="Goals + assists" value={`+${player.totalGoals + player.totalAssists}`} />
              <Row label="Appearances" value={`+${player.matchesPlayed}`} />
              <Row label="Save points" value={`+${getSavePoints(player.totalSaves)}`} />
              <Row label="Otkazao penalty" value={`−${player.cancellations}`} warn={player.cancellations > 0} />
            </ul>
          </Tile>

          <Tile className="sm:col-span-2">
            <p className="eyebrow">Form</p>
            <FormChart series={formSeries} />
          </Tile>

          <Tile className="sm:col-span-2">
            <div className="flex items-baseline justify-between">
              <p className="eyebrow">Chemistry</p>
              <p className="text-[13px] text-[#a1a1a6]">% of points won together</p>
            </div>
            <ChemistryPanel
              report={chemistry}
              playersById={playersById}
              onOpenRival={(id) => onCompare?.(playerId, id)}
            />
          </Tile>

          <Tile className="sm:col-span-2">
            <p className="eyebrow">Weekly awards</p>
            <div className="tabular grid grid-cols-4 gap-2 mt-4">
              {awards.map((a) => (
                <div key={a.label} className="rounded-2xl bg-[var(--surface-2)] px-3 py-3 text-center">
                  <p className={`text-2xl font-extrabold ${a.value > 0 ? 'text-[#ffd60a]' : ''}`}>{a.value}</p>
                  <p className="text-xs text-[#a1a1a6] mt-0.5 truncate">{a.label}</p>
                </div>
              ))}
            </div>
          </Tile>

          {hasManualAdjustment && (
            <Tile className="sm:col-span-2">
              <p className="eyebrow">Manual adjustments</p>
              <p className="text-sm text-[#a1a1a6] mt-1">Layered on top of match-derived stats.</p>
              <div className="tabular grid grid-cols-4 gap-2 mt-4 text-sm">
                {(
                  [
                    ['Goals', manualStatsAdjustment?.totalGoals],
                    ['Assists', manualStatsAdjustment?.totalAssists],
                    ['Saves', manualStatsAdjustment?.totalSaves],
                    ['Otkazao', manualStatsAdjustment?.cancellations],
                    ['Apps', manualStatsAdjustment?.matchesPlayed],
                    ['Wins', manualStatsAdjustment?.wins],
                    ['Draws', manualStatsAdjustment?.draws],
                    ['Losses', manualStatsAdjustment?.losses],
                  ] as const
                ).map(([label, raw]) => {
                  const value = raw ?? 0;
                  return (
                    <div key={label} className="rounded-xl bg-[var(--surface-2)] px-3 py-2">
                      <p className="text-[11px] uppercase tracking-wide text-[#a1a1a6]">{label}</p>
                      <p className="font-bold">{value > 0 ? `+${value}` : value}</p>
                    </div>
                  );
                })}
              </div>
            </Tile>
          )}

          <Tile className="sm:col-span-2">
            <p className="eyebrow">Recent matches</p>
            {playerMatches.length === 0 ? (
              <p className="text-sm text-[#a1a1a6] mt-3">No matches played yet</p>
            ) : (
              <ul className="tabular mt-2 text-[15px]">
                {playerMatches.slice(0, 5).map((match) => {
                  const isTeamA = match.teamA.playerIds.includes(playerId);
                  const ps = (isTeamA ? match.teamA.score : match.teamB.score) ?? 0;
                  const os = (isTeamA ? match.teamB.score : match.teamA.score) ?? 0;
                  const result = ps > os ? 'W' : ps === os ? 'D' : 'L';
                  const g = goals.filter((x) => x.matchId === match.id && x.scorerId === playerId && !x.ownGoal).length;
                  const a = goals.filter((x) => x.matchId === match.id && x.assistId === playerId).length;
                  const contributionText = [g && `${g} ${g === 1 ? 'goal' : 'goals'}`, a && `${a} ${a === 1 ? 'assist' : 'assists'}`]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <li key={match.id} className="flex items-center gap-4 py-3 border-b border-white/[0.06] last:border-0">
                      <span className={`form-dot ${result} !w-2.5 !h-2.5 shrink-0`} aria-label={result} />
                      <span className="w-14 text-[#a1a1a6] shrink-0">{format(match.date, 'MMM d')}</span>
                      <span className="flex-1 min-w-0 truncate">
                        {match.teamA.name || 'Team A'} {match.teamA.score ?? 0}–{match.teamB.score ?? 0}{' '}
                        <span className="text-[var(--team-b)]">{match.teamB.name || 'Team B'}</span>
                      </span>
                      {contributionText && <span className="text-[#a1a1a6] hidden sm:inline">{contributionText}</span>}
                      {match.mvpId === playerId && (
                        <span className="px-2.5 py-1 rounded-full bg-[rgba(48,209,88,0.14)] text-[var(--brand)] text-xs font-semibold">
                          MVP
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Tile>
        </motion.div>
      </div>
    </div>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex items-center gap-0.5 text-[15px] font-medium text-[var(--brand)] hover:underline"
    >
      <ChevronLeft className="w-4 h-4" strokeWidth={2.25} />
      Back
    </button>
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

function Row({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <li className="flex justify-between">
      <span className="text-[#a1a1a6]">{label}</span>
      <span className={warn ? 'text-[#ff9f0a]' : ''}>{value}</span>
    </li>
  );
}

function hasNonZeroStatAdjustment(stats?: PlayerStatsLine) {
  if (!stats) return false;

  return Object.values(stats).some((value) => value !== 0);
}
