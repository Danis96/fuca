import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, CalendarDays, Check, Medal, MapPin, Plus, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { Match, Player, Season } from '../../types';
import { getTotalPoints } from '../../lib/playerStats';
import { uploadToImageKit } from '../../lib/imagekit';
import { compareMatchesDesc } from '../../lib/matchOrder';

interface SeasonsScreenProps {
  onSelectPlayer?: (id: string, seasonId: string) => void;
}

function getNextSeasonName(season: Season) {
  return `${String(season.endYear).slice(-2)}/${String(season.endYear + 1).slice(-2)}`;
}

function rankPlayers(players: Player[]) {
  return [...players]
    .filter((player) =>
      player.matchesPlayed > 0 ||
      player.totalGoals > 0 ||
      player.totalAssists > 0 ||
      player.totalSaves > 0 ||
      player.cancellations > 0 ||
      getTotalPoints(player) !== 0
    )
    .sort((a, b) =>
      getTotalPoints(b) - getTotalPoints(a) ||
      b.totalGoals - a.totalGoals ||
      b.totalAssists - a.totalAssists ||
      b.wins - a.wins ||
      a.name.localeCompare(b.name)
    );
}

export function SeasonsScreen({ onSelectPlayer }: SeasonsScreenProps) {
  const { isAdmin } = useAuth();
  const {
    seasons,
    activeSeason,
    allMatches,
    allGoals,
    getPlayersForSeason,
    startNewSeason,
    updateSeasonAwards,
    updateSeasonPodiumImage,
  } = useData();
  const [selectedSeasonId, setSelectedSeasonId] = useState(activeSeason.id);
  const [pendingSeasonId, setPendingSeasonId] = useState<string | null>(null);
  const [showStartModal, setShowStartModal] = useState(false);
  const [showSeasonMatches, setShowSeasonMatches] = useState(false);

  useEffect(() => {
    if (pendingSeasonId) {
      if (seasons.some((season) => season.id === pendingSeasonId)) {
        setSelectedSeasonId(pendingSeasonId);
        setPendingSeasonId(null);
      }
      return;
    }
    if (!seasons.some((season) => season.id === selectedSeasonId)) {
      setSelectedSeasonId(activeSeason.id);
    }
  }, [activeSeason.id, pendingSeasonId, seasons, selectedSeasonId]);

  const selectedSeason = seasons.find((season) => season.id === selectedSeasonId) ?? activeSeason;
  const seasonMatches = allMatches.filter((match) => match.seasonId === selectedSeason.id);
  const completedMatches = seasonMatches.filter((match) => match.status === 'completed');
  const seasonMatchIds = new Set(seasonMatches.map((match) => match.id));
  const seasonGoals = allGoals.filter((goal) => seasonMatchIds.has(goal.matchId));
  const seasonPlayers = getPlayersForSeason(selectedSeason.id);
  const standings = useMemo(() => rankPlayers(seasonPlayers), [seasonPlayers]);
  const playerOfSeason = seasonPlayers.find(
    (player) => player.id === selectedSeason.awards.playerOfTheSeasonId
  );
  const currentLeader = standings[0];
  const teamOfSeason = selectedSeason.awards.teamOfTheSeasonPlayerIds
    .map((id) => seasonPlayers.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player));

  const hero = playerOfSeason ?? currentLeader;
  const isLive = selectedSeason.status === 'active';

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="px-1">
          <p className="eyebrow">Season archive</p>
          <h1 className="page-title mt-2">Seasons</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {seasons.map((season) => {
            const selected = season.id === selectedSeason.id;
            return (
              <button
                type="button"
                key={season.id}
                onClick={() => setSelectedSeasonId(season.id)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm transition-colors ${
                  selected
                    ? 'bg-[#f5f5f7] text-black font-semibold'
                    : 'bg-[var(--surface-2)] text-[var(--foreground)] hover:bg-[var(--surface-3)]'
                }`}
              >
                {season.status === 'active' && <span className="w-2 h-2 rounded-full bg-[var(--brand)]" />}
                {season.name}
                {season.status === 'active' ? ' · Live' : ''}
              </button>
            );
          })}
          {isAdmin && (
            <button type="button" onClick={() => setShowStartModal(true)} className="btn-primary !py-2.5 !px-5">
              <Plus className="w-4 h-4" strokeWidth={2.25} />
              New season
            </button>
          )}
        </div>
      </header>

      <motion.section
        key={selectedSeason.id}
        className="relative overflow-hidden mt-8 rounded-[2.25rem] border border-white/[0.08] p-7 sm:p-12 flex flex-wrap items-center gap-8 lg:gap-10"
        style={{
          background: isLive
            ? 'radial-gradient(100% 120% at 100% 0%, #0f2a18 0%, #050806 45%, #000 100%)'
            : 'radial-gradient(100% 120% at 100% 0%, #3a2d05 0%, #120e02 45%, #000 100%)',
        }}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex-1 basis-[380px] min-w-0">
          <p className="eyebrow" style={{ color: isLive ? 'var(--brand)' : '#ffd60a' }}>
            {isLive ? 'Live season' : 'Completed · Full time'}
          </p>
          <h2 className="text-5xl sm:text-7xl lg:text-[80px] font-extrabold tracking-[-0.05em] leading-none mt-3">
            Sezona {selectedSeason.name}
          </h2>
          <p className="text-[#a1a1a6] mt-3">
            {isLive
              ? 'Standings update automatically after every completed match.'
              : 'Final record from the completed season.'}
          </p>
          <div className="tabular flex flex-wrap gap-8 sm:gap-10 mt-8">
            <button type="button" onClick={() => setShowSeasonMatches(true)} className="text-left group" title="View all matches and results">
              <div className="text-4xl font-extrabold tracking-[-0.03em] group-hover:text-[var(--brand)] transition-colors">
                {seasonMatches.length}
              </div>
              <div className="text-[13px] text-[#a1a1a6]">Matches ›</div>
            </button>
            <div>
              <div className="text-4xl font-extrabold tracking-[-0.03em]">{standings.length}</div>
              <div className="text-[13px] text-[#a1a1a6]">Players</div>
            </div>
            <div>
              <div className="text-4xl font-extrabold tracking-[-0.03em]">{seasonGoals.length}</div>
              <div className="text-[13px] text-[#a1a1a6]">Goals</div>
            </div>
          </div>
        </div>

        <div
          className="w-full sm:w-[300px] shrink-0 rounded-[1.75rem] p-7 text-center bg-white/[0.05] border"
          style={{ borderColor: playerOfSeason ? 'rgba(255,214,10,0.25)' : 'rgba(255,255,255,0.08)' }}
        >
          <p className="eyebrow" style={{ color: playerOfSeason ? '#ffd60a' : undefined }}>
            {playerOfSeason ? 'Player of the Season' : 'Current points leader'}
          </p>
          {hero ? (
            <button type="button" onClick={() => onSelectPlayer?.(hero.id, selectedSeason.id)} className="block w-full mt-4">
              <div
                className="w-28 h-28 mx-auto rounded-full bg-[#2c2c2e] overflow-hidden flex items-center justify-center text-4xl font-extrabold"
                style={{ boxShadow: playerOfSeason ? '0 0 0 4px rgba(255,214,10,0.5)' : '0 0 0 4px rgba(255,255,255,0.1)' }}
              >
                {hero.avatar ? <img src={hero.avatar} alt="" className="w-full h-full object-cover" /> : hero.name.charAt(0).toUpperCase()}
              </div>
              <p className="text-[28px] font-extrabold tracking-[-0.03em] mt-4 truncate">{hero.name}</p>
              <p className="tabular text-sm text-[#a1a1a6]">
                {getTotalPoints(hero)} pts · {playerOfSeason ? 'Official selection' : 'Leader'}
              </p>
            </button>
          ) : (
            <p className="text-sm text-[#a1a1a6] mt-4">No player data yet.</p>
          )}
          {isAdmin && standings.length > 0 && (
            <div className="mt-4">
              <PlayerOfSeasonSelect
                players={standings}
                value={selectedSeason.awards.playerOfTheSeasonId ?? ''}
                onChange={async (playerId) => {
                  try {
                    await updateSeasonAwards(selectedSeason.id, {
                      ...selectedSeason.awards,
                      playerOfTheSeasonId: playerId || undefined,
                    });
                    toast.success('Player of the Season updated.');
                  } catch (error) {
                    console.error(error);
                    toast.error('Could not update the season award.');
                  }
                }}
              />
            </div>
          )}
        </div>
      </motion.section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 mt-4 lg:mt-5">
        <article className="bento">
          <div className="flex items-baseline justify-between gap-3">
            <p className="eyebrow">Team of the Season</p>
            {isAdmin && standings.length > 0 && (
              <TeamOfSeasonEditor
                players={standings}
                selectedIds={selectedSeason.awards.teamOfTheSeasonPlayerIds}
                onSave={async (ids) => {
                  try {
                    await updateSeasonAwards(selectedSeason.id, {
                      ...selectedSeason.awards,
                      teamOfTheSeasonPlayerIds: ids,
                    });
                    toast.success('Team of the Season saved.');
                  } catch (error) {
                    console.error(error);
                    toast.error('Could not save Team of the Season.');
                  }
                }}
              />
            )}
          </div>
          {teamOfSeason.length > 0 ? (
            <TeamPitch
              players={teamOfSeason}
              onSelect={(id) => onSelectPlayer?.(id, selectedSeason.id)}
            />
          ) : (
            <div className="mt-4 rounded-2xl bg-[var(--surface-2)] px-4 py-10 text-center text-sm text-[#a1a1a6]">
              {isAdmin ? 'Choose the players who made the season’s best squad.' : 'Team not selected yet.'}
            </div>
          )}
        </article>

        <article className="bento !px-0 !pb-2">
          <div className="px-7">
            <p className="eyebrow">{isLive ? 'Live standings' : 'Final standings'}</p>
            <p className="text-[13px] text-[#a1a1a6] mt-1">−1 per Otkazao · ties: goals, assists, wins</p>
          </div>
          {standings.length > 0 ? (
            <ol className="tabular mt-3 text-[15px]">
              {standings.map((player, index) => (
                <li key={player.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPlayer?.(player.id, selectedSeason.id)}
                    className="w-full flex items-center gap-3 px-7 py-3 border-t border-white/[0.06] hover:bg-white/[0.03] text-left"
                  >
                    <span className="w-6 font-bold" style={{ color: ['#ffd60a', '#d1d1d6', '#ff9f0a'][index] ?? '#a1a1a6' }}>
                      {index + 1}
                    </span>
                    <PlayerAvatar player={player} />
                    <span className="flex-1 min-w-0 font-semibold truncate">{player.name}</span>
                    <span className="hidden sm:inline w-12 text-right text-[#a1a1a6]">{player.totalGoals} G</span>
                    <span className="hidden sm:inline w-12 text-right text-[#a1a1a6]">{player.totalAssists} A</span>
                    <span className={`hidden sm:inline w-16 text-right ${player.cancellations > 0 ? 'text-[#ff9f0a]' : 'text-[#a1a1a6]'}`}>
                      {player.cancellations} OTK
                    </span>
                    <span className="w-10 text-right font-extrabold">{getTotalPoints(player)}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-7 py-10 text-center text-[#a1a1a6]">No completed matches in this season yet.</p>
          )}
        </article>
      </div>

      <div className="mt-4 lg:mt-5">
        <SeasonPodiumPhoto season={selectedSeason} isAdmin={isAdmin} onUpdate={updateSeasonPodiumImage} />
      </div>

      <AnimatePresence>
        {showSeasonMatches && (
          <SeasonMatchesModal
            season={selectedSeason}
            matches={seasonMatches}
            onClose={() => setShowSeasonMatches(false)}
          />
        )}
        {showStartModal && (
          <StartSeasonModal
            suggestedName={getNextSeasonName(activeSeason)}
            activeSeason={activeSeason}
            scheduledMatchCount={allMatches.filter(
              (match) => match.seasonId === activeSeason.id && match.status === 'scheduled'
            ).length}
            onClose={() => setShowStartModal(false)}
            onStart={async (name) => {
              const newSeasonId = await startNewSeason(name);
              setPendingSeasonId(newSeasonId);
              setShowStartModal(false);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

const pitchRows: Record<string, number> = { Forward: 16, Midfielder: 40, Defender: 64, Goalkeeper: 86 };

function TeamPitch({ players, onSelect }: { players: Player[]; onSelect: (id: string) => void }) {
  const rows = new Map<number, Player[]>();
  for (const player of players) {
    const y = pitchRows[player.position ?? ''] ?? 40;
    rows.set(y, [...(rows.get(y) ?? []), player]);
  }
  return (
    <div
      className="relative mt-4 h-[380px] rounded-2xl overflow-hidden"
      style={{ background: 'linear-gradient(180deg, #0c2414 0%, #08180d 100%)' }}
    >
      <svg aria-hidden="true" viewBox="0 0 400 380" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-[0.18]">
        <g fill="none" stroke="#fff" strokeWidth="1.5">
          <rect x="12" y="12" width="376" height="356" />
          <line x1="12" y1="190" x2="388" y2="190" />
          <circle cx="200" cy="190" r="44" />
          <rect x="120" y="300" width="160" height="68" />
          <rect x="120" y="12" width="160" height="68" />
        </g>
      </svg>
      {[...rows.entries()].flatMap(([y, row]) =>
        row.map((player, i) => (
          <motion.button
            type="button"
            key={player.id}
            onClick={() => onSelect(player.id)}
            className="absolute w-24 -translate-x-1/2 -translate-y-1/2 text-center"
            style={{ left: `${((i + 1) / (row.length + 1)) * 100}%`, top: `${y}%` }}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 22, delay: 0.05 * i }}
          >
            <span className="mx-auto w-12 h-12 rounded-full bg-[#f5f5f7] text-black overflow-hidden flex items-center justify-center font-extrabold shadow-lg">
              {player.avatar ? <img src={player.avatar} alt="" className="w-full h-full object-cover" /> : player.name.charAt(0).toUpperCase()}
            </span>
            <span className="block mt-1.5 text-[13px] font-semibold truncate">{player.name}</span>
          </motion.button>
        )),
      )}
    </div>
  );
}

function SeasonPodiumPhoto({
  season,
  isAdmin,
  onUpdate,
}: {
  season: Season;
  isAdmin: boolean;
  onUpdate: (seasonId: string, imageUrl?: string) => Promise<void>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const uploadPhoto = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Podium photo must be under 10MB.');
      return;
    }

    setUploading(true);
    try {
      const imageUrl = await uploadToImageKit(file, 'season-podium');
      await onUpdate(season.id, imageUrl);
      toast.success('Season podium photo uploaded.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not upload the podium photo.');
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    try {
      await onUpdate(season.id);
      setPreviewOpen(false);
      toast.success('Season podium photo removed.');
    } catch (error) {
      console.error(error);
      toast.error('Could not remove the podium photo.');
    }
  };

  return (
    <>
      <div className="bento !p-0 overflow-hidden">
        <div className="flex flex-col gap-3 p-7 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div>
              <p className="eyebrow">Season podium</p>
              <p className="text-sm text-[#a1a1a6] mt-1">One photo featuring the season's top three places.</p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadPhoto(file);
                  event.target.value = '';
                }}
              />
              {season.podiumImage && (
                <button
                  type="button"
                  onClick={() => void removePhoto()}
                  disabled={uploading}
                  className="btn-danger-soft inline-flex items-center gap-2 px-3 disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading…' : season.podiumImage ? 'Replace photo' : 'Upload photo'}
              </button>
            </div>
          )}
        </div>

        {season.podiumImage ? (
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="group relative block w-full overflow-hidden bg-black/25 text-left"
            title="Open podium photo"
          >
            <img
              src={season.podiumImage}
              alt={`Top three places for season ${season.name}`}
              className="max-h-[34rem] w-full object-contain transition-transform duration-300 group-hover:scale-[1.01]"
            />
            <span className="absolute bottom-4 right-4 rounded-full border border-white/15 bg-black/65 px-3 py-1.5 text-xs text-white/80 backdrop-blur">
              View full photo
            </span>
          </button>
        ) : (
          <div className="flex min-h-44 flex-col items-center justify-center px-5 py-10 text-center">
            <Medal className="mb-3 h-8 w-8 text-gray-600" />
            <p className="font-medium text-gray-400">No podium photo yet</p>
            <p className="mt-1 text-sm text-gray-600">
              {isAdmin ? 'Upload one photo showing first, second and third place.' : 'The top-three photo will appear here.'}
            </p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {previewOpen && season.podiumImage && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => event.target === event.currentTarget && setPreviewOpen(false)}
          >
            <button type="button" onClick={() => setPreviewOpen(false)} className="icon-action absolute right-5 top-5">
              <X className="h-5 w-5" />
            </button>
            <img
              src={season.podiumImage}
              alt={`Top three places for season ${season.name}`}
              className="max-h-[90vh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function SeasonMatchesModal({ season, matches, onClose }: { season: Season; matches: Match[]; onClose: () => void }) {
  const sortedMatches = [...matches].sort(compareMatchesDesc);

  return (
    <ModalShell onClose={onClose}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <div className="pill mb-3"><CalendarDays className="h-3 w-3" /> Season {season.name}</div>
          <h3 className="text-2xl font-bold">All matches & results</h3>
          <p className="mt-1 text-sm text-gray-500">{matches.length} fixtures recorded in this season.</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      {sortedMatches.length > 0 ? (
        <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
          {sortedMatches.map((match) => {
            const completed = match.status === 'completed';
            const cancelled = match.status === 'cancelled';
            return (
              <div key={match.id} className="rounded-2xl bg-[var(--surface-2)] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm text-gray-400">
                    <Calendar className="h-4 w-4 text-[var(--brand)]" />
                    <span>{formatSeasonMatchDate(match.date)}</span>
                    {match.time && <span className="text-gray-600">· {match.time}</span>}
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                    completed
                      ? 'bg-[var(--surface-3)] text-[#a1a1a6]'
                      : cancelled
                        ? 'bg-rose-400/10 text-rose-300'
                        : 'bg-[rgba(48,209,88,0.14)] text-[var(--brand)]'
                  }`}>
                    {completed ? 'Full time' : match.status}
                  </span>
                </div>

                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                  <p className="truncate text-right font-semibold">{match.teamA.name || 'Team A'}</p>
                  <div className="tabular min-w-20 px-3 py-1 text-center">
                    {completed ? (
                      <span className="text-2xl font-extrabold tracking-[-0.03em]">{match.teamA.score ?? 0} – {match.teamB.score ?? 0}</span>
                    ) : (
                      <span className="text-sm font-bold text-gray-500">VS</span>
                    )}
                  </div>
                  <p className="truncate font-semibold text-[var(--team-b)]">{match.teamB.name || 'Team B'}</p>
                </div>

                {match.location && (
                  <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-gray-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {match.location}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/10 px-5 py-12 text-center">
          <CalendarDays className="mx-auto mb-3 h-8 w-8 text-gray-600" />
          <p className="text-gray-500">No matches have been added to this season.</p>
        </div>
      )}
    </ModalShell>
  );
}

function formatSeasonMatchDate(date: Date) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function PlayerAvatar({ player, size = 'md' }: { player: Player; size?: 'sm' | 'md' | 'lg' }) {
  const className = size === 'lg' ? 'w-16 h-16 text-xl' : size === 'sm' ? 'w-7 h-7 text-xs' : 'w-10 h-10 text-sm';
  return (
    <div className={`${className} shrink-0 rounded-full overflow-hidden bg-[#2c2c2e] text-[var(--foreground)] flex items-center justify-center font-bold`}>
      {player.avatar ? <img src={player.avatar} alt="" className="w-full h-full object-cover" /> : player.name.charAt(0).toUpperCase()}
    </div>
  );
}

function PlayerOfSeasonSelect({ players, value, onChange }: { players: Player[]; value: string; onChange: (value: string) => void }) {
  return (
    <select
      aria-label="Select Player of the Season"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="field-input !py-2 text-sm"
    >
      <option value="">Auto: points leader</option>
      {players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
    </select>
  );
}

function TeamOfSeasonEditor({ players, selectedIds, onSave }: { players: Player[]; selectedIds: string[]; onSave: (ids: string[]) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [draftIds, setDraftIds] = useState(selectedIds);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraftIds(selectedIds), [selectedIds]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary !px-3.5 !py-1.5 text-[13px]">Edit team</button>
      <AnimatePresence>
        {open && (
          <ModalShell onClose={() => setOpen(false)}>
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h3 className="text-2xl font-bold">Team of the Season</h3>
                <p className="text-sm text-gray-500 mt-1">Select the players for the season’s ideal squad.</p>
              </div>
              <CloseButton onClick={() => setOpen(false)} />
            </div>
            <div className="max-h-[52vh] overflow-y-auto space-y-2 pr-1">
              {players.map((player) => {
                const selected = draftIds.includes(player.id);
                return (
                  <button
                    type="button"
                    key={player.id}
                    onClick={() => setDraftIds((ids) => selected ? ids.filter((id) => id !== player.id) : [...ids, player.id])}
                    className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left ${selected ? 'border-[rgba(48,209,88,0.35)] bg-[rgba(48,209,88,0.08)]' : 'border-transparent bg-[var(--surface-2)]'}`}
                  >
                    <PlayerAvatar player={player} />
                    <div className="flex-1">
                      <p className="font-semibold">{player.name}</p>
                      <p className="text-xs text-gray-500">{getTotalPoints(player)} pts · {player.matchesPlayed} matches</p>
                    </div>
                    <span className={`w-6 h-6 rounded-full border flex items-center justify-center ${selected ? 'bg-[var(--brand)] border-[var(--brand)] text-black' : 'border-white/20'}`}>
                      {selected && <Check className="w-4 h-4" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-white/8">
              <p className="text-sm text-gray-500">{draftIds.length} selected</p>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  await onSave(draftIds);
                  setSaving(false);
                  setOpen(false);
                }}
                className="btn-primary px-5 py-2.5 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save team'}
              </button>
            </div>
          </ModalShell>
        )}
      </AnimatePresence>
    </>
  );
}

function StartSeasonModal({ suggestedName, activeSeason, scheduledMatchCount, onClose, onStart }: { suggestedName: string; activeSeason: Season; scheduledMatchCount: number; onClose: () => void; onStart: (name: string) => Promise<void> }) {
  const [name, setName] = useState(suggestedName);
  const [starting, setStarting] = useState(false);

  return (
    <ModalShell onClose={onClose}>
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <div className="pill mb-3"><Plus className="w-3 h-3" /> New chapter</div>
          <h3 className="text-2xl font-bold">Start a new season</h3>
          <p className="text-sm text-gray-500 mt-1">Sezona {activeSeason.name} will be archived and all active stats will start from zero.</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      {scheduledMatchCount > 0 && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-100 mb-4">
          There {scheduledMatchCount === 1 ? 'is' : 'are'} {scheduledMatchCount} scheduled {scheduledMatchCount === 1 ? 'match' : 'matches'} in the current season. Finish, cancel or delete {scheduledMatchCount === 1 ? 'it' : 'them'} first.
        </div>
      )}

      <label className="block text-sm font-medium mb-2" htmlFor="new-season-name">Season name</label>
      <div className="flex items-center rounded-xl bg-[var(--surface-2)] focus-within:ring-2 focus-within:ring-[var(--brand)]/40">
        <span className="pl-4 text-gray-500">Sezona</span>
        <input
          id="new-season-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="26/27"
          className="min-w-0 flex-1 bg-transparent px-2 py-3 outline-none"
          autoFocus
        />
      </div>
      <p className="text-xs text-gray-500 mt-2">Use the format 26/27. Players remain; matches, points and awards begin fresh.</p>

      <div className="flex justify-end gap-3 mt-6">
        <button type="button" onClick={onClose} className="btn-secondary px-4 py-2.5">Cancel</button>
        <button
          type="button"
          disabled={starting || scheduledMatchCount > 0}
          onClick={async () => {
            setStarting(true);
            try {
              await onStart(name);
              toast.success(`Sezona ${name.trim()} is now active.`);
            } catch (error) {
              console.error(error);
              toast.error(error instanceof Error ? error.message : 'Could not start the new season.');
              setStarting(false);
            }
          }}
          className="btn-primary px-5 py-2.5 disabled:opacity-50"
        >
          {starting ? 'Starting…' : 'Archive & start'}
        </button>
      </div>
    </ModalShell>
  );
}

function ModalShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <motion.div
        className="modal-panel !block w-full max-w-xl p-6 overflow-y-auto"
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="icon-action shrink-0"><X className="w-4 h-4" /></button>;
}
