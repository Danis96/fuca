import type { Player } from '../../../types';
import type { ChemistryReport } from '../../../lib/rivalry';
import { PlayerAvatar } from './PlayerAvatar';

interface ChemistryPanelProps {
  report: ChemistryReport;
  playersById: Map<string, Player>;
  onOpenRival: (id: string) => void;
}

const pct = (share: number) => `${Math.round(share * 100)}%`;

export function ChemistryPanel({ report, playersById, onOpenRival }: ChemistryPanelProps) {
  const best = report.partners.slice(0, 3);
  const worst = report.partners.length > 3 ? report.partners[report.partners.length - 1] : null;
  const nemesis = [...report.rivals].reverse().find((r) => r.losses > r.wins) ?? null;
  const victim = report.rivals.find((r) => r.wins > r.losses) ?? null;

  if (!report.partners.length && !report.rivals.length) {
    return <p className="text-sm text-[#a1a1a6] mt-3">Needs at least 2 matches with the same players.</p>;
  }

  const extras = [
    worst && {
      key: 'worst',
      title: 'Worst with',
      id: worst.partnerId,
      value: pct(worst.share),
      sub: `${worst.wins}-${worst.draws}-${worst.losses} together`,
      tone: 'text-[var(--accent-rose)]',
    },
    nemesis && {
      key: 'nemesis',
      title: 'Nemesis',
      id: nemesis.opponentId,
      value: `${nemesis.wins}-${nemesis.draws}-${nemesis.losses}`,
      sub: 'record against',
      tone: 'text-[var(--accent-rose)]',
    },
    victim && {
      key: 'victim',
      title: 'Favourite opponent',
      id: victim.opponentId,
      value: `${victim.wins}-${victim.draws}-${victim.losses}`,
      sub: 'record against',
      tone: 'text-[var(--brand)]',
    },
  ].filter(Boolean) as Array<{ key: string; title: string; id: string; value: string; sub: string; tone: string }>;

  return (
    <div className="grid gap-x-8 gap-y-2 md:grid-cols-2 mt-2">
      <div>
        <p className="text-[13px] text-[#a1a1a6] mt-2">Best with</p>
        <ul className="divide-y divide-white/10">
          {best.map((p) => {
            const partner = playersById.get(p.partnerId);
            return (
              <li key={p.partnerId}>
                <button type="button" onClick={() => onOpenRival(p.partnerId)} className="w-full flex items-center gap-3 py-3 text-left group">
                  <PlayerAvatar player={partner} size={40} />
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold truncate group-hover:underline">{partner?.name ?? 'Unknown'}</span>
                    <span className="block tabular text-[13px] text-[#a1a1a6]">
                      {p.wins}-{p.draws}-{p.losses}
                      {p.links > 0 ? ` · ${p.links} goal ${p.links === 1 ? 'combo' : 'combos'}` : ''}
                    </span>
                  </span>
                  <span className="tabular text-xl font-extrabold">{pct(p.share)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {extras.length > 0 && (
        <ul className="divide-y divide-white/10 md:mt-[26px]">
          {extras.map((e) => {
            const player = playersById.get(e.id);
            return (
              <li key={e.key}>
                <button type="button" onClick={() => onOpenRival(e.id)} className="w-full flex items-center gap-3 py-3 text-left group">
                  <PlayerAvatar player={player} size={40} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] text-[#a1a1a6]">{e.title}</span>
                    <span className="block font-semibold truncate group-hover:underline">{player?.name ?? 'Unknown'}</span>
                  </span>
                  <span className="text-right">
                    <span className={`block tabular text-xl font-extrabold ${e.tone}`}>{e.value}</span>
                    <span className="block text-[11px] text-[#a1a1a6]">{e.sub}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
