import { useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import { useData } from '../../contexts/DataContext';
import { getPlayerAwardCounts } from '../../lib/matchAwards';
import { getTotalPoints } from '../../lib/playerStats';
import { getPlayerRecentForm } from '../../lib/storyStats';
import type { Player } from '../../types';
import { DuoBoard } from './rivalry/DuoBoard';

type LeaderboardTab =
  | 'goals'
  | 'assists'
  | 'saves'
  | 'total'
  | 'matches'
  | 'cancellations'
  | 'awardScorer'
  | 'awardAssist'
  | 'awardGoalkeeper'
  | 'awardMvp';

interface LeaderboardScreenProps {
  onSelectPlayer?: (id: string) => void;
  onOpenDuo?: (aId: string, bId: string) => void;
}

const tabs: Array<{ id: LeaderboardTab; label: string; unit: string }> = [
  { id: 'total', label: 'Total points', unit: 'pts' },
  { id: 'goals', label: 'Goals', unit: 'goals' },
  { id: 'assists', label: 'Assists', unit: 'assists' },
  { id: 'saves', label: 'Saves', unit: 'saves' },
  { id: 'matches', label: 'Matches', unit: 'played' },
  { id: 'cancellations', label: 'Otkazao', unit: 'times' },
  { id: 'awardScorer', label: 'Baller', unit: 'awards' },
  { id: 'awardAssist', label: 'Wizard', unit: 'awards' },
  { id: 'awardGoalkeeper', label: 'Brick Wall', unit: 'awards' },
  { id: 'awardMvp', label: 'Menace', unit: 'awards' },
];

const medal = ['#ffd60a', '#d1d1d6', '#ff9f0a'];

export function LeaderboardScreen({ onSelectPlayer, onOpenDuo }: LeaderboardScreenProps) {
  const { players, matches, goals, activeSeason } = useData();
  const [activeTab, setActiveTab] = useState<LeaderboardTab>('total');

  const completedCount = matches.filter((m) => m.status === 'completed').length;

  const valueFor = (player: Player, tab: LeaderboardTab) => {
    switch (tab) {
      case 'goals':
        return player.totalGoals;
      case 'assists':
        return player.totalAssists;
      case 'saves':
        return player.totalSaves;
      case 'matches':
        return player.matchesPlayed;
      case 'cancellations':
        return player.cancellations;
      case 'awardScorer':
        return getPlayerAwardCounts(matches, player.id).scorer;
      case 'awardAssist':
        return getPlayerAwardCounts(matches, player.id).assist;
      case 'awardGoalkeeper':
        return getPlayerAwardCounts(matches, player.id).goalkeeper;
      case 'awardMvp':
        return getPlayerAwardCounts(matches, player.id).mvp;
      default:
        return getTotalPoints(player);
    }
  };

  const sorted = [...players].sort((a, b) => valueFor(b, activeTab) - valueFor(a, activeTab));
  const activeMeta = tabs.find((t) => t.id === activeTab)!;

  const topScorer = [...players].sort((a, b) => b.totalGoals - a.totalGoals)[0];
  const topAssister = [...players].sort((a, b) => b.totalAssists - a.totalAssists)[0];
  const bestGoalkeeper = [...players]
    .filter((p) => p.position === 'Goalkeeper')
    .sort((a, b) => b.totalSaves - a.totalSaves)[0];
  const bestOverall = [...players].sort((a, b) => getTotalPoints(b) - getTotalPoints(a))[0];

  const leaders = [
    { label: 'Best overall', player: bestOverall, stat: bestOverall ? `${getTotalPoints(bestOverall)} pts` : '', hero: true },
    { label: 'Top scorer', player: topScorer, stat: topScorer ? `${topScorer.totalGoals} goals` : '' },
    { label: 'Top assister', player: topAssister, stat: topAssister ? `${topAssister.totalAssists} assists` : '' },
    { label: 'Top goalkeeper', player: bestGoalkeeper, stat: bestGoalkeeper ? `${bestGoalkeeper.totalSaves} saves` : '' },
  ];

  const columns: Array<{ key: LeaderboardTab | 'awards'; label: string; get: (p: Player) => number }> = [
    { key: 'matches', label: 'MP', get: (p) => p.matchesPlayed },
    { key: 'goals', label: 'G', get: (p) => p.totalGoals },
    { key: 'assists', label: 'A', get: (p) => p.totalAssists },
    { key: 'saves', label: 'S', get: (p) => p.totalSaves },
    { key: 'cancellations', label: 'OTK', get: (p) => p.cancellations },
    {
      key: 'awards',
      label: 'Awards',
      get: (p) => Object.values(getPlayerAwardCounts(matches, p.id)).reduce((sum, n) => sum + n, 0),
    },
    { key: 'total', label: 'PTS', get: (p) => getTotalPoints(p) },
  ];
  const isAwardTab = activeTab.startsWith('award');
  const rowGrid = 'grid grid-cols-[2.5rem_minmax(0,1fr)_auto] md:grid-cols-[2.5rem_minmax(0,1fr)_5.5rem_repeat(7,3.25rem)] items-center gap-x-2';

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <p className="eyebrow px-1">
        Season {activeSeason.name} · after {completedCount} {completedCount === 1 ? 'match' : 'matches'}
      </p>
      <h1 className="page-title mt-2 px-1">Table</h1>

      {players.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 mt-8">
          {leaders.map((c, i) => (
            <motion.button
              key={c.label}
              type="button"
              onClick={() => c.player && onSelectPlayer?.(c.player.id)}
              className="bento text-left !p-5 lg:!p-6"
              style={c.hero ? { background: 'linear-gradient(160deg, #1a3a24 0%, #0d0d0f 60%)' } : undefined}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className={`eyebrow ${c.hero ? '!text-[var(--brand)]' : ''}`}>{c.label}</p>
              <p className="text-xl lg:text-2xl font-bold tracking-tight mt-2 truncate">{c.player?.name ?? '—'}</p>
              <p className="tabular text-sm text-[#a1a1a6] mt-0.5">{c.stat || ' '}</p>
            </motion.button>
          ))}
        </div>
      )}

      <LayoutGroup id="leaderboard">
        <div role="tablist" aria-label="Sort by" className="segmented mt-8">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
              >
                {active && (
                  <motion.span
                    layoutId="leaderboard-tab"
                    className="segmented-thumb"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="bento !p-0 mt-4 overflow-hidden">
          <div className={`${rowGrid} px-4 md:px-6 pt-5 pb-3 eyebrow !text-[11px]`}>
            <span>#</span>
            <span>Player</span>
            <span className="text-right md:hidden">{activeMeta.unit}</span>
            <span className="hidden md:block text-right">Form</span>
            {columns.map((c) => (
              <span
                key={c.key}
                className={`hidden md:block text-right ${
                  c.key === activeTab || (c.key === 'awards' && isAwardTab) ? '!text-[var(--foreground)]' : ''
                }`}
              >
                {c.label}
              </span>
            ))}
          </div>

          {sorted.length === 0 ? (
            <p className="text-center text-[#a1a1a6] py-12">No players yet</p>
          ) : (
            <motion.ol layout className="tabular">
              <AnimatePresence initial={false}>
                {sorted.map((player, index) => {
                  const rank = index + 1;
                  const form = getPlayerRecentForm(matches, player.id, 5);
                  return (
                    <motion.li
                      key={player.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 36 }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(player.id)}
                        className={`${rowGrid} w-full text-left px-4 md:px-6 py-3 border-t border-white/[0.06] hover:bg-white/[0.03] transition-colors`}
                      >
                        <span className="font-bold" style={{ color: medal[index] ?? '#a1a1a6' }}>
                          {rank}
                        </span>
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 shrink-0 rounded-full bg-[#2c2c2e] overflow-hidden flex items-center justify-center text-sm font-bold">
                            {player.avatar ? (
                              <img src={player.avatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                              player.name.charAt(0).toUpperCase()
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-semibold truncate">{player.name}</span>
                            <span className="block text-xs text-[#a1a1a6] truncate md:hidden">{player.position || '—'}</span>
                          </span>
                        </span>
                        <span className="md:hidden text-right text-lg font-extrabold">{valueFor(player, activeTab)}</span>
                        <span className="hidden md:flex justify-end gap-1" aria-label={`Form: ${form.map((f) => f.result).join(' ')}`}>
                          {form.map((f) => (
                            <span key={f.match.id} className={`form-dot ${f.result} !w-2 !h-2`} />
                          ))}
                        </span>
                        {columns.map((c) => {
                          const highlighted = c.key === activeTab || (c.key === 'awards' && isAwardTab);
                          const value = c.key === 'awards' && isAwardTab ? valueFor(player, activeTab) : c.get(player);
                          return (
                            <span
                              key={c.key}
                              className={`hidden md:block text-right ${
                                c.key === 'total' ? 'font-extrabold text-[17px]' : ''
                              } ${highlighted ? 'text-[var(--brand)] font-bold' : c.key === 'total' ? '' : 'text-[#d1d1d6]'} ${
                                c.key === 'cancellations' && player.cancellations > 0 && !highlighted ? '!text-[#ff9f0a]' : ''
                              }`}
                            >
                              {value}
                            </span>
                          );
                        })}
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ol>
          )}
        </div>
      </LayoutGroup>

      <p className="text-[13px] text-[#a1a1a6] mt-4 px-1">
        PTS = goals + assists + appearances + save points − Otkazao.
        {isAwardTab ? ' Awards column shows the selected award.' : ''}
      </p>

      <DuoBoard players={players} matches={matches} goals={goals} onOpenDuo={(a, b) => onOpenDuo?.(a, b)} />
    </div>
  );
}
