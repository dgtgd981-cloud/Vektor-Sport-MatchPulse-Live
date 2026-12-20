import React, { useEffect, useState } from 'react';
import { Disc, Plus, RefreshCw, Sparkles } from 'lucide-react';
import type { AppTheme, CouponLeg, TvbetRound } from '../types.ts';
import { fetchTvbet, logTvbetRound } from '../utils/clientApi.ts';

interface Props {
  theme: AppTheme;
  onAddLeg: (leg: CouponLeg) => void;
}

export const TvbetSection: React.FC<Props> = ({ theme, onAddLeg }) => {
  const [history, setHistory] = useState<TvbetRound[]>([]);
  const [analysis, setAnalysis] = useState<{
    pokerHotSeat: string;
    wheelHotSector: string;
    totalLogged: number;
  } | null>(null);
  const [activeGame, setActiveGame] = useState<'Poker' | 'Wheel'>('Poker');
  const [loading, setLoading] = useState(false);

  const loadTvbet = async () => {
    setLoading(true);
    try {
      const res = await fetchTvbet();
      setHistory(res.history);
      setAnalysis(res.analysis);
    } catch {
      // Keep prior state on transient network error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTvbet();
  }, []);

  const handleLogSample = async () => {
    setLoading(true);
    try {
      const sampleLabel =
        activeGame === 'Poker'
          ? `Main Joueur ${Math.floor(1 + Math.random() * 6)} · Double Paire`
          : `Secteur ${Math.floor(1 + Math.random() * 18)} · ${Math.random() > 0.5 ? 'Rouge Pair' : 'Noir Impair'}`;
      const sampleOdd = activeGame === 'Poker' ? 3.25 : 2.15;
      const res = await logTvbetRound(activeGame, sampleLabel, sampleOdd);
      setHistory(res.history);
    } catch {
      // Ignore transient network error
    } finally {
      setLoading(false);
    }
  };

  const isGold = theme === 'gold';
  const cardSurface = isGold
    ? 'bg-[#12141A] border-amber-500/15'
    : 'bg-[#0C1426] border-slate-800/80';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';

  const pokerOptions = [
    { label: 'Joueur 4 Gagne', odd: 3.45 },
    { label: 'Joueur 2 Gagne', odd: 4.10 },
    { label: 'Main gagnante : Couleur+', odd: 5.60 },
  ];

  const wheelOptions = [
    { label: 'Secteur Rouge (1-18)', odd: 2.05 },
    { label: 'Secteur Noir (1-18)', odd: 2.05 },
    { label: 'Ligne 1-6 Spécial', odd: 5.80 },
  ];

  const currentOptions = activeGame === 'Poker' ? pokerOptions : wheelOptions;

  return (
    <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <Disc className={`w-5 h-5 ${accentText}`} />
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-white">
              TVbet Poker &amp; Wheel
            </h2>
            <p className="text-xs text-slate-400">
              Historique local synchronisé, analyse des cotes et signatures de tirage
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveGame('Poker')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeGame === 'Poker'
                ? isGold
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-cyan-400 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800'
            }`}
          >
            TVbet Poker
          </button>
          <button
            onClick={() => setActiveGame('Wheel')}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeGame === 'Wheel'
                ? isGold
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-cyan-400 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800'
            }`}
          >
            TVbet Wheel
          </button>
        </div>
      </div>

      {analysis && (
        <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3.5 mb-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Lecture statistique des cotes TVbet</span>
          </div>
          <p className="text-xs text-slate-300">
            {activeGame === 'Poker' ? analysis.pokerHotSeat : analysis.wheelHotSector}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
        {currentOptions.map((opt) => (
          <button
            key={opt.label}
            onClick={() =>
              onAddLeg({
                id: `tvbet-${activeGame}-${opt.label}`,
                matchId: `tvbet-${activeGame.toLowerCase()}`,
                matchLabel: `TVbet ${activeGame} · Prochain tirage`,
                league: `TVbet ${activeGame}`,
                market: activeGame,
                selection: opt.label,
                odd: opt.odd,
              })
            }
            className="min-h-[52px] px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 transition-colors flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-200 truncate">{opt.label}</div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                <Plus className="w-3 h-3" /> Ajouter au coupon
              </div>
            </div>
            <span className={`font-mono-num text-sm font-bold shrink-0 ${accentText}`}>
              {opt.odd.toFixed(2)}
            </span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-300">
          Historique des tirages &amp; codes réels
        </span>
        <button
          onClick={handleLogSample}
          disabled={loading}
          className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Enregistrer tirage
        </button>
      </div>

      <div className="divide-y divide-slate-800/70">
        {history.slice(0, 6).map((row) => (
          <div
            key={row.id}
            className="py-2.5 flex items-center justify-between gap-3 text-xs"
          >
            <div className="min-w-0">
              <div className="text-slate-100 font-medium truncate">
                {row.game} {row.roundNumber} · {row.resultLabel}
              </div>
              <div className="text-slate-400 font-mono-num mt-0.5">
                Code : {row.codeSignature} · {row.timestamp}
              </div>
            </div>
            <span className="font-mono-num font-semibold text-emerald-400 shrink-0">
              @{row.winningOdd.toFixed(2)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
};
