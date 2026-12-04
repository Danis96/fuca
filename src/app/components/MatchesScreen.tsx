import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Match, Goal, SaveEntry, Player, MatchAwards, MatchRsvpStatus } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import {
  Plus,
  Calendar,
  MapPin,
  Users,
  CheckCircle,
  XCircle,
  Trash2,
  Trophy,
  Clock,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowRightLeft,
  ClipboardCheck,
  Shuffle,
  Sparkles,
  Shield,
  Copy,
  Mail,
  Award,
  Pencil,
  ChevronDown,
  Beaker,
  UserMinus,
  Camera,
  Upload,
} from 'lucide-react';
import {
  format,
  formatDistanceToNowStrict,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameDay,
  isSameMonth,
  isBefore,
  startOfDay,
} from 'date-fns';
import { toast } from 'sonner';
import {
  formatMatchEmailDate,
  sendMatchRecapEmails,
  sendMatchReminderEmails,
  sendMatchScheduleEmails,
  sendTeamAssignmentEmails,
} from '../../lib/teamNotifications';
import { DEFAULT_MATCH_AWARDS, getAwardWinners, getResolvedMatchAwards } from '../../lib/matchAwards';
import { getSavePoints, getSuggestedMvpId, normalizePlayerStats } from '../../lib/playerStats';
import { MatchRecapCard } from './MatchRecapCard';
import { PostGamePhoto } from './PostGamePhoto';
import { resolvePostGamePhotoPath } from '../../lib/postGamePhotos';
import { uploadToImageKit } from '../../lib/imagekit';

const MATCH_DEV_ENV_STORAGE_KEY = 'fuca.match-dev-env';

interface DevEmailSandboxState {
  enabled: boolean;
  recipientPlayerIds: string[];
}

interface MatchDraftPreset {
  date: Date | null;
  time: string;
  location: string;
  notes: string;
  awards?: MatchAwards;
}

const EMPTY_DEV_EMAIL_SANDBOX: DevEmailSandboxState = {
  enabled: false,
  recipientPlayerIds: [],
};

const DUMMY_MATCH_PRESET: MatchDraftPreset = {
  date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
  time: '19:00',
  location: 'Dev Arena',
  notes: 'Dummy match for recap and notification testing. Safe to edit or delete.',
};

function getMatchRsvpUrl(matchId: string) {
  return `${window.location.origin}${window.location.pathname}?rsvp=1&match=${encodeURIComponent(matchId)}`;
}

function getMatchStartIso(date: Date, time: string) {
  const [hours, minutes] = time.split(':').map((value) => Number.parseInt(value, 10));
  const matchStart = new Date(date);
  matchStart.setHours(Number.isFinite(hours) ? hours : 0, Number.isFinite(minutes) ? minutes : 0, 0, 0);
  return matchStart.toISOString();
}

function getKickoffDateForMatch(match: Match) {
  const kickoff = match.kickoffAtIso ? new Date(match.kickoffAtIso) : new Date(getMatchStartIso(match.date, match.time));
  return Number.isNaN(kickoff.getTime()) ? null : kickoff;
}

function getCountdownLabel(match: Match) {
  const kickoff = getKickoffDateForMatch(match);
  if (!kickoff) return 'Kickoff time unavailable';
  if (kickoff.getTime() <= Date.now()) return 'Kickoff time has passed';
  return formatDistanceToNowStrict(kickoff, { addSuffix: true });
}

async function resendMatchInvites(match: Pick<Match, 'id' | 'date' | 'time' | 'location' | 'notes'>, players: Player[]) {
  const recipients = players
    .filter((player) => player.status === 'active')
    .map((player) => ({
      name: player.name || 'Player',
      email: player.email ?? '',
    }));

  return sendMatchScheduleEmails({
    matchId: match.id,
    date: formatMatchEmailDate(match.date),
    time: match.time,
    location: match.location,
    notes: match.notes,
    rsvpUrl: getMatchRsvpUrl(match.id),
    eventStartIso: getMatchStartIso(match.date, match.time),
    eventTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    recipients,
  });
}

function loadDevEmailSandboxState() {
  if (typeof window === 'undefined') return EMPTY_DEV_EMAIL_SANDBOX;

  try {
    const raw = window.localStorage.getItem(MATCH_DEV_ENV_STORAGE_KEY);
    if (!raw) return EMPTY_DEV_EMAIL_SANDBOX;

    const parsed = JSON.parse(raw) as Partial<DevEmailSandboxState>;
    return {
      enabled: parsed.enabled === true,
      recipientPlayerIds: Array.isArray(parsed.recipientPlayerIds)
        ? parsed.recipientPlayerIds.filter((value): value is string => typeof value === 'string')
        : [],
    };
  } catch {
    return EMPTY_DEV_EMAIL_SANDBOX;
  }
}

function saveDevEmailSandboxState(state: DevEmailSandboxState) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(MATCH_DEV_ENV_STORAGE_KEY, JSON.stringify(state));
}

function filterRecipientsForSandbox<T extends { email: string }>(
  recipients: T[],
  allowedEmails: Set<string>,
) {
  return recipients.filter((recipient) => allowedEmails.has(recipient.email.trim().toLowerCase()));
}

