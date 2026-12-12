import type { Player } from '../../../types';

interface PlayerAvatarProps {
  player?: Pick<Player, 'name' | 'avatar'>;
  size?: number;
  /** Cuts the avatar out of the card with a surface-coloured border, for overlapping stacks. */
  ring?: boolean;
  className?: string;
}

export function PlayerAvatar({ player, size = 40, ring = false, className = '' }: PlayerAvatarProps) {
  return (
    <span
      className={`shrink-0 rounded-full bg-[#2c2c2e] overflow-hidden inline-flex items-center justify-center font-bold ${
        ring ? 'border-[3px] border-[var(--surface)]' : ''
      } ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {player?.avatar ? (
        <img src={player.avatar} alt="" className="w-full h-full object-cover" />
      ) : (
        (player?.name ?? '—').charAt(0).toUpperCase()
      )}
    </span>
  );
}
