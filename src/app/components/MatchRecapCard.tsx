import { Award, Flame, Sparkles, TrendingUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { MatchRecap } from '../../types';

interface MatchRecapCardProps {
  recap: MatchRecap;
  compact?: boolean;
  title?: string;
  subtitle?: string;
}

function streakColor(label: string) {
  if (/win/i.test(label)) return 'var(--brand)';
  if (/los/i.test(label)) return 'var(--accent-rose)';
  return '#a1a1a6';
}

export function MatchRecapCard({
  recap,
  compact = false,
  title = 'Post-match recap',
  subtitle,
}: MatchRecapCardProps) {
  const visiblePerformers = compact ? recap.topPerformers.slice(0, 2) : recap.topPerformers;
  const visibleAwards = compact ? recap.awardWinners.slice(0, 2) : recap.awardWinners;
  const visibleStreaks = compact ? recap.standoutStreaks.slice(0, 2) : recap.standoutStreaks;

  return (
    <section className="bento !p-5 sm:!p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow !text-[var(--brand)] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          {title}
        </p>
        <span className="tabular text-xs font-semibold text-[#8e8e93] truncate">{recap.scoreline}</span>
      </div>

      <h3 className="text-2xl sm:text-[28px] font-extrabold tracking-[-0.03em] leading-tight mt-3">{recap.headline}</h3>
      <p className="text-[15px] text-[#d1d1d6] mt-2 leading-relaxed">{recap.summary}</p>
      {recap.turningPoint && (
        <p className="mt-4 border-l-2 border-[var(--brand)] pl-3 text-sm text-[#a1a1a6] leading-relaxed">{recap.turningPoint}</p>
      )}
      {subtitle && <p className="text-xs text-[#8e8e93] mt-3">{subtitle}</p>}

      <div className={`mt-6 grid gap-x-6 gap-y-5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'}`}>
        <RecapColumn icon={<TrendingUp className="w-3.5 h-3.5" />} label="Top performers">
          {visiblePerformers.map((performer) => (
            <RecapRow key={`${performer.playerId}-${performer.playerName}`} title={performer.playerName} detail={performer.statLine} />
          ))}
          {visiblePerformers.length === 0 && <EmptyLine>No standout stat line this time.</EmptyLine>}
        </RecapColumn>

        <RecapColumn icon={<Award className="w-3.5 h-3.5" />} label="Award winners">
          {visibleAwards.map((award) => (
            <RecapRow key={award.key} title={award.title} detail={award.winnerName} />
          ))}
          {visibleAwards.length === 0 && <EmptyLine>No awards assigned.</EmptyLine>}
        </RecapColumn>

        <RecapColumn icon={<Flame className="w-3.5 h-3.5" />} label="Streaks">
          {visibleStreaks.map((streak) => (
            <RecapRow
              key={`${streak.playerId}-${streak.label}`}
              title={streak.label}
              detail={streak.text}
              dot={streakColor(streak.label)}
            />
          ))}
          {visibleStreaks.length === 0 && <EmptyLine>No streak changed shape.</EmptyLine>}
        </RecapColumn>
      </div>
    </section>
  );
}

function RecapColumn({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow !text-[11px] flex items-center gap-1.5 pb-2 border-b border-white/[0.06]">
        {icon}
        {label}
      </p>
      <ul>{children}</ul>
    </div>
  );
}

function RecapRow({ title, detail, dot }: { title: string; detail: string; dot?: string }) {
  return (
    <li className="py-2.5 border-b border-white/[0.06] last:border-0">
      <p className="text-sm font-semibold flex items-center gap-2 min-w-0">
        {dot && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dot }} aria-hidden="true" />}
        <span className="truncate">{title}</span>
      </p>
      <p className="text-xs text-[#8e8e93] mt-0.5">{detail}</p>
    </li>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <li className="py-2.5 text-sm text-[#8e8e93]">{children}</li>;
}
