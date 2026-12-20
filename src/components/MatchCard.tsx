import React, { useState } from 'react';
import { Brain, ChevronDown, ChevronUp, Lock, ShieldCheck } from 'lucide-react';
import type { AppTheme, CouponLeg, MatchItem, VipTier } from '../types.ts';

interface Props {
  match: MatchItem;
  theme: AppTheme;
  vipTier: VipTier;
  selectedLegIds: Set<string>;
  onToggleLeg: (leg: CouponLeg) => void;
  onOpenAnalysis: (match: MatchItem, openLea?: boolean) => void;
}

function teamAvatarColor(short: string): string {
  const palette = [
    'bg-sky-500/20 text-sky-300 border-sky-400/30',
    'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    'bg-amber-500/20 text-amber-300 border-amber-400/30',
    'bg-rose-500/20 text-rose-300 border-rose-400/30',
    'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
  ];
  let sum = 0;
  for (let i = 0; i < short.length; i++) sum += short.charCodeAt(i);
  return palette[sum % palette.length];
}

export const MatchCard: React.FC<Props> = ({
  match,
  theme,
  vipTier,
  selectedLegIds,
  onToggleLeg,
  onOpenAnalysis,
}) => {
  const [expanded, setExpanded] = useState(false);
  const isVip = vipTier !== 'free';
  const isGold = theme === 'gold';

  const cardBg = isGold
    ? 'bg-[#12141A] border-amber-500/15 hover:border-amber-500/35'
    : 'bg-[#0C1426] border-slate-800/80 hover:border-cyan-500/30';

  const oddBtnBase = isGold
    ? 'bg-[#191C24] border-slate-800 hover:border-amber-400/50 text-slate-100'
    : 'bg-[#111B33] border-slate-800/90 hover:border-cyan-400/50 text-slate-100';

  const oddBtnActive = isGold
    ? 'bg-amber-400/20 border-amber-400 text-amber-200'
    : 'bg-cyan-400/20 border-cyan-400 text-cyan-200';

  const renderOddButton = (
    label: string,
    odd: number | null,
    market: string,
    selection: string
  ) => {
    const legId = `${match.id}-${market}-${selection}`;
    const isSelected = selectedLegIds.has(legId);
    if (odd === null) {
      return (
        <div className="min-h-[48px] rounded-xl bg-slate-900/40 border border-slate-800/50 flex flex-col items-center justify-center px-2 py-1.5 opacity-55">
          <span className="text-[11px] text-slate-500">{label}</span>
          <span className="font-mono-num text-sm font-semibold text-slate-500">—</span>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() =>
          onToggleLeg({
            id: legId,
            matchId: match.id,
            matchLabel: `${match.team1} vs ${match.team2}`,
            league: match.league,
            market,
            selection,
            odd,
          })
        }
        className={`min-h-[48px] rounded-xl border px-2 py-1.5 flex flex-col items-center justify-center transition-colors cursor-pointer ${
          isSelected ? oddBtnActive : oddBtnBase
        }`}
      >
        <span className="text-[11px] text-slate-400 leading-none mb-1">{label}</span>
        <span className="font-mono-num text-sm font-bold leading-none">
          {odd.toFixed(2).replace('.', ',')}
        </span>
      </button>
    );
  };

  return (
    <article className={`rounded-2xl border p-4 transition-colors ${cardBg}`}>
      {/* League & status line (zero-pill unboxed metadata) */}
      <div className="flex items-center justify-between gap-2 text-xs mb-3">
        <span
          className={`font-medium truncate ${
            match.sport === 'fifa_virtuel'
              ? isGold
                ? 'text-amber-400'
                : 'text-cyan-400'
              : 'text-slate-400'
          }`}
        >
          {match.league}
        </span>
        <span
          className={`font-mono-num shrink-0 font-medium ${
            match.status === 'live' ? 'text-rose-400' : 'text-slate-400'
          }`}
        >
          {match.startTime}
        </span>
      </div>

      {/* Teams & Score row */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-full border text-[10px] font-bold flex items-center justify-center shrink-0 ${teamAvatarColor(
                  match.team1Short
                )}`}
              >
                {match.team1Short}
              </span>
              <span className="text-sm font-semibold text-white truncate">{match.team1}</span>
            </div>
            {match.status === 'live' && (
              <span className="font-mono-num text-base font-bold text-white shrink-0">
                {match.score1}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-full border text-[10px] font-bold flex items-center justify-center shrink-0 ${teamAvatarColor(
                  match.team2Short
                )}`}
              >
                {match.team2Short}
              </span>
              <span className="text-sm font-semibold text-white truncate">{match.team2}</span>
            </div>
            {match.status === 'live' && (
              <span className="font-mono-num text-base font-bold text-white shrink-0">
                {match.score2}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 1 X 2 + Analyse IA row */}
      <div className="grid grid-cols-4 gap-2">
        {renderOddButton('1', match.odds.home, '1X2', `1 (${match.team1Short})`)}
        {renderOddButton('X', match.odds.draw, '1X2', 'X (Nul)')}
        {renderOddButton('2', match.odds.away, '1X2', `2 (${match.team2Short})`)}
        <button
          type="button"
          onClick={() => onOpenAnalysis(match, false)}
          className="min-h-[48px] rounded-xl border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 px-2 py-1.5 flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <Brain className="w-4 h-4 mb-0.5" />
          <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
            Analyse IA
          </span>
        </button>
      </div>

      {/* Pronostic Vektor line (matching FIFA virtuel screenshot) */}
      {match.pronosticVektor && (
        <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-400">Pronostic Vektor</span>
          <span className="font-semibold text-slate-100 text-right">
            {match.pronosticVektor}
          </span>
        </div>
      )}

      {/* Expandable 1X2 / Total / BTTS / Corner / Total carton / Exact Score markets */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="min-h-[36px] text-xs font-medium text-slate-400 hover:text-slate-200 flex items-center gap-1 cursor-pointer"
        >
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>Marchés Total, BTTS, Corners, Cartons &amp; Scores</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenAnalysis(match, true)}
          className={`min-h-[36px] text-xs font-medium hover:underline cursor-pointer ${
            isGold ? 'text-amber-400' : 'text-cyan-400'
          }`}
        >
          Parler à Léa
        </button>
      </div>

      {expanded && (
        <div className="mt-2.5 pt-3 border-t border-slate-800/70 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {match.extraMarkets.total && (
            <>
              {renderOddButton(
                `+ ${match.extraMarkets.total.label}`,
                match.extraMarkets.total.over,
                'Total',
                `Plus de ${match.extraMarkets.total.label}`
              )}
              {renderOddButton(
                `- ${match.extraMarkets.total.label}`,
                match.extraMarkets.total.under,
                'Total',
                `Moins de ${match.extraMarkets.total.label}`
              )}
            </>
          )}
          {match.extraMarkets.btts &&
            renderOddButton(
              'BTTS Oui',
              match.extraMarkets.btts.yes,
              'BTTS',
              'Les deux marquent : Oui'
            )}
          {match.extraMarkets.corners &&
            renderOddButton(
              `+${match.extraMarkets.corners.label}`,
              match.extraMarkets.corners.over,
              'Corner',
              `Plus de ${match.extraMarkets.corners.label}`
            )}
          {match.extraMarkets.cards &&
            renderOddButton(
              `+${match.extraMarkets.cards.label}`,
              match.extraMarkets.cards.over,
              'Carton',
              `Plus de ${match.extraMarkets.cards.label}`
            )}
          {match.extraMarkets.deuxFoisNon &&
            renderOddButton(
              'Deux fois non',
              match.extraMarkets.deuxFoisNon.odd,
              'Deux fois non',
              match.extraMarkets.deuxFoisNon.selection
            )}
          {match.extraMarkets.firstHalfScore &&
            renderOddButton(
              `1re MT ${match.extraMarkets.firstHalfScore.score}`,
              match.extraMarkets.firstHalfScore.odd,
              '1re période',
              `Score 1re MT : ${match.extraMarkets.firstHalfScore.score}`
            )}
          {match.extraMarkets.exactScores?.map((sc) =>
            isVip ? (
              <React.Fragment key={sc.score}>
                {renderOddButton(
                  `Score ${sc.score}`,
                  sc.odd,
                  'Score exact',
                  `Score exact ${sc.score}`
                )}
              </React.Fragment>
            ) : (
              <div
                key={sc.score}
                className="min-h-[48px] rounded-xl border border-amber-500/25 bg-amber-500/5 px-2 py-1.5 flex items-center justify-center gap-1.5 text-amber-300/90"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-medium">Score exact VIP</span>
              </div>
            )
          )}
          {isVip && (
            <div className="col-span-full flex items-center gap-1.5 text-[11px] text-emerald-400 pt-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Marchés VIP Corners, Cartons &amp; Scores Exacts débloqués</span>
            </div>
          )}
        </div>
      )}
    </article>
  );
};