export function MatchesScreen() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const { matches, players, activeSeason, addMatch, deleteMatch } = useData();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [createMatchPreset, setCreateMatchPreset] = useState<MatchDraftPreset | null>(null);
  const [devEmailSandbox, setDevEmailSandbox] = useState<DevEmailSandboxState>(loadDevEmailSandboxState);
  const [view, setView] = useState<'upcoming' | 'results'>('upcoming');
  const viewTouched = useRef(false);

  const upcomingMatches = matches.filter((m) => m.status === 'scheduled');
  const completedMatches = matches.filter((m) => m.status === 'completed');
  const activePlayersWithEmail = players.filter((player) => player.status === 'active' && player.email?.trim());
  const sandboxSelectedPlayers = activePlayersWithEmail.filter((player) =>
    devEmailSandbox.recipientPlayerIds.includes(player.id)
  );
  const sandboxEmailSet = new Set<string>(
    sandboxSelectedPlayers.map((player) => player.email.trim().toLowerCase())
  );

  useEffect(() => {
    saveDevEmailSandboxState(devEmailSandbox);
  }, [devEmailSandbox]);

  useEffect(() => {
    if (viewTouched.current) return;
    setView(upcomingMatches.length === 0 && completedMatches.length > 0 ? 'results' : 'upcoming');
  }, [upcomingMatches.length, completedMatches.length]);

  useEffect(() => {
    if (!selectedMatch) return;
    const latestMatch = matches.find((match) => match.id === selectedMatch.id);
    if (!latestMatch) {
      setSelectedMatch(null);
    } else if (latestMatch !== selectedMatch) {
      setSelectedMatch(latestMatch);
    }
  }, [matches, selectedMatch?.id]);

  function getSandboxedRecipients<T extends { email: string }>(recipients: T[]) {
    if (!isSuperAdmin || !devEmailSandbox.enabled) return recipients;
    return filterRecipientsForSandbox(recipients, sandboxEmailSet);
  }

  const openCreateMatchModal = (preset?: MatchDraftPreset) => {
    setCreateMatchPreset(preset ?? null);
    setShowCreateModal(true);
  };

  const toggleSandboxRecipient = (playerId: string) => {
    setDevEmailSandbox((current) => ({
      ...current,
      recipientPlayerIds: current.recipientPlayerIds.includes(playerId)
        ? current.recipientPlayerIds.filter((id) => id !== playerId)
        : [...current.recipientPlayerIds, playerId],
    }));
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this match?')) return;
    try {
      await deleteMatch(id);
      toast.success('Match deleted');
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete');
    }
  };

  const sortedUpcoming = [...upcomingMatches].sort((a, b) => a.date.getTime() - b.date.getTime());
  const sortedResults = [...completedMatches].sort((a, b) => b.date.getTime() - a.date.getTime());
  const [nextMatch, ...laterMatches] = sortedUpcoming;

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="px-1">
          <p className="eyebrow">
            Season {activeSeason.name} · {completedMatches.length} played
          </p>
          <h1 className="page-title mt-2">Matches</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Filter matches" className="segmented">
            {(
              [
                ['upcoming', `Upcoming · ${upcomingMatches.length}`],
                ['results', `Results · ${completedMatches.length}`],
              ] as const
            ).map(([id, label]) => {
              const active = view === id;
              return (
                <button key={id} type="button" role="tab" aria-selected={active} onClick={() => { viewTouched.current = true; setView(id); }}>
                  {active && (
                    <motion.span
                      layoutId="matches-view"
                      className="segmented-thumb"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
          {isAdmin && (
            <button type="button" onClick={() => openCreateMatchModal()} className="btn-primary !py-2.5 !px-5">
              <Plus className="w-4 h-4" strokeWidth={2.25} />
              Schedule match
            </button>
          )}
        </div>
      </header>

      {isSuperAdmin && (
        <div className="mt-8 rounded-[1.75rem] border border-[rgba(255,159,10,0.2)] bg-[rgba(255,159,10,0.06)] p-6">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="max-w-2xl">
              <div className="pill mb-3 border-amber-300/20 bg-amber-500/10 text-amber-100">
                <Beaker className="w-3 h-3" />
                Superadmin dev env
              </div>
              <h2 className="text-xl font-bold mb-1">Safe notification sandbox</h2>
              <p className="text-sm text-amber-50/75">
                When enabled, all match emails from this screen go only to the small recipient list below. That covers schedule invites, team assignments, reminders, and the new recap emails.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setDevEmailSandbox((current) => ({ ...current, enabled: !current.enabled }))}
                aria-pressed={devEmailSandbox.enabled}
                className={`inline-flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                  devEmailSandbox.enabled
                    ? 'border-amber-300/35 bg-amber-400/10 text-amber-50'
                    : 'border-white/10 bg-black/20 text-white/85 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Shield className="w-4 h-4" />
                  <div>
                    <p className="text-sm font-semibold">Email sandbox</p>
                    <p className="text-[11px] uppercase tracking-[0.22em] opacity-70">
                      {devEmailSandbox.enabled ? 'On' : 'Off'}
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                    devEmailSandbox.enabled ? 'bg-amber-300/80' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      devEmailSandbox.enabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
              <button
                type="button"
                onClick={() => openCreateMatchModal(DUMMY_MATCH_PRESET)}
                className="btn-secondary inline-flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Dummy Match
              </button>
            </div>
          </div>

          {devEmailSandbox.enabled && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
                <div>
                  <p className="text-sm font-semibold text-white">Sandbox recipients</p>
                  <p className="text-xs text-amber-50/60">
                    Pick the few active users who should receive test emails.
                  </p>
                </div>
                <p className="text-xs text-amber-100/70">
                  {sandboxSelectedPlayers.length} selected
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {activePlayersWithEmail.map((player) => {
                  const isSelected = devEmailSandbox.recipientPlayerIds.includes(player.id);

                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => toggleSandboxRecipient(player.id)}
                      className={`rounded-full border px-3 py-2 text-sm transition-colors ${
                        isSelected
                          ? 'border-amber-300/40 bg-amber-400/15 text-amber-50'
                          : 'border-white/10 bg-white/[0.04] text-white/75 hover:border-white/20'
                      }`}
                      title={player.email}
                    >
                      {player.name}
                    </button>
                  );
                })}
                {activePlayersWithEmail.length === 0 && (
                  <p className="text-sm text-amber-50/60">No active players with email addresses are available yet.</p>
                )}
              </div>

              <p className="mt-3 text-xs text-amber-50/55">
                {sandboxSelectedPlayers.length > 0
                  ? `Sandbox is active. Emails will only go to ${sandboxSelectedPlayers.map((player) => player.name).join(', ')}.`
                  : 'Sandbox is active, but no recipients are selected yet, so email sends from this screen will be skipped.'}
              </p>
            </div>
          )}
        </div>
      )}

      <div className="mt-8">
        {view === 'upcoming' ? (
          nextMatch ? (
            <div className="space-y-4 lg:space-y-5">
              <NextMatchCard
                match={nextMatch}
                players={players}
                isAdmin={isAdmin}
                onOpen={() => setSelectedMatch(nextMatch)}
                onDelete={() => handleDelete(nextMatch.id)}
              />
              {laterMatches.length > 0 && (
                <>
                  <h2 className="text-2xl font-extrabold tracking-[-0.03em] pt-6 px-1">Later</h2>
                  {laterMatches.map((match, idx) => (
                    <MatchCard
                      key={match.id}
                      match={match}
                      onClick={() => setSelectedMatch(match)}
                      isAdmin={isAdmin}
                      onDelete={() => handleDelete(match.id)}
                      delay={idx * 0.05}
                    />
                  ))}
                </>
              )}
            </div>
          ) : (
            <EmptyState icon={Calendar} text="No upcoming matches scheduled" />
          )
        ) : sortedResults.length > 0 ? (
          <div className="space-y-3">
            {sortedResults.map((match, idx) => (
              <ResultRow
                key={match.id}
                match={match}
                players={players}
                featured={idx === 0}
                isAdmin={isAdmin}
                onClick={() => setSelectedMatch(match)}
                onDelete={() => handleDelete(match.id)}
                delay={Math.min(idx, 8) * 0.04}
              />
            ))}
          </div>
        ) : (
          <EmptyState icon={Trophy} text="No completed matches yet" />
        )}
      </div>

      <AnimatePresence>
        {showCreateModal && (
          <CreateMatchModal
            initialPreset={createMatchPreset}
            onClose={() => {
              setShowCreateModal(false);
              setCreateMatchPreset(null);
            }}
            onSave={async (data) => {
              try {
                const eventTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
                const kickoffAtIso = getMatchStartIso(data.date, data.time);
                const matchId = await addMatch({
                  ...data,
                  kickoffAtIso,
                  eventTimeZone,
                });
                const emailResult = await resendMatchInvites({
                  id: matchId,
                  date: data.date,
                  time: data.time,
                  location: data.location,
                  notes: data.notes,
                }, getSandboxedRecipients(players));

                setShowCreateModal(false);
                setCreateMatchPreset(null);
                if (emailResult.skippedCount > 0) {
                  toast.success(`Match scheduled. Sent ${emailResult.sentCount} emails, skipped ${emailResult.skippedCount}.`);
                } else {
                  toast.success(`Match scheduled and ${emailResult.sentCount} RSVP emails sent.`);
                }
              } catch (err) {
                console.error(err);
                toast.error(err instanceof Error ? err.message : 'Failed to schedule');
              }
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedMatch && (
          <MatchDetailsModal
            match={selectedMatch}
            onClose={() => setSelectedMatch(null)}
            isAdmin={isAdmin}
            isSuperAdmin={isSuperAdmin}
            sandboxEnabled={devEmailSandbox.enabled}
            sandboxEmailSet={sandboxEmailSet}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState({ icon: Icon, text }: { icon: React.ComponentType<{ className?: string }>; text: string }) {
  return (
    <div className="bento text-center !py-14">
      <Icon className="w-8 h-8 text-[#8e8e93] mx-auto mb-3" />
      <p className="text-[#a1a1a6]">{text}</p>
    </div>
  );
}

function DateTile({ date, size = 'md' }: { date: Date; size?: 'md' | 'lg' }) {
  const lg = size === 'lg';
  return (
    <div
      className={`shrink-0 text-center rounded-3xl bg-white/[0.06] ${lg ? 'w-24 sm:w-28 py-3 sm:py-4' : 'w-16 py-2'}`}
    >
      <div className={`font-semibold uppercase tracking-[0.1em] text-[var(--brand)] ${lg ? 'text-[13px]' : 'text-[11px]'}`}>
        {format(date, 'MMM')}
      </div>
      <div className={`tabular font-extrabold tracking-[-0.04em] leading-[1.05] ${lg ? 'text-5xl' : 'text-[28px]'}`}>
        {format(date, 'dd')}
      </div>
      <div className={`text-[#a1a1a6] ${lg ? 'text-[13px]' : 'text-[11px]'}`}>{format(date, lg ? 'EEEE' : 'EEE')}</div>
    </div>
  );
}

function NextMatchCard({
  match,
  players,
  isAdmin,
  onOpen,
  onDelete,
}: {
  match: Match;
  players: Player[];
  isAdmin: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const rsvps = match.rsvps ?? [];
  const count = (status: MatchRsvpStatus) => rsvps.filter((r) => r.status === status).length;
  const activeCount = players.filter((p) => p.status === 'active').length;
  const noReply = Math.max(0, activeCount - rsvps.length);
  const kickoff = getKickoffDateForMatch(match);
  const diff = kickoff ? kickoff.getTime() - Date.now() : 0;
  const countdown =
    kickoff && diff > 0
      ? `${Math.floor(diff / 86_400_000)}d ${Math.floor((diff % 86_400_000) / 3_600_000)}h ${Math.floor((diff % 3_600_000) / 60_000)}m`
      : getCountdownLabel(match);
  const squadA = match.teamA.playerIds.map((id) => players.find((p) => p.id === id)).filter((p): p is Player => Boolean(p));
  const squadB = match.teamB.playerIds.map((id) => players.find((p) => p.id === id)).filter((p): p is Player => Boolean(p));

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(getMatchRsvpUrl(match.id));
      toast.success('RSVP link copied');
    } catch {
      toast.error('Failed to copy RSVP link');
    }
  };

  return (
    <>
      <motion.section
        className="relative overflow-hidden rounded-[2.25rem] border border-white/[0.06] p-6 sm:p-10"
        style={{ background: 'radial-gradient(110% 100% at 0% 0%, #0f2a18 0%, #050806 50%, #0d0d0f 100%)' }}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex flex-wrap items-start gap-6 sm:gap-8">
          <DateTile date={match.date} size="lg" />
          <div className="flex-1 basis-[320px] min-w-0">
            <p className="eyebrow !text-[var(--brand)]">Next match · RSVP open</p>
            <h2 className="text-3xl sm:text-[40px] font-extrabold tracking-[-0.035em] leading-tight mt-2">
              {match.time} at {match.location}
            </h2>
            <p className="tabular text-[17px] text-[#a1a1a6] mt-2">Kickoff in {countdown}</p>
            <div className="tabular flex flex-wrap gap-2 mt-6 text-sm">
              <span className="px-3.5 py-2 rounded-full bg-[rgba(48,209,88,0.14)] text-[var(--brand)] font-semibold">
                {count('in')} in
              </span>
              <span className="px-3.5 py-2 rounded-full bg-[var(--surface-2)]">{count('maybe')} maybe</span>
              <span className="px-3.5 py-2 rounded-full bg-[var(--surface-2)] text-[#a1a1a6]">{count('out')} out</span>
              <span className="px-3.5 py-2 rounded-full bg-[var(--surface-2)] text-[#a1a1a6]">{noReply} no reply</span>
            </div>
          </div>
          <div className="flex flex-col gap-2.5 w-full sm:w-56">
            <button type="button" onClick={onOpen} className="btn-primary">
              {isAdmin ? 'Manage match' : 'Match details'}
            </button>
            <button type="button" onClick={copyLink} className="btn-ghost">
              <Copy className="w-4 h-4" />
              Share RSVP link
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onDelete}
                className="text-sm text-[#ff453a] hover:underline self-center mt-1"
              >
                Delete match
              </button>
            )}
          </div>
        </div>
        {match.notes && (
          <p className="mt-6 pt-5 border-t border-white/[0.08] text-sm text-[#a1a1a6]">{match.notes}</p>
        )}
      </motion.section>

      {(squadA.length > 0 || squadB.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5">
          <SquadList name={match.teamA.name || 'Team A'} players={squadA} side="a" />
          <SquadList name={match.teamB.name || 'Team B'} players={squadB} side="b" />
        </div>
      )}
    </>
  );
}

function SquadList({ name, players, side }: { name: string; players: Player[]; side: 'a' | 'b' }) {
  return (
    <article className="bento">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">Squad · {players.length}</p>
        <span className="font-bold" style={{ color: side === 'a' ? 'var(--team-a)' : 'var(--team-b)' }}>
          {name}
        </span>
      </div>
      {players.length > 0 ? (
        <ul className="mt-3">
          {players.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-2.5 border-b border-white/[0.06] last:border-0">
              <span
                className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center text-sm font-bold shrink-0"
                style={{ background: side === 'a' ? '#2c2c2e' : 'rgba(10,132,255,0.2)' }}
              >
                {p.avatar ? <img src={p.avatar} alt="" className="w-full h-full object-cover" /> : p.name.charAt(0).toUpperCase()}
              </span>
              <span className="flex-1 font-medium truncate">{p.name}</span>
              <span className="text-[13px] text-[#a1a1a6]">{p.position || ''}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[#a1a1a6] mt-3">No players assigned yet.</p>
      )}
    </article>
  );
}

function ResultRow({
  match,
  players,
  featured,
  isAdmin,
  onClick,
  onDelete,
  delay,
}: {
  match: Match;
  players: Player[];
  featured: boolean;
  isAdmin: boolean;
  onClick: () => void;
  onDelete: () => void;
  delay: number;
}) {
  const aScore = match.teamA.score ?? 0;
  const bScore = match.teamB.score ?? 0;
  const mvp = match.mvpId ? players.find((p) => p.id === match.mvpId) : undefined;
  const photo = featured ? resolvePostGamePhotoPath(match) : undefined;

  return (
    <motion.article
      className={`bento group !p-0 overflow-hidden transition-colors hover:border-white/15 ${featured ? '' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      <button
        type="button"
        onClick={onClick}
        className={`w-full flex flex-wrap items-center gap-4 sm:gap-6 text-left ${featured ? 'p-6 sm:p-8' : 'px-5 sm:px-8 py-4'}`}
      >
        <DateTile date={match.date} />
        <span className="flex-1 min-w-[220px] flex items-center justify-center gap-3 sm:gap-5">
          <span className="flex-1 text-right font-semibold truncate">{match.teamA.name || 'Team A'}</span>
          <span
            className={`tabular font-extrabold tracking-[-0.05em] leading-none whitespace-nowrap ${
              featured ? 'text-5xl sm:text-6xl' : 'text-3xl'
            }`}
          >
            {aScore}
            <span className="text-[#48484a] mx-2 sm:mx-3">–</span>
            <span className="text-[var(--team-b)]">{bScore}</span>
          </span>
          <span className="flex-1 font-semibold truncate text-[var(--team-b)]">{match.teamB.name || 'Team B'}</span>
        </span>
        <span className="flex items-center gap-3 text-sm text-[#a1a1a6] ml-auto">
          {mvp && <span>MVP {mvp.name}</span>}
          <ChevronRight className="w-5 h-5 text-[#48484a] group-hover:text-[#a1a1a6] transition-colors" />
        </span>
      </button>
      {featured && photo && (
        <div className="px-6 sm:px-8 pb-6 sm:pb-8 -mt-2">
          <PostGamePhoto src={photo} alt={`Post game photo from ${format(match.date, 'MMMM dd, yyyy')}`} compact />
        </div>
      )}
      {isAdmin && (
        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={onDelete}
            className="btn-danger-soft"
            aria-label="Delete match"
            title="Delete match"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}
    </motion.article>
  );
}

interface MatchCardProps {
  match: Match;
  onClick: () => void;
  isAdmin: boolean;
  onDelete: () => void;
  delay?: number;
}

function MatchCard({ match, onClick, isAdmin, onDelete, delay = 0 }: MatchCardProps) {
  return (
    <motion.div
      onClick={onClick}
      className="bento cursor-pointer flex flex-wrap items-center gap-5 !py-5 hover:border-white/15 transition-colors"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      <DateTile date={match.date} />
      <div className="flex-1 min-w-0">
        <p className="text-xl font-bold tracking-tight">{format(match.date, 'EEEE')} · {match.time}</p>
        <p className="text-sm text-[#a1a1a6] mt-0.5 flex items-center gap-1.5 truncate">
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          {match.location}
        </p>
      </div>
      <span className="tabular text-sm text-[#a1a1a6] flex items-center gap-1.5">
        <Users className="w-4 h-4" />
        {match.teamA.playerIds.length + match.teamB.playerIds.length} assigned
      </span>
      {isAdmin && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="btn-danger-soft"
          aria-label="Delete match"
          title="Delete match"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
      <ChevronRight className="w-5 h-5 text-[#48484a]" />
    </motion.div>
  );
}

/* ============================================================
 * Modal shell
 * ============================================================ */

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}

function ModalShell({ title, subtitle, onClose, children, footer, maxWidth = '32rem' }: ModalShellProps) {
  return (
    <motion.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="modal-panel"
        style={{ maxWidth }}
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{title}</h2>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="modal-close" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </motion.div>
    </motion.div>
  );
}

/* ============================================================
 * Create Match Modal
 * ============================================================ */

interface CreateMatchModalProps {
  onClose: () => void;
  onSave: (data: Omit<Match, 'id' | 'seasonId' | 'createdAt'>) => Promise<unknown> | unknown;
  initialPreset?: MatchDraftPreset | null;
}

function CreateMatchModal({ onClose, onSave, initialPreset }: CreateMatchModalProps) {
  const [date, setDate] = useState<Date | null>(initialPreset?.date ?? null);
  const [time, setTime] = useState(initialPreset?.time ?? '');
  const [location, setLocation] = useState(initialPreset?.location ?? '');
  const [notes, setNotes] = useState(initialPreset?.notes ?? '');
  const [awardTitles, setAwardTitles] = useState<MatchAwards>(initialPreset?.awards ?? DEFAULT_MATCH_AWARDS);

  const updateAwardTitle = (key: keyof MatchAwards, title: string) => {
    setAwardTitles((current) => ({
      ...current,
      [key]: {
        ...current[key],
        title,
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      toast.error('Pick a date');
      return;
    }
    if (!time) {
      toast.error('Pick a time');
      return;
    }
    onSave({
      date,
      time,
      location,
      notes,
      status: 'scheduled',
      teamA: { name: 'Team A', playerIds: [] },
      teamB: { name: 'Team B', playerIds: [] },
      awards: getResolvedMatchAwards(awardTitles),
    });
  };

  return (
    <ModalShell
      title="Schedule New Match"
      subtitle="Pick a date, time and venue."
      onClose={onClose}
      maxWidth="38rem"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" form="create-match-form" className="btn-primary flex-1 py-2.5 inline-flex items-center justify-center gap-2">
            <Plus className="w-4 h-4" />
            Schedule
          </button>
        </>
      }
    >
      <form id="create-match-form" onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="field-label">Date</label>
            <DatePickerField value={date} onChange={setDate} />
          </div>
          <div>
            <label className="field-label">Time</label>
            <TimePickerField value={time} onChange={setTime} />
          </div>
        </div>
        <div>
          <label className="field-label">Location</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="field-input"
            required
            placeholder="e.g. Central Park Field"
          />
        </div>
        <div>
          <label className="field-label">Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="field-input resize-none"
            rows={3}
            placeholder="Anything else worth noting…"
          />
        </div>
        <div className="rounded-xl border border-white/5 bg-white/[0.02] p-4 space-y-4">
          <div>
            <h3 className="font-bold">Weekly Awards</h3>
            <p className="text-sm text-gray-500">Set the title for each award before the match.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {([
              ['scorer', 'Top scorer award'],
              ['assist', 'Top assist award'],
              ['goalkeeper', 'Goalkeeper award'],
              ['mvp', 'Best player award'],
            ] as const).map(([key, label]) => (
              <div key={key}>
                <label className="field-label">{label}</label>
                <input
                  type="text"
                  value={awardTitles[key].title}
                  onChange={(e) => updateAwardTitle(key, e.target.value)}
                  className="field-input"
                  required
                />
              </div>
            ))}
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

/* ============================================================
 * Date Picker
 * ============================================================ */

function useOutsideClick(ref: React.RefObject<HTMLElement | null>, onClose: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', esc);
    };
  }, [ref, onClose, active]);
}

function DatePickerField({ value, onChange }: { value: Date | null; onChange: (d: Date) => void }) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(value ?? new Date());
  const rootRef = useRef<HTMLDivElement>(null);

  useOutsideClick(rootRef, () => setOpen(false), open);

  useEffect(() => {
    if (open) setViewMonth(value ?? new Date());
  }, [open, value]);

  const days = useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    const out: Date[] = [];
    let d = gridStart;
    while (!isBefore(gridEnd, d)) {
      out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }, [viewMonth]);

  const today = startOfDay(new Date());
  const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <div className="picker-root" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`picker-trigger ${open ? 'is-open' : ''} ${value ? 'has-value' : ''}`}
      >
        <Calendar className="w-4 h-4 picker-trigger-icon" />
        <span className="picker-trigger-value">
          {value ? format(value, 'EEE, MMM dd, yyyy') : 'Select date'}
        </span>
        <ChevronRight className={`w-4 h-4 picker-trigger-caret ${open ? 'rotated' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="picker-popover"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="cal-header">
              <button
                type="button"
                onClick={() => setViewMonth((m) => subMonths(m, 1))}
                className="cal-nav"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="cal-title">
                <span className="cal-month">{format(viewMonth, 'MMMM')}</span>
                <span className="cal-year">{format(viewMonth, 'yyyy')}</span>
              </div>
              <button
                type="button"
                onClick={() => setViewMonth((m) => addMonths(m, 1))}
                className="cal-nav"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="cal-weekdays">
              {weekdays.map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </div>
            <div className="cal-grid">
              {days.map((d) => {
                const inMonth = isSameMonth(d, viewMonth);
                const isSelected = value && isSameDay(d, value);
                const isToday = isSameDay(d, today);
                return (
                  <button
                    type="button"
                    key={d.toISOString()}
                    onClick={() => {
                      onChange(d);
                      setOpen(false);
                    }}
                    className={[
                      'cal-cell',
                      inMonth ? '' : 'is-muted',
                      isSelected ? 'is-selected' : '',
                      isToday ? 'is-today' : '',
                    ].join(' ')}
                  >
                    {format(d, 'd')}
                  </button>
                );
              })}
            </div>
            <div className="cal-footer">
              <button
                type="button"
                className="cal-quick"
                onClick={() => {
                  onChange(today);
                  setOpen(false);
                }}
              >
                Today
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ============================================================
 * Time Picker
 * ============================================================ */

function TimePickerField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useOutsideClick(rootRef, () => setOpen(false), open);

  const [h, m] = value ? value.split(':') : ['', ''];
  const hour = h ? parseInt(h, 10) : null;
  const minute = m ? parseInt(m, 10) : null;

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const hourListRef = useRef<HTMLDivElement>(null);
  const minListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const scrollTo = (container: HTMLDivElement | null, sel: string) => {
      if (!container) return;
      const el = container.querySelector<HTMLElement>(sel);
      if (el) container.scrollTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    };
    requestAnimationFrame(() => {
      scrollTo(hourListRef.current, '.time-cell.is-selected');
      scrollTo(minListRef.current, '.time-cell.is-selected');
    });
  }, [open]);

  const setH = (nh: number) => {
    const nm = minute ?? 0;
    onChange(`${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`);
  };
  const setM = (nm: number) => {
    const nh = hour ?? 12;
    onChange(`${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`);
  };

  const display = value
    ? (() => {
        const d = new Date();
        d.setHours(parseInt(h, 10), parseInt(m, 10), 0, 0);
        return format(d, 'HH:mm');
      })()
    : 'Select time';

  return (
    <div className="picker-root" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`picker-trigger ${open ? 'is-open' : ''} ${value ? 'has-value' : ''}`}
      >
        <Clock className="w-4 h-4 picker-trigger-icon" />
        <span className="picker-trigger-value">{display}</span>
        <ChevronRight className={`w-4 h-4 picker-trigger-caret ${open ? 'rotated' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="picker-popover time-popover"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="time-header">
              <span className="time-display">
                <span className={`time-num ${hour !== null ? 'is-set' : ''}`}>
                  {hour !== null ? String(hour).padStart(2, '0') : '--'}
                </span>
                <span className="time-colon">:</span>
                <span className={`time-num ${minute !== null ? 'is-set' : ''}`}>
                  {minute !== null ? String(minute).padStart(2, '0') : '--'}
                </span>
              </span>
            </div>
            <div className="time-columns">
              <div className="time-col">
                <div className="time-col-label">Hour</div>
                <div className="time-list" ref={hourListRef}>
                  {hours.map((hh) => (
                    <button
                      key={hh}
                      type="button"
                      onClick={() => setH(hh)}
                      className={`time-cell ${hour === hh ? 'is-selected' : ''}`}
                    >
                      {String(hh).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="time-col">
                <div className="time-col-label">Minute</div>
                <div className="time-list" ref={minListRef}>
                  {minutes.map((mm) => (
                    <button
                      key={mm}
                      type="button"
                      onClick={() => setM(mm)}
                      className={`time-cell ${minute === mm ? 'is-selected' : ''}`}
                    >
                      {String(mm).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="time-presets">
              {['10:00', '12:00', '15:00', '17:30', '19:00', '20:00'].map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`time-preset ${value === t ? 'is-selected' : ''}`}
                  onClick={() => {
                    onChange(t);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="time-footer">
              <button type="button" className="cal-quick" onClick={() => setOpen(false)}>
                Done
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ============================================================
 * Details Modal
 * ============================================================ */

interface MatchDetailsModalProps {
  match: Match;
  onClose: () => void;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  sandboxEnabled: boolean;
  sandboxEmailSet: Set<string>;
}

function MatchDetailsModal({
  match,
  onClose,
  isAdmin,
  isSuperAdmin,
  sandboxEnabled,
  sandboxEmailSet,
}: MatchDetailsModalProps) {
  const { players, goals, updateMatch, updatePlayer, deleteGoal } = useData();
  const [view, setView] = useState<'details' | 'teams' | 'result' | 'awards' | 'goal'>('details');
  const [sendingInvites, setSendingInvites] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [showReminderDetails, setShowReminderDetails] = useState(false);
  const [cancellationPlayerId, setCancellationPlayerId] = useState('');
  const [recordingCancellation, setRecordingCancellation] = useState(false);
  const [uploadingPostGameImage, setUploadingPostGameImage] = useState(false);
  const postGameFileInputRef = useRef<HTMLInputElement>(null);

  const rsvpStatusByPlayer = new Map((match.rsvps ?? []).map((entry) => [entry.playerId, entry.status]));
  const teamAPlayers = players.filter((p) => match.teamA.playerIds.includes(p.id));
  const teamBPlayers = players.filter((p) => match.teamB.playerIds.includes(p.id));
  const reminderTeamAPlayers = teamAPlayers.filter((player) => player.status === 'active' && rsvpStatusByPlayer.get(player.id) !== 'out');
  const reminderTeamBPlayers = teamBPlayers.filter((player) => player.status === 'active' && rsvpStatusByPlayer.get(player.id) !== 'out');
  const totalReminderRecipients = reminderTeamAPlayers.length + reminderTeamBPlayers.length;
  const kickoffAt = getKickoffDateForMatch(match);
  const countdownLabel = getCountdownLabel(match);
  const matchGoals = goals
    .filter((goal) => goal.matchId === match.id)
    .sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999));
  const mvp = match.mvpId ? players.find((player) => player.id === match.mvpId) : null;
  const awards = getResolvedMatchAwards(match.awards);
  const rsvpCounts = {
    in: match.rsvps?.filter((entry) => entry.status === 'in').length ?? 0,
    maybe: match.rsvps?.filter((entry) => entry.status === 'maybe').length ?? 0,
    out: match.rsvps?.filter((entry) => entry.status === 'out').length ?? 0,
  };
  const rsvpPlayers: Record<MatchRsvpStatus, Player[]> = {
    in: [],
    maybe: [],
    out: [],
  };
  const cancellationCandidates = [...players]
    .filter((player) => player.status === 'active')
    .sort((a, b) => {
      const aOut = rsvpStatusByPlayer.get(a.id) === 'out' ? 1 : 0;
      const bOut = rsvpStatusByPlayer.get(b.id) === 'out' ? 1 : 0;
      return bOut - aOut || a.name.localeCompare(b.name);
    });
  function applySandbox<T extends { email: string }>(recipients: T[]) {
    if (!isSuperAdmin || !sandboxEnabled) return recipients;
    return filterRecipientsForSandbox(recipients, sandboxEmailSet);
  }

  (match.rsvps ?? []).forEach((entry) => {
    const player = players.find((candidate) => candidate.id === entry.playerId);
    if (player) {
      rsvpPlayers[entry.status].push(player);
    }
  });

  const copyRsvpLink = async () => {
    try {
      await navigator.clipboard.writeText(getMatchRsvpUrl(match.id));
      toast.success('RSVP link copied');
    } catch (error) {
      console.error(error);
      toast.error('Failed to copy RSVP link');
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    try {
      await deleteGoal(goalId);
      toast.success('Goal removed');
    } catch (error) {
      console.error(error);
      toast.error('Failed to remove goal');
    }
  };

  const handleRecordCancellation = async () => {
    const player = players.find((entry) => entry.id === cancellationPlayerId);
    if (!player || recordingCancellation) return;

    setRecordingCancellation(true);
    try {
      const adjustment = normalizePlayerStats(player.manualStatsAdjustment);
      await updatePlayer(player.id, {
        manualStatsAdjustment: {
          ...adjustment,
          cancellations: adjustment.cancellations + 1,
        },
      });
      toast.success(`${player.name}: Otkazao +1`);
      setCancellationPlayerId('');
    } catch (error) {
      console.error(error);
      toast.error('Failed to record cancellation.');
    } finally {
      setRecordingCancellation(false);
    }
  };

  const handleSendInvites = async () => {
    if (sendingInvites) return;
    setSendingInvites(true);
    try {
      const emailResult = await resendMatchInvites(match, players);
      if (emailResult.skippedCount > 0) {
        toast.success(`Invites sent to ${emailResult.sentCount} players, skipped ${emailResult.skippedCount}.`);
      } else {
        toast.success(`Invites sent to ${emailResult.sentCount} players.`);
      }
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to send invites');
    } finally {
      setSendingInvites(false);
    }
  };

  const handleSendReminder = async () => {
    if (sendingReminder) return;
    setSendingReminder(true);
    try {
      const teamARecipientNames = reminderTeamAPlayers.map((player) => player.name);
      const teamBRecipientNames = reminderTeamBPlayers.map((player) => player.name);
      const result = await sendMatchReminderEmails({
        manual: {
          date: formatMatchEmailDate(match.date),
          time: match.time,
          location: match.location,
          countdownLabel,
          notes: match.notes,
          recipients: applySandbox([
            ...reminderTeamAPlayers.map((player) => ({
              email: player.email,
              playerName: player.name,
              teamName: match.teamA.name,
              teammateList: teamARecipientNames.filter((name) => name !== player.name).join(', ') || 'No teammates assigned yet',
              opponentTeamName: match.teamB.name,
              opponentList: teamBRecipientNames.join(', ') || 'No opposition assigned yet',
            })),
            ...reminderTeamBPlayers.map((player) => ({
              email: player.email,
              playerName: player.name,
              teamName: match.teamB.name,
              teammateList: teamBRecipientNames.filter((name) => name !== player.name).join(', ') || 'No teammates assigned yet',
              opponentTeamName: match.teamA.name,
              opponentList: teamARecipientNames.join(', ') || 'No opposition assigned yet',
            })),
          ]),
        },
      });
      if (result.sentCount > 0) {
        toast.success(`Sent ${result.sentCount} personal reminder${result.sentCount === 1 ? '' : 's'}.`);
      } else {
        toast.message(result.skippedReason ? `Reminder skipped: ${result.skippedReason}` : 'No reminders were sent.');
      }
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to send reminders');
    } finally {
      setSendingReminder(false);
    }
  };

  const handlePostGameImageUpload = async (file: File) => {
    if (!isAdmin) {
      toast.error('Only admins can upload match photos.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Post game photo must be under 10MB.');
      return;
    }

    setUploadingPostGameImage(true);
    try {
      const imageUrl = await uploadToImageKit(file, 'post-game');
      await updateMatch(match.id, { postGameImage: imageUrl });
      toast.success('Post game photo uploaded.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to upload the post game photo.');
    } finally {
      setUploadingPostGameImage(false);
    }
  };

  const handlePostGameImageRemove = async () => {
    if (!isAdmin) {
      toast.error('Only admins can remove match photos.');
      return;
    }
    try {
      await updateMatch(match.id, { postGameImage: '' });
      toast.success('Post game photo removed.');
    } catch (error) {
      console.error(error);
      toast.error('Failed to remove the post game photo.');
    }
  };

  if (view === 'teams') {
    return (
      <TeamAssignmentModal
        match={match}
        onClose={onClose}
        onBack={() => setView('details')}
        isSuperAdmin={isSuperAdmin}
        sandboxEnabled={sandboxEnabled}
        sandboxEmailSet={sandboxEmailSet}
      />
    );
  }

  if (view === 'result') {
    return (
      <RecordResultModal
        match={match}
        onClose={onClose}
        onBack={() => setView('details')}
        isSuperAdmin={isSuperAdmin}
        sandboxEnabled={sandboxEnabled}
        sandboxEmailSet={sandboxEmailSet}
      />
    );
  }

  if (view === 'awards') {
    return (
      <EditAwardsModal
        match={match}
        onClose={onClose}
        onBack={() => setView('details')}
        onSave={async (awards) => {
          await updateMatch(match.id, { awards });
        }}
      />
    );
  }

  if (view === 'goal') {
    return (
      <QuickGoalModal
        match={match}
        onClose={onClose}
        onBack={() => setView('details')}
      />
    );
  }

  const isCompleted = match.status === 'completed';
  const scoreA = match.teamA.score ?? 0;
  const scoreB = match.teamB.score ?? 0;
  const winner = isCompleted ? (scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : null) : null;
  const awardLabels = [
    ['scorer', 'Scorer', Trophy],
    ['assist', 'Assist', Sparkles],
    ['goalkeeper', 'Goalkeeper', Shield],
    ['mvp', 'Best player', Award],
  ] as const;

  return (
    <ModalShell
      title="Match details"
      subtitle={format(match.date, 'EEEE, d MMMM yyyy')}
      onClose={onClose}
      maxWidth="56rem"
      footer={
        <div className="match-details-footer-actions">
          <button onClick={onClose} className="btn-secondary flex-1">
            Close
          </button>
          {isAdmin && (
            <>
              {match.status === 'scheduled' && (
                <>
                  <button
                    onClick={handleSendInvites}
                    disabled={sendingInvites}
                    className="btn-secondary flex-1 inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Mail className="w-4 h-4" />
                    {sendingInvites ? 'Sending…' : 'Send invites'}
                  </button>
                  <button onClick={() => setView('teams')} className="btn-secondary flex-1 inline-flex items-center justify-center gap-2">
                    <ArrowRightLeft className="w-4 h-4" />
                    Teams
                  </button>
                </>
              )}
              <button onClick={() => setView('result')} className="btn-primary flex-1 inline-flex items-center justify-center gap-2">
                <ClipboardCheck className="w-4 h-4" />
                {isCompleted ? 'Edit result' : 'Record result'}
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* hero */}
        <section
          className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.06] p-5 sm:p-7"
          style={{
            background: isCompleted
              ? 'radial-gradient(120% 100% at 50% 0%, #1c1c1e 0%, #0d0d0f 70%)'
              : 'radial-gradient(120% 100% at 0% 0%, #0f2a18 0%, #050806 60%, #0d0d0f 100%)',
          }}
        >
          <div className="flex items-center gap-4">
            <DateTile date={match.date} />
            <div className="min-w-0 flex-1">
              <p className="text-xl font-bold tracking-tight">
                {format(match.date, 'EEE')} · {match.time}
              </p>
              <p className="text-sm text-[#a1a1a6] truncate flex items-center gap-1.5 mt-0.5">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {match.location || 'Location TBA'}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                isCompleted ? 'bg-white/[0.08] text-[#f5f5f7]' : 'bg-[rgba(48,209,88,0.14)] text-[var(--brand)]'
              }`}
            >
              {isCompleted ? 'Full time' : 'Scheduled'}
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 mt-7 sm:mt-9">
            <div className="text-center min-w-0">
              <p className="eyebrow !text-[var(--team-a)] truncate">{match.teamA.name || 'Team A'}</p>
              <p className="text-xs text-[#8e8e93] mt-1 tabular">{teamAPlayers.length} players</p>
            </div>
            {isCompleted ? (
              <p className="tabular text-6xl sm:text-7xl font-extrabold tracking-[-0.05em] leading-none whitespace-nowrap">
                <span className={winner === 'B' ? 'text-[#8e8e93]' : 'text-[var(--team-a)]'}>{scoreA}</span>
                <span className="text-[#3a3a3c] mx-2 sm:mx-3">–</span>
                <span className={winner === 'A' ? 'text-[#8e8e93]' : 'text-[var(--team-b)]'}>{scoreB}</span>
              </p>
            ) : (
              <div className="text-center">
                <p className="text-3xl sm:text-4xl font-extrabold tracking-[-0.04em] text-[#3a3a3c]">VS</p>
                <p className="tabular text-sm font-semibold text-[var(--brand)] mt-1">{countdownLabel}</p>
              </div>
            )}
            <div className="text-center min-w-0">
              <p className="eyebrow !text-[var(--team-b)] truncate">{match.teamB.name || 'Team B'}</p>
              <p className="text-xs text-[#8e8e93] mt-1 tabular">{teamBPlayers.length} players</p>
            </div>
          </div>

          {isCompleted && mvp && (
            <div className="mt-6 flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-[rgba(255,214,10,0.12)] px-3.5 py-1.5 text-sm font-semibold text-[#ffd60a]">
                <Award className="w-4 h-4" />
                MVP · {mvp.name}
              </span>
            </div>
          )}
        </section>

        {/* events */}
        {(matchGoals.length > 0 || isCompleted || (match.saves?.length ?? 0) > 0) && (
          <section className="bento !p-5 sm:!p-6">
            <div className="flex items-center justify-between mb-3">
              <p className="eyebrow">Match events</p>
              <span className="text-sm text-[#8e8e93] tabular">
                {matchGoals.length} {matchGoals.length === 1 ? 'goal' : 'goals'}
              </span>
            </div>
            <div>
              {matchGoals.map((goal, index) => {
                const scorer = players.find((player) => player.id === goal.scorerId);
                const assister = goal.assistId ? players.find((player) => player.id === goal.assistId) : null;
                const runA = matchGoals.slice(0, index + 1).filter((g) => g.team === 'A').length;
                const runB = index + 1 - runA;
                return (
                  <GoalEventRow
                    runningScore={`${runA}–${runB}`}
                    key={goal.id}
                    scorer={scorer}
                    assister={assister}
                    team={goal.team}
                    ownGoal={goal.ownGoal}
                    minute={goal.minute}
                    canDelete={isAdmin && match.status !== 'completed'}
                    onDelete={() => handleDeleteGoal(goal.id)}
                  />
                );
              })}
              {match.saves?.map((entry) => {
                const player = players.find((candidate) => candidate.id === entry.playerId);
                return (
                  <div key={entry.playerId} className="flex items-center gap-3 py-3 border-t border-white/[0.06] first:border-t-0">
                    <span className="w-11 shrink-0 text-center">
                      <Shield className="w-4 h-4 mx-auto text-[#a1a1a6]" />
                    </span>
                    <PlayerAvatar player={player} />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{player?.name ?? 'Unknown player'}</p>
                      <p className="text-xs text-[#8e8e93]">Saves</p>
                    </div>
                    <div className="text-right tabular">
                      <p className="font-bold">{entry.saves}</p>
                      <p className="text-xs text-[#8e8e93]">{getSavePoints(entry.saves)} pts</p>
                    </div>
                  </div>
                );
              })}
              {matchGoals.length === 0 && (match.saves?.length ?? 0) === 0 && (
                <p className="text-sm text-[#8e8e93] text-center py-6">No recorded events yet.</p>
              )}
            </div>
            {isAdmin && !isCompleted && (
              <button
                onClick={() => setView('goal')}
                className="btn-secondary mt-4 w-full inline-flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Log goal
              </button>
            )}
          </section>
        )}

        {isAdmin && !isCompleted && matchGoals.length === 0 && (match.saves?.length ?? 0) === 0 && (
          <section className="bento !p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="eyebrow">Sideline goal entry</p>
              <p className="text-sm text-[#a1a1a6] mt-1.5">Log scorer and assist live. Goals are reused when the result is saved.</p>
            </div>
            <button onClick={() => setView('goal')} className="btn-secondary inline-flex shrink-0 items-center justify-center gap-2">
              <Plus className="w-4 h-4" />
              Log goal
            </button>
          </section>
        )}

        {isCompleted && match.recap && (
          <MatchRecapCard
            recap={match.recap}
            title="Post-match recap"
            subtitle="Generated the moment the final score was recorded."
          />
        )}

        {/* squads */}
        <section className="bento !p-5 sm:!p-6">
          <div className="flex items-center justify-between mb-4">
            <p className="eyebrow">Squads</p>
            {isAdmin && match.status === 'scheduled' && (
              <button
                onClick={() => setView('teams')}
                className="text-sm font-semibold text-[var(--brand)] inline-flex items-center gap-1.5 hover:opacity-80"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Edit teams
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            <SquadColumn title={match.teamA.name || 'Team A'} variant="a" players={teamAPlayers} mvpId={isCompleted ? match.mvpId : undefined} />
            <SquadColumn title={match.teamB.name || 'Team B'} variant="b" players={teamBPlayers} mvpId={isCompleted ? match.mvpId : undefined} />
          </div>
        </section>

        {/* RSVP */}
        {match.status === 'scheduled' && (
          <section className="bento !p-5 sm:!p-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <p className="eyebrow">RSVP</p>
                <p className="text-sm text-[#a1a1a6] mt-1.5">Players check in through the link and join the team selection pool.</p>
              </div>
              {isAdmin && (
                <button onClick={copyRsvpLink} className="btn-secondary inline-flex items-center gap-2">
                  <Copy className="w-4 h-4" />
                  Copy link
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-4">
              <RsvpCountPill label="In" value={rsvpCounts.in} accent="var(--brand)" players={rsvpPlayers.in} />
              <RsvpCountPill label="Maybe" value={rsvpCounts.maybe} accent="var(--accent-amber)" players={rsvpPlayers.maybe} />
              <RsvpCountPill label="Out" value={rsvpCounts.out} accent="var(--accent-rose)" players={rsvpPlayers.out} />
            </div>
            {isAdmin && (
              <div className="mt-5 pt-5 border-t border-white/[0.06]">
                <label htmlFor={`cancellation-player-${match.id}`} className="eyebrow block">
                  Evidentiraj otkazivanje
                </label>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <select
                    id={`cancellation-player-${match.id}`}
                    value={cancellationPlayerId}
                    onChange={(event) => setCancellationPlayerId(event.target.value)}
                    className="field-input flex-1"
                  >
                    <option value="">Odaberi igrača…</option>
                    {cancellationCandidates.map((player) => (
                      <option key={player.id} value={player.id}>
                        {rsvpStatusByPlayer.get(player.id) === 'out' ? 'OUT · ' : ''}{player.name} ({player.cancellations})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleRecordCancellation}
                    disabled={!cancellationPlayerId || recordingCancellation}
                    className="btn-secondary inline-flex shrink-0 items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <UserMinus className="w-4 h-4" />
                    {recordingCancellation ? 'Saving…' : 'Otkazao +1'}
                  </button>
                </div>
                <p className="text-xs text-[#8e8e93] mt-2">OUT igrači su prikazani prvi. Ukupan broj se može ispraviti kroz Edit Player.</p>
              </div>
            )}
          </section>
        )}

        {/* reminder */}
        {isAdmin && !isCompleted && (
          <section className="rounded-[1.5rem] border border-[rgba(48,209,88,0.2)] bg-[radial-gradient(110%_100%_at_0%_0%,#0f2a18_0%,#0d0d0f_70%)] p-5 sm:p-6">
            <button
              type="button"
              onClick={() => setShowReminderDetails((current) => !current)}
              aria-expanded={showReminderDetails}
              className="w-full flex items-center justify-between gap-4 text-left"
            >
              <div className="min-w-0">
                <p className="eyebrow !text-[var(--brand)] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  Personal reminder
                </p>
                <p className="text-lg font-bold tracking-tight mt-1.5">
                  {totalReminderRecipients} players ready · <span className="tabular">{countdownLabel}</span>
                </p>
                <p className="text-sm text-[#a1a1a6] mt-0.5">Each player gets kickoff time, team, teammates and opponents.</p>
              </div>
              <ChevronDown className={`w-5 h-5 shrink-0 text-[#a1a1a6] transition-transform duration-200 ${showReminderDetails ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence initial={false}>
              {showReminderDetails && (
                <motion.div
                  key="reminder-details"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <div className="pt-5 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-black/30 px-4 py-3">
                        <p className="eyebrow !text-[11px]">Kickoff</p>
                        <p className="text-lg font-bold mt-1 tabular">{countdownLabel}</p>
                        {kickoffAt && <p className="text-xs text-[#8e8e93] mt-0.5">{format(kickoffAt, 'EEE, d MMM · HH:mm')}</p>}
                      </div>
                      <div className="rounded-2xl bg-black/30 px-4 py-3">
                        <p className="eyebrow !text-[11px]">Recipients</p>
                        <p className="text-lg font-bold mt-1 tabular">{totalReminderRecipients} players</p>
                        <p className="text-xs text-[#8e8e93] mt-0.5 tabular">
                          A {reminderTeamAPlayers.length} · B {reminderTeamBPlayers.length}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <ReminderTeamPanel title={match.teamA.name} variant="a" players={reminderTeamAPlayers} />
                      <ReminderTeamPanel title={match.teamB.name} variant="b" players={reminderTeamBPlayers} />
                    </div>
                    <p className="text-xs text-[#8e8e93]">
                      Automatic reminders go out in the last hour before kickoff. This is the manual override: only assigned, active players who aren't RSVP-out.
                    </p>
                    <button
                      onClick={handleSendReminder}
                      disabled={sendingReminder}
                      className="btn-primary w-full inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <Mail className="w-4 h-4" />
                      {sendingReminder ? 'Sending…' : 'Send reminder now'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {/* post-game photo */}
        {isCompleted && (
          <section className="bento !p-5 sm:!p-6">
            <p className="eyebrow flex items-center gap-1.5 mb-4">
              <Camera className="w-3.5 h-3.5" />
              Post game pic
            </p>
            <PostGamePhoto
              src={resolvePostGamePhotoPath(match)}
              alt={`Post game photo from ${format(match.date, 'MMMM dd, yyyy')}`}
            />
            {isAdmin && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <input
                  ref={postGameFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handlePostGameImageUpload(file);
                    event.target.value = '';
                  }}
                />
                <p className="text-xs text-[#8e8e93]">JPG, PNG or WebP up to 10MB.</p>
                <div className="flex gap-2">
                  {match.postGameImage && (
                    <button
                      type="button"
                      onClick={handlePostGameImageRemove}
                      disabled={uploadingPostGameImage}
                      className="btn-secondary !text-[var(--accent-rose)] inline-flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <X className="h-4 w-4" />
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => postGameFileInputRef.current?.click()}
                    disabled={uploadingPostGameImage}
                    className="btn-secondary inline-flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Upload className="h-4 w-4" />
                    {uploadingPostGameImage ? 'Uploading…' : match.postGameImage ? 'Replace photo' : 'Upload photo'}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* awards */}
        <section className="bento !p-5 sm:!p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <p className="eyebrow">Weekly awards</p>
              <p className="text-sm text-[#a1a1a6] mt-1.5">
                {isCompleted ? 'Assigned automatically from the result.' : 'Awarded automatically when the result is recorded.'}
              </p>
            </div>
            {isAdmin && match.status === 'scheduled' && (
              <button onClick={() => setView('awards')} className="btn-secondary inline-flex shrink-0 items-center gap-2">
                <Pencil className="w-4 h-4" />
                Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            {awardLabels.map(([key, fallbackLabel, Icon]) => {
              const awardWinner = awards[key].winnerId ? players.find((player) => player.id === awards[key].winnerId) : null;
              return (
                <div key={key} className="rounded-2xl bg-[#1c1c1e] p-4 min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 shrink-0 ${awardWinner ? 'text-[#ffd60a]' : 'text-[#8e8e93]'}`} />
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8e8e93] truncate">{fallbackLabel}</p>
                  </div>
                  <p className="font-bold mt-2.5 truncate">{awards[key].title}</p>
                  <p className={`text-sm mt-0.5 truncate ${awardWinner ? 'text-[#f5f5f7]' : 'text-[#8e8e93]'}`}>
                    {awardWinner ? awardWinner.name : isCompleted ? 'No winner' : 'Waiting for result'}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {match.notes && (
          <section className="bento !p-5 sm:!p-6">
            <p className="eyebrow">Notes</p>
            <p className="text-sm text-[#d1d1d6] mt-2 whitespace-pre-line">{match.notes}</p>
          </section>
        )}
      </div>
    </ModalShell>
  );
}

function PlayerAvatar({ player, size = 'md' }: { player?: Player | null; size?: 'sm' | 'md' }) {
  const name = player?.name ?? '?';
  return (
    <span
      className={`${size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-9 h-9 text-sm'} shrink-0 rounded-full bg-[#2c2c2e] overflow-hidden flex items-center justify-center font-bold`}
      aria-hidden="true"
    >
      {player?.avatar ? <img src={player.avatar} alt="" className="w-full h-full object-cover" /> : name.charAt(0).toUpperCase()}
    </span>
  );
}

function SquadColumn({
  title,
  variant,
  players,
  mvpId,
}: {
  title: string;
  variant: 'a' | 'b';
  players: Player[];
  mvpId?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-white/[0.06]">
        <p className="font-bold truncate" style={{ color: variant === 'a' ? 'var(--team-a)' : 'var(--team-b)' }}>
          {title}
        </p>
        <span className="text-xs text-[#8e8e93] tabular">{players.length}</span>
      </div>
      <ul className="mt-1">
        {players.map((p) => (
          <li key={p.id} className="flex items-center gap-2.5 py-2">
            <PlayerAvatar player={p} size="sm" />
            <span className="text-sm truncate flex-1">{p.name}</span>
            {mvpId === p.id && <Award className="w-3.5 h-3.5 shrink-0 text-[#ffd60a]" aria-label="MVP" />}
          </li>
        ))}
        {players.length === 0 && <li className="text-sm text-[#8e8e93] py-2">No players assigned</li>}
      </ul>
    </div>
  );
}

function GoalEventRow({
  scorer,
  assister,
  team,
  ownGoal,
  minute,
  runningScore,
  canDelete,
  onDelete,
}: {
  scorer?: Player | null;
  assister?: Player | null;
  team: 'A' | 'B';
  ownGoal?: boolean;
  minute?: number;
  runningScore: string;
  canDelete: boolean;
  onDelete: () => void;
}) {
  const color = team === 'A' ? 'var(--team-a)' : 'var(--team-b)';
  const name = ownGoal ? `Own goal · Team ${team === 'A' ? 'B' : 'A'}` : scorer?.name ?? 'Unknown scorer';
  const detail = ownGoal ? `Credited to Team ${team}` : assister ? `Assist · ${assister.name}` : 'Solo finish';

  return (
    <div className="flex items-center gap-3 py-3 border-t border-white/[0.06] first:border-t-0">
      <span className="w-11 shrink-0 text-center tabular leading-tight">
        <span className="block text-sm font-bold">{runningScore}</span>
        {minute !== undefined && <span className="block text-[11px] text-[#8e8e93]">{minute}'</span>}
      </span>
      <span className="w-1 self-stretch rounded-full shrink-0" style={{ background: color }} aria-hidden="true" />
      {ownGoal ? <PlayerAvatar /> : <PlayerAvatar player={scorer} />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold truncate">{name}</p>
        <p className="text-xs text-[#8e8e93] truncate">{detail}</p>
      </div>
      <span className="text-xs font-bold shrink-0" style={{ color }}>
        {team}
      </span>
      {canDelete && (
        <button onClick={onDelete} className="btn-danger-soft shrink-0" title="Delete goal" aria-label="Delete goal">
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

function ReminderTeamPanel({
  title,
  variant,
  players,
}: {
  title: string;
  variant: 'a' | 'b';
  players: { id: string; name: string }[];
}) {
  const color = variant === 'a' ? 'var(--team-a)' : 'var(--team-b)';
  return (
    <div className="rounded-2xl bg-black/30 p-4">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <p className="text-sm font-bold" style={{ color }}>{title}</p>
        <p className="text-xs text-[#8e8e93] tabular">{players.length} assigned</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {players.map((player) => (
          <span key={player.id} className="rounded-full bg-white/[0.06] px-3 py-1.5 text-sm">
            {player.name}
          </span>
        ))}
        {players.length === 0 && <p className="text-sm text-[#8e8e93]">No players assigned yet.</p>}
      </div>
    </div>
  );
}

function RsvpCountPill({ label, value, accent, players }: { label: string; value: number; accent: string; players: Player[] }) {
  const visiblePlayers = players.slice(0, 4);
  const overflowCount = players.length - visiblePlayers.length;

  return (
    <div className="rounded-2xl bg-[#1c1c1e] p-3 sm:p-4 flex flex-col">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8e8e93]">{label}</p>
      <p className="tabular text-3xl font-extrabold tracking-tight mt-1" style={{ color: value > 0 ? accent : '#3a3a3c' }}>
        {value}
      </p>
      <div className="mt-3 flex items-center min-h-7">
        {visiblePlayers.length > 0 ? (
          <>
            {visiblePlayers.map((player, index) => (
              <span
                key={player.id}
                className={`relative h-7 w-7 overflow-hidden rounded-full border-2 border-[#1c1c1e] bg-[#2c2c2e] flex items-center justify-center text-[10px] font-bold ${index > 0 ? '-ml-2' : ''}`}
                title={player.name}
              >
                {player.avatar ? <img src={player.avatar} alt={player.name} className="h-full w-full object-cover" /> : player.name.charAt(0).toUpperCase()}
              </span>
            ))}
            {overflowCount > 0 && (
              <span className="-ml-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#1c1c1e] bg-[#3a3a3c] text-[10px] font-semibold">
                +{overflowCount}
              </span>
            )}
          </>
        ) : (
          <p className="text-xs text-[#8e8e93]">No replies</p>
        )}
      </div>
    </div>
  );
}

/* ============================================================
 * Team Assignment Modal
 * ============================================================ */

interface TeamAssignmentModalProps {
  match: Match;
  onClose: () => void;
  onBack: () => void;
  isSuperAdmin: boolean;
  sandboxEnabled: boolean;
  sandboxEmailSet: Set<string>;
}

interface EditAwardsModalProps {
  match: Match;
  onClose: () => void;
  onBack: () => void;
  onSave: (awards: MatchAwards) => Promise<void>;
}

function EditAwardsModal({ match, onClose, onBack, onSave }: EditAwardsModalProps) {
  const [awardTitles, setAwardTitles] = useState<MatchAwards>(getResolvedMatchAwards(match.awards));
  const [saving, setSaving] = useState(false);

  const updateAwardTitle = (key: keyof MatchAwards, title: string) => {
    setAwardTitles((current) => ({
      ...current,
      [key]: {
        ...current[key],
        title,
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(getResolvedMatchAwards(awardTitles));
      toast.success('Award titles updated');
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Failed to update award titles');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="Edit Weekly Awards"
      subtitle="Adjust award titles after the match has been created."
      onClose={onClose}
      maxWidth="38rem"
      footer={
        <>
          <button onClick={onBack} className="btn-secondary inline-flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 py-2.5 disabled:opacity-60">
            {saving ? 'Saving…' : 'Save Awards'}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {([
          ['scorer', 'Top scorer award'],
          ['assist', 'Top assist award'],
          ['goalkeeper', 'Goalkeeper award'],
          ['mvp', 'Best player award'],
        ] as const).map(([key, label]) => (
          <div key={key}>
            <label className="field-label">{label}</label>
            <input
              type="text"
              value={awardTitles[key].title}
              onChange={(e) => updateAwardTitle(key, e.target.value)}
              className="field-input"
              required
            />
          </div>
        ))}
      </div>
    </ModalShell>
  );
}

interface QuickGoalModalProps {
  match: Match;
  onClose: () => void;
  onBack: () => void;
}

function QuickGoalModal({ match, onClose, onBack }: QuickGoalModalProps) {
  const { players, goals, addGoal } = useData();
  const [team, setTeam] = useState<'A' | 'B'>('A');
  const [ownGoal, setOwnGoal] = useState(false);
  const [scorerId, setScorerId] = useState('');
  const [assistId, setAssistId] = useState<string | undefined>(NO_ASSIST_VALUE);
  const [saving, setSaving] = useState(false);

  const teamAPlayers = players.filter((p) => match.teamA.playerIds.includes(p.id));
  const teamBPlayers = players.filter((p) => match.teamB.playerIds.includes(p.id));
  const teamPlayers = team === 'A' ? teamAPlayers : teamBPlayers;
  const matchGoals = goals
    .filter((goal) => goal.matchId === match.id)
    .sort((a, b) => (a.createdAt?.getTime?.() ?? 0) - (b.createdAt?.getTime?.() ?? 0));

  const scorerPlayer = scorerId ? players.find((player) => player.id === scorerId) ?? null : null;
  const normalizedAssistId = assistId === NO_ASSIST_VALUE ? undefined : assistId;
  const assistPlayer = normalizedAssistId
    ? players.find((player) => player.id === normalizedAssistId) ?? null
    : null;
  const ownGoalByTeam = team === 'A' ? 'B' : 'A';

  const handleTeamChange = (nextTeam: 'A' | 'B') => {
    setTeam(nextTeam);
    setOwnGoal(false);
    setScorerId('');
    setAssistId(NO_ASSIST_VALUE);
  };

  const handleSave = async () => {
    if (!ownGoal && !scorerId) {
      toast.error('Pick a scorer');
      return;
    }

    setSaving(true);
    try {
      await addGoal({
        matchId: match.id,
        scorerId: ownGoal ? undefined : scorerId,
        assistId: ownGoal ? undefined : normalizedAssistId,
        team,
        ownGoal,
      });
      toast.success('Goal logged');
      setOwnGoal(false);
      setScorerId('');
      setAssistId(NO_ASSIST_VALUE);
    } catch (error) {
      console.error(error);
      toast.error('Failed to log goal');
    } finally {
      setSaving(false);
    }
  };

  const renderPlayerButton = (player: Player, kind: 'scorer' | 'assist') => {
    const isSelected = kind === 'scorer' ? scorerId === player.id : normalizedAssistId === player.id;
    const disabled = kind === 'assist' && player.id === scorerId;

    return (
      <button
        key={player.id}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (kind === 'scorer') {
            if (isSelected) {
              setScorerId('');
              if (normalizedAssistId === player.id) setAssistId(NO_ASSIST_VALUE);
              return;
            }
            setScorerId(player.id);
            if (normalizedAssistId === player.id) setAssistId(NO_ASSIST_VALUE);
          } else {
            if (isSelected) {
              setAssistId(NO_ASSIST_VALUE);
              return;
            }
            setAssistId(player.id);
          }
        }}
        className={`rounded-2xl border px-3 py-3 text-left transition ${
          isSelected
            ? team === 'A'
              ? 'border-white/40 bg-white/10 text-white'
              : 'border-[#0a84ff]/50 bg-[#0a84ff]/15 text-[#cfe5ff]'
            : 'border-white/10 bg-white/[0.03] text-gray-200 hover:bg-white/[0.06]'
        } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-sm leading-tight break-words">{player.name}</span>
          {isSelected && <CheckCircle className="w-4 h-4 shrink-0" />}
        </div>
      </button>
    );
  };

  return (
    <ModalShell
      title="Log Goal"
      subtitle="Mobile-friendly goal entry for live sideline use."
      onClose={onClose}
      maxWidth="42rem"
      footer={
        <>
          <button onClick={onBack} className="btn-secondary inline-flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <button onClick={onClose} className="btn-secondary">
            Close
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary flex-1 py-2.5 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save Goal'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleTeamChange('A')}
            className={`rounded-2xl border px-4 py-4 text-left transition ${
              team === 'A'
                ? 'border-white/40 bg-white/10'
                : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
            }`}
          >
            <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Team</p>
            <p className="mt-1 font-semibold">Team A</p>
            <p className="text-sm text-gray-500">{teamAPlayers.length} players available</p>
          </button>
          <button
            type="button"
            onClick={() => handleTeamChange('B')}
            className={`rounded-2xl border px-4 py-4 text-left transition ${
              team === 'B'
                ? 'border-[#0a84ff]/50 bg-[#0a84ff]/15'
                : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
            }`}
          >
            <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Team</p>
            <p className="mt-1 font-semibold">Team B</p>
            <p className="text-sm text-gray-500">{teamBPlayers.length} players available</p>
          </button>
        </div>

        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-bold">Scorer</h3>
              <p className="text-sm text-gray-500">Tap the player who scored.</p>
            </div>
            {scorerPlayer && (
              <span className={`btn-pill ${team === 'A' ? 'team-a' : 'team-b'} pointer-events-none`}>
                {scorerPlayer.name}
              </span>
            )}
            {ownGoal && (
              <span className={`btn-pill ${team === 'A' ? 'team-a' : 'team-b'} pointer-events-none`}>
                Own goal by Team {ownGoalByTeam}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setOwnGoal((current) => {
                const next = !current;
                if (next) {
                  setScorerId('');
                  setAssistId(NO_ASSIST_VALUE);
                }
                return next;
              });
            }}
            className={`btn-pill ${ownGoal ? (team === 'A' ? 'team-a' : 'team-b') : ''}`}
          >
            Own goal by Team {ownGoalByTeam}
          </button>
          {ownGoal ? (
            <p className="text-sm text-gray-500 italic">
              This adds a goal for Team {team} without crediting a scorer or assist.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {teamPlayers.map((player) => renderPlayerButton(player, 'scorer'))}
              {teamPlayers.length === 0 && (
                <p className="text-sm text-gray-500 italic">No players assigned to this team.</p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-bold">Assist</h3>
              <p className="text-sm text-gray-500">Optional. Tap no assist if needed.</p>
            </div>
            <button
              type="button"
              onClick={() => setAssistId(NO_ASSIST_VALUE)}
              disabled={ownGoal}
              className={`btn-pill ${normalizedAssistId === undefined && !ownGoal ? (team === 'A' ? 'team-a' : 'team-b') : ''} ${ownGoal ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              No assist
            </button>
          </div>
          {ownGoal ? (
            <p className="text-sm text-gray-500 italic">Assists are not available for own goals.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {teamPlayers
                .filter((player) => player.id !== scorerId)
                .map((player) => renderPlayerButton(player, 'assist'))}
              {teamPlayers.filter((player) => player.id !== scorerId).length === 0 && (
                <p className="text-sm text-gray-500 italic">Only the scorer is available for this assist list.</p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-200">Current selection</p>
              <p className="text-sm text-gray-500">
                Team {team}
                {ownGoal
                  ? ` · own goal by Team ${ownGoalByTeam}`
                  : ` · ${scorerPlayer?.name ?? 'no scorer yet'}${normalizedAssistId ? ` · assist ${assistPlayer?.name ?? 'selected'}` : ' · no assist'}`}
              </p>
            </div>
            <span className="text-xs uppercase tracking-wider text-gray-500 font-semibold">
              {matchGoals.length} logged
            </span>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

function TeamAssignmentModal({
  match,
  onClose,
  onBack,
  isSuperAdmin,
  sandboxEnabled,
  sandboxEmailSet,
}: TeamAssignmentModalProps) {
  const { players, updateMatch } = useData();
  const [teamA, setTeamA] = useState<string[]>(match.teamA.playerIds);
  const [teamB, setTeamB] = useState<string[]>(match.teamB.playerIds);
  const [shuffling, setShuffling] = useState(false);
  const [saving, setSaving] = useState(false);

  const rsvpPlayerIds = new Set((match.rsvps ?? []).map((entry) => entry.playerId));
  const checkedInPlayerIds = new Set(
    (match.rsvps ?? [])
      .filter((entry) => entry.status === 'in')
      .map((entry) => entry.playerId)
  );
  const assignedPlayers = [...teamA, ...teamB];
  const availablePlayers = players.filter(
    (p) =>
      p.status === 'active'
      && !assignedPlayers.includes(p.id)
  );

  const moveToTeamA = (playerId: string) => {
    setTeamB(teamB.filter((id) => id !== playerId));
    setTeamA([...teamA.filter((id) => id !== playerId), playerId]);
  };
  const moveToTeamB = (playerId: string) => {
    setTeamA(teamA.filter((id) => id !== playerId));
    setTeamB([...teamB.filter((id) => id !== playerId), playerId]);
  };
  const removeFromTeam = (playerId: string) => {
    setTeamA(teamA.filter((id) => id !== playerId));
    setTeamB(teamB.filter((id) => id !== playerId));
  };

  const autoShuffle = () => {
    if (shuffling) return;
    setShuffling(true);
    // Clear teams first so chips fly back to Available, then deal them out.
    setTeamA([]);
    setTeamB([]);
    setTimeout(() => {
      const pool = players.filter((p) => p.status === 'active').map((p) => p.id);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const half = Math.ceil(pool.length / 2);
      setTeamA(pool.slice(0, half));
      setTeamB(pool.slice(half));
      setTimeout(() => setShuffling(false), 700);
    }, 280);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateMatch(match.id, {
        teamA: {
          name: match.teamA.name,
          playerIds: teamA,
          ...(match.teamA.score !== undefined && { score: match.teamA.score }),
        },
        teamB: {
          name: match.teamB.name,
          playerIds: teamB,
          ...(match.teamB.score !== undefined && { score: match.teamB.score }),
        },
      });

      const recipients = [
        ...teamA.map((playerId) => {
          const player = players.find((entry) => entry.id === playerId);
          return {
            name: player?.name ?? 'Player',
            email: player?.email ?? '',
            teamName: match.teamA.name,
          };
        }),
        ...teamB.map((playerId) => {
          const player = players.find((entry) => entry.id === playerId);
          return {
            name: player?.name ?? 'Player',
            email: player?.email ?? '',
            teamName: match.teamB.name,
          };
        }),
      ];

      const emailResult = await sendTeamAssignmentEmails({
        matchId: match.id,
        date: formatMatchEmailDate(match.date),
        time: match.time,
        location: match.location,
        notes: match.notes,
        recipients: isSuperAdmin && sandboxEnabled
          ? filterRecipientsForSandbox(recipients, sandboxEmailSet)
          : recipients,
      });

      if (emailResult.skippedCount > 0) {
        toast.success(`Teams updated. Sent ${emailResult.sentCount} emails, skipped ${emailResult.skippedCount}.`);
      } else {
        toast.success(`Teams updated and ${emailResult.sentCount} emails sent.`);
      }
      onClose();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to update teams');
    } finally {
      setSaving(false);
    }
  };

  const chipSpring = { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.7 };

  const renderChip = (playerId: string, side: 'A' | 'B' | 'available') => {
    const player = players.find((p) => p.id === playerId);
    if (!player) return null;
    const isCheckedIn = checkedInPlayerIds.has(playerId);
    const hasRsvp = rsvpPlayerIds.has(playerId);
    return (
      <motion.div
        key={playerId}
        layout
        layoutId={`player-${playerId}`}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.6 }}
        transition={chipSpring}
        whileHover={{ scale: 1.03, y: -2 }}
        whileTap={{ scale: 0.97 }}
        className={`player-chip ${isCheckedIn ? 'ring-1 ring-emerald-400/50 bg-emerald-500/[0.08]' : hasRsvp ? 'ring-1 ring-amber-400/40 bg-amber-500/[0.06]' : ''}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 flex-wrap">
          <motion.span layout="position" className="font-medium min-w-0 flex-1 break-words">
            {player.name}
          </motion.span>
          {hasRsvp && (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                isCheckedIn
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {isCheckedIn ? 'RSVP In' : 'RSVP'}
            </span>
          )}
        </div>
        {side === 'available' ? (
          <div className="flex shrink-0 gap-1 self-start">
            <motion.button
              onClick={() => moveToTeamA(playerId)}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="btn-pill team-a"
            >
              A
            </motion.button>
            <motion.button
              onClick={() => moveToTeamB(playerId)}
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="btn-pill team-b"
            >
              B
            </motion.button>
          </div>
        ) : (
          <div className="flex gap-1 items-center">
            <motion.button
              onClick={() => (side === 'A' ? moveToTeamB(playerId) : moveToTeamA(playerId))}
              whileHover={{ scale: 1.15, rotate: 180 }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="text-gray-400 hover:text-emerald-300"
              title={`Swap to Team ${side === 'A' ? 'B' : 'A'}`}
            >
              <ArrowRightLeft className="w-4 h-4" />
            </motion.button>
            <motion.button
              onClick={() => removeFromTeam(playerId)}
              whileHover={{ scale: 1.15, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="text-rose-400 hover:text-rose-300"
            >
              <XCircle className="w-4 h-4" />
            </motion.button>
          </div>
        )}
      </motion.div>
    );
  };

  const Count = ({ value }: { value: number }) => (
    <span className="count relative inline-block min-w-[1.5em] text-center overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: -14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 14, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 28 }}
          className="inline-block"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );

  return (
    <ModalShell
      title="Team Assignment"
      subtitle={`${assignedPlayers.length} assigned · ${availablePlayers.length} available · RSVP players highlighted`}
      onClose={onClose}
      maxWidth="60rem"
      footer={
        <>
          <button onClick={onBack} className="btn-secondary inline-flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <motion.button
            onClick={autoShuffle}
            disabled={shuffling}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            className="btn-secondary inline-flex items-center gap-2 disabled:opacity-60"
            title="Auto-balance teams"
          >
            <motion.span
              animate={shuffling ? { rotate: 360 } : { rotate: 0 }}
              transition={shuffling ? { duration: 0.6, repeat: Infinity, ease: 'linear' } : { duration: 0.4 }}
              className="inline-flex"
            >
              <Shuffle className="w-4 h-4" />
            </motion.span>
            {shuffling ? 'Shuffling…' : 'Auto Shuffle'}
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </motion.button>
          <motion.button
            onClick={handleSave}
            disabled={saving}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="btn-primary flex-1 py-2.5 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save Teams'}
          </motion.button>
        </>
      }
    >
      <motion.div
        layout
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* Team A */}
        <motion.div
          layout
          className="team-panel a relative overflow-hidden"
          animate={{ boxShadow: teamA.length > 0 ? '0 0 0 1px rgba(16,185,129,0.35), 0 0 30px -10px rgba(16,185,129,0.4)' : '0 0 0 1px rgba(255,255,255,0.05)' }}
          transition={{ duration: 0.4 }}
        >
          <div className="team-panel-title">
            <span className="name">Team A</span>
            <Count value={teamA.length} />
          </div>
          <div className="space-y-2 min-h-[60px]">
            <AnimatePresence mode="popLayout">
              {teamA.map((id) => renderChip(id, 'A'))}
            </AnimatePresence>
            {teamA.length === 0 && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-sm text-gray-500 italic"
              >
                Drop players here
              </motion.p>
            )}
          </div>
        </motion.div>

        {/* Available */}
        <motion.div
          layout
          className="team-panel"
          style={{ ['--team-color' as any]: '#8b5cf6' }}
        >
          <div className="team-panel-title">
            <span className="name">Available</span>
            <Count value={availablePlayers.length} />
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            <AnimatePresence mode="popLayout">
              {availablePlayers.map((player) => renderChip(player.id, 'available'))}
            </AnimatePresence>
            {availablePlayers.length === 0 && (
              <motion.p
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-sm text-emerald-300/80 italic flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                All players assigned
              </motion.p>
            )}
          </div>
        </motion.div>

        {/* Team B */}
        <motion.div
          layout
          className="team-panel b relative overflow-hidden"
          animate={{ boxShadow: teamB.length > 0 ? '0 0 0 1px rgba(244,63,94,0.35), 0 0 30px -10px rgba(244,63,94,0.4)' : '0 0 0 1px rgba(255,255,255,0.05)' }}
          transition={{ duration: 0.4 }}
        >
          <div className="team-panel-title">
            <span className="name">Team B</span>
            <Count value={teamB.length} />
          </div>
          <div className="space-y-2 min-h-[60px]">
            <AnimatePresence mode="popLayout">
              {teamB.map((id) => renderChip(id, 'B'))}
            </AnimatePresence>
            {teamB.length === 0 && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-sm text-gray-500 italic"
              >
                Drop players here
              </motion.p>
            )}
          </div>
        </motion.div>
      </motion.div>
    </ModalShell>
  );
}

/* ============================================================
 * Record Result Modal
 * ============================================================ */

interface RecordResultModalProps {
  match: Match;
  onClose: () => void;
  onBack: () => void;
  isSuperAdmin: boolean;
  sandboxEnabled: boolean;
  sandboxEmailSet: Set<string>;
}

type GoalDraft = Omit<Goal, 'id' | 'matchId' | 'createdAt'>;
type SaveDraft = SaveEntry;
const OWN_GOAL_VALUE = '__OWN_GOAL__';
const NO_ASSIST_VALUE = '__NO_ASSIST__';

function RecordResultModal({
  match,
  onClose,
  onBack,
  isSuperAdmin,
  sandboxEnabled,
  sandboxEmailSet,
}: RecordResultModalProps) {
  const { players, goals: allGoals, recordResult } = useData();
  const existingGoals = allGoals
    .filter((goal) => goal.matchId === match.id)
    .sort((a, b) => (a.minute ?? 999) - (b.minute ?? 999));
  const existingGoalTotals = existingGoals.reduce(
    (totals, goal) => {
      if (goal.team === 'A') {
        totals.teamA += 1;
      } else {
        totals.teamB += 1;
      }
      return totals;
    },
    { teamA: 0, teamB: 0 }
  );
  const [goals, setGoals] = useState<GoalDraft[]>(
    existingGoals.map((goal) => ({
      scorerId: goal.scorerId,
      assistId: goal.assistId ?? NO_ASSIST_VALUE,
      team: goal.team,
      ownGoal: goal.ownGoal ?? false,
      minute: goal.minute,
    }))
  );
  const [saves, setSaves] = useState<Record<string, number>>(
    Object.fromEntries((match.saves ?? []).map((entry) => [entry.playerId, entry.saves]))
  );
  const [saving, setSaving] = useState(false);
  const normalizedGoals = goals.map((goal) => ({
    ...goal,
    assistId: goal.assistId === NO_ASSIST_VALUE ? undefined : goal.assistId,
  }));
  const goalTotals = goals.reduce(
    (totals, goal) => {
      if (goal.team === 'A') {
        totals.teamA += 1;
      } else {
        totals.teamB += 1;
      }
      return totals;
    },
    { teamA: 0, teamB: 0 }
  );

  const teamAPlayers = players.filter((p) => match.teamA.playerIds.includes(p.id));
  const teamBPlayers = players.filter((p) => match.teamB.playerIds.includes(p.id));
  const saveEligiblePlayers = [...teamAPlayers, ...teamBPlayers];
  const suggestedMvpId = getSuggestedMvpId({
    playerIds: [...match.teamA.playerIds, ...match.teamB.playerIds],
    goals: normalizedGoals,
    saves: (Object.entries(saves) as Array<[string, number]>)
      .map(([playerId, total]) => ({ playerId, saves: total }))
      .filter((entry) => entry.saves > 0),
  });
  const suggestedMvp = suggestedMvpId
    ? players.find((player) => player.id === suggestedMvpId)
    : null;
  const suggestedAwards = getAwardWinners({
    awards: match.awards,
    goals: normalizedGoals,
    saves: (Object.entries(saves) as Array<[string, number]>)
      .map(([playerId, total]) => ({ playerId, saves: total }))
      .filter((entry) => entry.saves > 0),
    suggestedMvpId,
    players,
  });

  const addGoalRow = (team: 'A' | 'B') => {
    setGoals([...goals, { scorerId: '', assistId: NO_ASSIST_VALUE, team, ownGoal: false, minute: undefined }]);
  };
  const updateGoal = (index: number, patch: Partial<GoalDraft>) => {
    setGoals(goals.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  };
  const removeGoal = (index: number) => setGoals(goals.filter((_, i) => i !== index));
  const updateSaves = (playerId: string, value: number) => {
    setSaves((current) => ({ ...current, [playerId]: value }));
  };

  const handleSave = async () => {
    if (goals.some((g) => !g.ownGoal && !g.scorerId)) {
      toast.error('All goals need a scorer');
      return;
    }

    const saveEntries: SaveDraft[] = (Object.entries(saves) as Array<[string, number]>)
      .map(([playerId, total]) => ({ playerId, saves: total }))
      .filter((entry) => entry.saves > 0);
    setSaving(true);
    try {
      const result = await recordResult(match.id, goalTotals.teamA, goalTotals.teamB, normalizedGoals, saveEntries, suggestedMvpId);
      try {
        const emailResult = await sendMatchRecapEmails({
          matchId: match.id,
          date: formatMatchEmailDate(match.date),
          time: match.time,
          location: match.location,
          recap: result.recap,
          recipients: isSuperAdmin && sandboxEnabled
            ? filterRecipientsForSandbox(
                players
                  .filter((player) => player.status === 'active')
                  .map((player) => ({
                    name: player.name || 'Player',
                    email: player.email ?? '',
                  })),
                sandboxEmailSet
              )
            : players
                .filter((player) => player.status === 'active')
                .map((player) => ({
                  name: player.name || 'Player',
                  email: player.email ?? '',
                })),
        });

        if (emailResult.skippedCount > 0) {
          toast.success(
            `${match.status === 'completed' ? 'Result updated' : 'Result recorded'}. Recap emailed to ${emailResult.sentCount} players, skipped ${emailResult.skippedCount}.`
          );
        } else {
          toast.success(
            `${match.status === 'completed' ? 'Result updated' : 'Result recorded'}. Recap emailed to ${emailResult.sentCount} players.`
          );
        }
      } catch (emailError) {
        console.error(emailError);
        toast.success(match.status === 'completed' ? 'Result updated' : 'Result recorded');
        toast.error(emailError instanceof Error ? emailError.message : 'Result saved, but recap emails failed');
      }
      onClose();
    } catch (err) {
      console.error(err);
      toast.error(
        err instanceof Error
          ? err.message
          : match.status === 'completed'
          ? 'Failed to update result'
          : 'Failed to record result'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderGoalRow = (g: GoalDraft, idx: number) => {
    const scorerPool = g.team === 'A' ? teamAPlayers : teamBPlayers;
    const ownGoalByTeam = g.team === 'A' ? 'B' : 'A';
    return (
      <motion.div
        key={idx}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap gap-2 items-center p-3 rounded-xl border border-white/5 bg-white/[0.02]"
      >
        <span className={`btn-pill ${g.team === 'A' ? 'team-a' : 'team-b'} pointer-events-none`}>
          Team {g.team}
        </span>
        <select
          value={g.ownGoal ? OWN_GOAL_VALUE : (g.scorerId ?? '')}
          onChange={(e) => {
            if (e.target.value === OWN_GOAL_VALUE) {
              updateGoal(idx, { scorerId: undefined, assistId: undefined, ownGoal: true });
              return;
            }
            updateGoal(idx, { scorerId: e.target.value, ownGoal: false });
          }}
          className="field-input text-sm flex-1 min-w-[140px] py-1.5"
        >
          <option value="">Scorer…</option>
          <option value={OWN_GOAL_VALUE}>Own goal by Team {ownGoalByTeam}</option>
          {scorerPool.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select
          value={g.assistId ?? NO_ASSIST_VALUE}
          onChange={(e) => updateGoal(idx, { assistId: e.target.value })}
          disabled={g.ownGoal}
          className={`field-input text-sm flex-1 min-w-[140px] py-1.5 ${g.ownGoal ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <option value={NO_ASSIST_VALUE}>No assist</option>
          {scorerPool.filter((p) => p.id !== g.scorerId).map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <input
          type="number"
          min={0}
          placeholder="Min"
          value={g.minute ?? ''}
          onChange={(e) => updateGoal(idx, { minute: e.target.value ? parseInt(e.target.value, 10) : undefined })}
          className="field-input w-20 py-1.5 text-sm"
        />
        <button onClick={() => removeGoal(idx)} className="btn-danger-soft">
          <XCircle className="w-4 h-4" />
        </button>
      </motion.div>
    );
  };

  return (
    <ModalShell
      title={match.status === 'completed' ? 'Edit Result' : 'Record Result'}
      subtitle={
        existingGoals.length > 0 && match.status !== 'completed'
          ? 'Final score is prefilled from the goals already logged during play.'
          : 'Set final score, goalscorers, saves, and let the weekly awards auto-assign.'
      }
      onClose={onClose}
      maxWidth="48rem"
      footer={
        <>
          <button onClick={onBack} className="btn-secondary inline-flex items-center gap-2">
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary flex-1 py-2.5 disabled:opacity-50"
          >
            {saving ? 'Saving…' : match.status === 'completed' ? 'Update Result' : 'Save Result'}
          </button>
        </>
      }
    >
      {/* Score */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3 mb-8">
        <div className="team-panel a">
          <div className="team-panel-title">
            <span className="name">Team A</span>
          </div>
          <input
            type="number"
            value={goalTotals.teamA}
            readOnly
            aria-readonly="true"
            className="score-input cursor-default"
          />
        </div>
        <div className="vs-divider mb-3">VS</div>
        <div className="team-panel b">
          <div className="team-panel-title">
            <span className="name">Team B</span>
          </div>
          <input
            type="number"
            value={goalTotals.teamB}
            readOnly
            aria-readonly="true"
            className="score-input cursor-default"
          />
        </div>
      </div>
      <p className="text-xs text-gray-500 -mt-5 mb-6">
        Final score is calculated from the logged goal rows, so match score, events, and leaderboard stats stay in sync.
      </p>

      {/* Goals */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold">Goals</h3>
          <div className="flex gap-2">
            <button onClick={() => addGoalRow('A')} className="btn-pill team-a">
              <Plus className="w-3 h-3" /> Team A
            </button>
            <button onClick={() => addGoalRow('B')} className="btn-pill team-b">
              <Plus className="w-3 h-3" /> Team B
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <AnimatePresence>{goals.map(renderGoalRow)}</AnimatePresence>
          {goals.length === 0 && (
            <p className="text-sm text-gray-500 italic text-center py-6">
              No goals added — a scoreless result will be recorded.
            </p>
          )}
        </div>
      </div>

      <div className="mt-8">
        <div className="mb-6 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/20">
                <Award className="w-5 h-5 text-emerald-300" />
              </div>
              <div>
                <p className="font-medium text-emerald-200">
                  {suggestedMvp?.name ?? 'No MVP suggested yet'}
                </p>
                <p className="text-sm text-emerald-100/70">
                  Auto-suggested from goals, assists, and save points
                </p>
              </div>
            </div>
            <span className="btn-pill team-a pointer-events-none">MVP</span>
          </div>
        </div>

        <div className="mb-6 rounded-xl border border-white/5 bg-white/[0.02] p-4">
          <div className="mb-3">
            <h3 className="font-bold">Award Preview</h3>
            <p className="text-sm text-gray-500">These update live as you enter goals and saves.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              ['scorer', 'Scorer'],
              ['assist', 'Assist'],
              ['goalkeeper', 'Goalkeeper'],
              ['mvp', 'Best Player'],
            ] as const).map(([key, fallbackLabel]) => {
              const winner = suggestedAwards[key].winnerId
                ? players.find((player) => player.id === suggestedAwards[key].winnerId)
                : null;

              return (
                <div key={key} className="rounded-xl border border-white/5 bg-black/20 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                    {fallbackLabel}
                  </p>
                  <p className="font-medium">{suggestedAwards[key].title}</p>
                  <p className="text-sm text-gray-400 mt-1">{winner?.name ?? 'No winner yet'}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold">Saves</h3>
          <p className="text-sm text-gray-500">You can log saves for any player. 1 point per 4 saves.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {saveEligiblePlayers.map((player) => {
            const team = match.teamA.playerIds.includes(player.id) ? 'A' : 'B';
            return (
              <div
                key={player.id}
                className="p-4 rounded-xl border border-white/5 bg-white/[0.02] space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{player.name}</p>
                    <p className="text-sm text-gray-500">Team {team}</p>
                  </div>
                  <span className={`btn-pill ${team === 'A' ? 'team-a' : 'team-b'} pointer-events-none`}>
                    Team {team}
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  value={saves[player.id] ?? 0}
                  onChange={(e) => updateSaves(player.id, parseInt(e.target.value || '0', 10))}
                  className="field-input"
                  placeholder="0"
                />
              </div>
            );
          })}
          {saveEligiblePlayers.length === 0 && (
            <p className="text-sm text-gray-500 italic text-center py-6 col-span-full">
              No players assigned to this match yet.
            </p>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
