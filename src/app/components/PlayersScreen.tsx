import { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Player, PlayerStatsLine } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { uploadToImageKit } from '../../lib/imagekit';
import { getPlayerAwardCounts } from '../../lib/matchAwards';
import { getTotalPoints, normalizePlayerStats } from '../../lib/playerStats';
import { getPlayerRecentForm } from '../../lib/storyStats';
import { Plus, Pencil, Trash2, User, Upload, X, Search } from 'lucide-react';
import { toast } from 'sonner';

interface PlayersScreenProps {
  onSelectPlayer?: (id: string) => void;
}

const positionFilters = [
  { id: 'all', label: 'All' },
  { id: 'Forward', label: 'FWD' },
  { id: 'Midfielder', label: 'MID' },
  { id: 'Defender', label: 'DEF' },
  { id: 'Goalkeeper', label: 'GK' },
] as const;

const positionShort: Record<string, string> = {
  Forward: 'FWD',
  Midfielder: 'MID',
  Defender: 'DEF',
  Goalkeeper: 'GK',
};

export function PlayersScreen({ onSelectPlayer }: PlayersScreenProps) {
  const { isAdmin } = useAuth();
  const { players, matches, addPlayer, updatePlayer, deletePlayer } = useData();
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<(typeof positionFilters)[number]['id']>('all');

  const activeCount = players.filter((p) => p.status === 'active').length;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...players]
      .filter((p) => position === 'all' || p.position === position)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.nickname?.toLowerCase().includes(q))
      .sort((a, b) => getTotalPoints(b) - getTotalPoints(a));
  }, [players, query, position]);

  const handleDeletePlayer = async (id: string) => {
    if (!confirm('Are you sure you want to delete this player?')) return;
    try {
      await deletePlayer(id);
      toast.success('Player deleted');
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to delete player');
    }
  };

  return (
    <div className="px-4 sm:px-6 pt-6 lg:pt-10 max-w-6xl mx-auto">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="px-1">
          <p className="eyebrow">
            {players.length} players · {activeCount} active
          </p>
          <h1 className="page-title mt-2">Players</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 h-11 px-4 rounded-full bg-[var(--surface-2)] text-[#a1a1a6]">
            <Search className="w-4 h-4" strokeWidth={2} />
            <span className="sr-only">Search players</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              className="!bg-transparent !border-0 outline-none text-[15px] text-[var(--foreground)] w-36 placeholder:text-[#8e8e93]"
            />
          </label>
          <div role="tablist" aria-label="Position" className="segmented">
            {positionFilters.map((f) => {
              const active = position === f.id;
              return (
                <button key={f.id} type="button" role="tab" aria-selected={active} onClick={() => setPosition(f.id)}>
                  {active && (
                    <motion.span
                      layoutId="players-filter"
                      className="segmented-thumb"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              );
            })}
          </div>
          {isAdmin && (
            <button type="button" onClick={() => setShowAddModal(true)} className="btn-primary !py-2.5 !px-5">
              <Plus className="w-4 h-4" strokeWidth={2.25} />
              Add player
            </button>
          )}
        </div>
      </header>

      {players.length === 0 ? (
        <div className="bento mt-8 text-center !py-14">
          <User className="w-10 h-10 text-[#8e8e93] mx-auto mb-3" strokeWidth={1.5} />
          <p className="text-[#a1a1a6]">No players yet. {isAdmin ? 'Add some or wait for users to sign in with Google.' : ''}</p>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-[#a1a1a6] mt-10 px-1">No players match.</p>
      ) : (
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5 mt-8"
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.035 } } }}
        >
          {visible.map((player) => {
            const awardCounts = getPlayerAwardCounts(matches, player.id);
            const totalAwards = awardCounts.scorer + awardCounts.assist + awardCounts.goalkeeper + awardCounts.mvp;
            const hasManualAdjustment = hasNonZeroStatAdjustment(player.manualStatsAdjustment);
            const winRate = player.matchesPlayed > 0 ? `${Math.round((player.wins / player.matchesPlayed) * 100)}%` : '—';
            const form = getPlayerRecentForm(matches, player.id, 5);

            return (
              <motion.div
                key={player.id}
                className="bento group !p-6 transition-colors hover:border-white/15"
                variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}
                whileHover={{ y: -3 }}
              >
                <button
                  type="button"
                  onClick={() => onSelectPlayer?.(player.id)}
                  className="absolute inset-0 z-0 rounded-[inherit]"
                  aria-label={`Open ${player.name}`}
                />
                <span
                  aria-hidden="true"
                  className="tabular absolute -right-1 -top-5 text-[120px] font-extrabold leading-none tracking-[-0.06em] text-white/[0.04] pointer-events-none"
                >
                  {getTotalPoints(player)}
                </span>

                <div className="relative pointer-events-none flex items-start justify-between">
                  <div className="w-16 h-16 rounded-full bg-[#2c2c2e] overflow-hidden flex items-center justify-center text-2xl font-bold">
                    {player.avatar ? (
                      <img src={player.avatar} alt="" className="w-full h-full object-cover" />
                    ) : (
                      player.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  {player.position && (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--surface-2)] text-xs font-semibold text-[#a1a1a6]">
                      {positionShort[player.position] ?? player.position}
                    </span>
                  )}
                </div>

                <div className="relative pointer-events-none">
                  <p className="mt-4 text-xl font-bold tracking-tight truncate">{player.name}</p>
                  <p className="text-sm text-[#a1a1a6] truncate">{player.nickname ? `"${player.nickname}"` : '\u00a0'}</p>

                  <div className="tabular grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-white/10">
                    <Stat value={player.totalGoals} label="Goals" />
                    <Stat value={player.totalAssists} label="Assists" />
                    <Stat value={winRate} label="Win rate" />
                  </div>

                  <div className="flex items-center justify-between mt-4 gap-2">
                    <div className="flex gap-1" aria-label={`Form: ${form.map((f) => f.result).join(' ') || 'none'}`}>
                      {form.map((f) => (
                        <span key={f.match.id} className={`form-dot ${f.result} !w-2.5 !h-2.5`} />
                      ))}
                    </div>
                    <span className={`text-xs font-semibold ${player.status === 'active' ? 'text-[#a1a1a6]' : 'text-[#ff9f0a]'}`}>
                      {player.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {(totalAwards > 0 || player.cancellations > 0 || hasManualAdjustment) && (
                    <div className="tabular flex flex-wrap gap-1.5 mt-4 text-xs">
                      {totalAwards > 0 && (
                        <span className="px-2 py-1 rounded-full bg-[rgba(255,214,10,0.12)] text-[#ffd60a] font-semibold">
                          {totalAwards} {totalAwards === 1 ? 'award' : 'awards'}
                        </span>
                      )}
                      {player.cancellations > 0 && (
                        <span className="px-2 py-1 rounded-full bg-[rgba(255,159,10,0.12)] text-[#ff9f0a] font-semibold">
                          Otkazao {player.cancellations}× · −{player.cancellations}
                        </span>
                      )}
                      {hasManualAdjustment && (
                        <span className="px-2 py-1 rounded-full bg-[var(--surface-2)] text-[#a1a1a6]">Manual adj.</span>
                      )}
                    </div>
                  )}
                </div>

                {isAdmin && (
                  <div className="relative z-10 flex gap-1 mt-4 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => setEditingPlayer(player)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface-2)] text-xs font-medium hover:bg-[var(--surface-3)]"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePlayer(player.id)}
                      aria-label={`Delete ${player.name}`}
                      className="inline-flex items-center px-2.5 py-1.5 rounded-full text-[#ff453a] hover:bg-[rgba(255,69,58,0.12)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {showAddModal && (
        <PlayerModal
          onClose={() => setShowAddModal(false)}
          onSave={async (data) => {
            try {
              await addPlayer({
                ...data,
                totalGoals: 0,
                totalAssists: 0,
                totalSaves: 0,
                cancellations: 0,
                matchesPlayed: 0,
                wins: 0,
                losses: 0,
                draws: 0,
              });
              setShowAddModal(false);
              toast.success('Player added');
            } catch (err) {
              console.error(err);
              toast.error('Failed to add player');
            }
          }}
        />
      )}

      {editingPlayer && (
        <PlayerModal
          player={editingPlayer}
          onClose={() => setEditingPlayer(null)}
          onSave={async (data) => {
            try {
              await updatePlayer(editingPlayer.id, data);
              setEditingPlayer(null);
              toast.success('Player updated');
            } catch (err) {
              console.error(err);
              toast.error('Failed to update player');
            }
          }}
        />
      )}
    </div>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div>
      <p className="text-xl font-bold">{value}</p>
      <p className="text-xs text-[#a1a1a6]">{label}</p>
    </div>
  );
}

interface PlayerFormData {
  name: string;
  email: string;
  nickname: string;
  position: string;
  status: 'active' | 'inactive';
  avatar: string;
  manualStatsAdjustment: PlayerStatsLine;
}

interface PlayerModalProps {
  player?: Player;
  onClose: () => void;
  onSave: (data: PlayerFormData) => void | Promise<void>;
}

function PlayerModal({ player, onClose, onSave }: PlayerModalProps) {
  const [formData, setFormData] = useState<PlayerFormData>({
    name: player?.name ?? '',
    email: player?.email ?? '',
    nickname: player?.nickname ?? '',
    position: player?.position ?? '',
    status: player?.status ?? 'active',
    avatar: player?.avatar ?? '',
    manualStatsAdjustment: normalizePlayerStats(player?.manualStatsAdjustment),
  });
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarChange = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadToImageKit(file, 'avatars');
      setFormData((prev) => ({ ...prev, avatar: url }));
      toast.success('Image uploaded');
    } catch (err) {
      console.error(err);
      toast.error('Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel !block max-w-md p-6 overflow-y-auto">
        <h2 className="modal-title mb-6">
          {player ? 'Edit Player' : 'Add New Player'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="field-label">Photo</label>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-[#2c2c2e] overflow-hidden flex items-center justify-center shrink-0">
                {formData.avatar ? (
                  <img src={formData.avatar} alt="avatar" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-8 h-8 text-[#8e8e93]" strokeWidth={1.5} />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAvatarChange(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="btn-secondary !py-2 text-sm disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  {uploading ? 'Uploading…' : formData.avatar ? 'Replace' : 'Upload'}
                </button>
                {formData.avatar && (
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, avatar: '' })}
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-[#ff453a] hover:bg-[rgba(255,69,58,0.12)] rounded-full transition"
                  >
                    <X className="w-4 h-4" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="field-label">Name *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="field-input"
              required
            />
          </div>

          <div>
            <label className="field-label">Email *</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="field-input"
              required
            />
          </div>

          <div>
            <label className="field-label">Nickname</label>
            <input
              type="text"
              value={formData.nickname}
              onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
              className="field-input"
            />
          </div>

          <div>
            <label className="field-label">Position</label>
            <select
              value={formData.position}
              onChange={(e) => setFormData({ ...formData, position: e.target.value })}
              className="field-input"
            >
              <option value="">Select position</option>
              <option value="Goalkeeper">Goalkeeper</option>
              <option value="Defender">Defender</option>
              <option value="Midfielder">Midfielder</option>
              <option value="Forward">Forward</option>
            </select>
          </div>

          <div>
            <label className="field-label">Status</label>
            <select
              value={formData.status}
              onChange={(e) =>
                setFormData({ ...formData, status: e.target.value as 'active' | 'inactive' })
              }
              className="field-input"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="rounded-2xl bg-[var(--surface-2)] p-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Manual stat adjustments</h3>
              <p className="text-xs text-gray-500 mt-1">
                Match results stay the source of truth. These values are added on top of match-derived totals.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <StatAdjustmentInput
                label="Goals"
                value={formData.manualStatsAdjustment.totalGoals}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      totalGoals: value,
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Assists"
                value={formData.manualStatsAdjustment.totalAssists}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      totalAssists: value,
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Saves"
                value={formData.manualStatsAdjustment.totalSaves}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      totalSaves: value,
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Otkazao"
                value={formData.manualStatsAdjustment.cancellations}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      cancellations: Math.max(0, value),
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Appearances"
                value={formData.manualStatsAdjustment.matchesPlayed}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      matchesPlayed: value,
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Wins"
                value={formData.manualStatsAdjustment.wins}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      wins: value,
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Draws"
                value={formData.manualStatsAdjustment.draws}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      draws: value,
                    },
                  })
                }
              />
              <StatAdjustmentInput
                label="Losses"
                value={formData.manualStatsAdjustment.losses}
                onChange={(value) =>
                  setFormData({
                    ...formData,
                    manualStatsAdjustment: {
                      ...formData.manualStatsAdjustment,
                      losses: value,
                    },
                  })
                }
              />
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary flex-1 !py-2.5"
            >
              {player ? 'Update' : 'Add'} Player
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StatAdjustmentInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="field-input"
      />
    </div>
  );
}

function hasNonZeroStatAdjustment(stats?: PlayerStatsLine) {
  if (!stats) return false;

  return Object.values(stats).some((value) => value !== 0);
}
