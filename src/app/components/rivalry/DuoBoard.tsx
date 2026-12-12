import { useMemo } from 'react';
import type { Goal, Match, Player } from '../../../types';
import { getDuos, type DuoStat } from '../../../lib/rivalry';
import { PlayerAvatar } from './PlayerAvatar';

interface DuoBoardProps {
  players: Player[];
  matches: Match[];
  goals: Goal[];
  onOpenDuo: (aId: string, bId: string) => void;
}

export function DuoBoard({ players, matches, goals, onOpenDuo }: DuoBoardProps) {
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const duos = useMemo(() => {
    const strict = getDuos(matches, goals, 3);
    return strict.length >= 4 ? strict : getDuos(matches, goals, 2);
  }, [matches, goals]);

  if (duos.length < 2) return null;

  const best = duos.slice(0, 5);
  const worst = duos
    .slice(-3)
    .reverse()
    .filter((d) => !best.includes(d));

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-2xl font-extrabold tracking-[-0.03em]">Duos</h2>
        <p className="text-[13px] text-[#a1a1a6]">% of points won together</p>
      </div>
      <div className="grid gap-4 lg:gap-5 lg:grid-cols-2 mt-4">
        <div className="bento">
          <p className="eyebrow">Best together</p>
          <DuoList duos={best} byId={byId} onOpen={onOpenDuo} ranked />
        </div>
        {worst.length > 0 && (
          <div className="bento">
            <p className="eyebrow">Keep them apart</p>
            <DuoList duos={worst} byId={byId} onOpen={onOpenDuo} negative />
          </div>
        )}
      </div>
    </section>
  );
}

function DuoList({
  duos,
  byId,
  onOpen,
  ranked = false,
  negative = false,
}: {
  duos: DuoStat[];
  byId: Map<string, Player>;
  onOpen: (a: string, b: string) => void;
  ranked?: boolean;
  negative?: boolean;
}) {
  return (
    <ul className="mt-2 divide-y divide-white/10">
      {duos.map((d, i) => {
        const [a, b] = d.ids.map((id) => byId.get(id));
        return (
          <li key={d.ids.join('|')}>
            <button type="button" onClick={() => onOpen(d.ids[0], d.ids[1])} className="w-full flex items-center gap-3 py-3 text-left group">
              {ranked && <span className="tabular w-4 text-[15px] font-bold text-[#a1a1a6]">{i + 1}</span>}
              <span className="flex shrink-0">
                <PlayerAvatar player={a} size={40} ring />
                <PlayerAvatar player={b} size={40} ring className="-ml-3" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate group-hover:underline">
                  {a?.name ?? '?'} + {b?.name ?? '?'}
                </span>
                <span className="block tabular text-[13px] text-[#a1a1a6]">
                  {d.wins}-{d.draws}-{d.losses} in {d.played}
                  {d.links > 0 ? ` · ${d.links} goal ${d.links === 1 ? 'combo' : 'combos'}` : ''}
                </span>
              </span>
              <span className={`tabular text-xl font-extrabold ${negative ? 'text-[var(--accent-rose)]' : ''}`}>
                {Math.round(d.share * 100)}%
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
