import React, { useState } from 'react';
import { Sparkles, Trash2, X } from 'lucide-react';
import type { AppTheme, CouponLeg } from '../types.ts';
import { generateCouponAI } from '../utils/clientApi.ts';

interface Props {
  open: boolean;
  legs: CouponLeg[];
  theme: AppTheme;
  onClose: () => void;
  onRemoveLeg: (id: string) => void;
  onClear: () => void;
  onSetLegs: (legs: CouponLeg[]) => void;
}

export const CouponDrawer: React.FC<Props> = ({
  open,
  legs,
  theme,
  onClose,
  onRemoveLeg,
  onClear,
  onSetLegs,
}) => {
  const [stakeFcfa, setStakeFcfa] = useState<number>(2000);
  const [aiCount, setAiCount] = useState<number>(4);
  const [aiTargetOdd, setAiTargetOdd] = useState<number>(25);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  if (!open) return null;

  const isGold = theme === 'gold';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';

  const rawCombinedOdd = legs.reduce((acc, leg) => acc * leg.odd, 1);
  const combinedOdd = legs.length > 0 ? Math.min(1000, rawCombinedOdd) : 0;
  const potentialGain = Math.round(stakeFcfa * combinedOdd);

  const handleGenerate = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiNote(null);
    try {
      const res = await generateCouponAI(aiCount, aiTargetOdd);
      if (res.legs.length > 0) {
        onSetLegs(res.legs);
      }
      setAiNote(res.rationale);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erreur de génération IA.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full max-w-md h-full flex flex-col border-l ${
          isGold
            ? 'bg-[#0C0E13] border-amber-500/20'
            : 'bg-[#081022] border-slate-800'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Coupon Combiné ({legs.length}/50)
            </h2>
            <p className="text-xs text-slate-400">
              1 à 50 matchs · Cote cible jusqu’à 1000
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le coupon"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* AI Target Coupon Builder */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <Sparkles className="w-4 h-4" />
              <span>Générateur de Coupon IA (1–50 matchs)</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs text-slate-300">
                Nombre de matchs (1–50)
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={aiCount}
                  onChange={(e) =>
                    setAiCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-slate-950 border border-slate-700 px-3 font-mono-num text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-300">
                Cote cible (max 1000)
                <input
                  type="number"
                  min={1.2}
                  max={1000}
                  step="0.5"
                  value={aiTargetOdd}
                  onChange={(e) =>
                    setAiTargetOdd(Math.min(1000, Math.max(1.2, Number(e.target.value) || 2)))
                  }
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-slate-950 border border-slate-700 px-3 font-mono-num text-sm text-white"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={aiLoading}
              className={`w-full min-h-[44px] rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                isGold
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              }`}
            >
              {aiLoading ? 'Construction IA en cours...' : 'Générer mon coupon cible IA'}
            </button>
            {aiNote && <p className="text-xs text-slate-300">{aiNote}</p>}
            {aiError && <p className="text-xs text-rose-400">{aiError}</p>}
          </div>

          {/* Legs list */}
          {legs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Touchez n’importe quelle cote (1X2, Total, BTTS, Corner, Carton, FIFA, TVbet) pour construire un coupon de 1 à 50 matchs.
            </div>
          ) : (
            <div className="space-y-2">
              {legs.map((leg) => (
                <div
                  key={leg.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400 truncate">{leg.league}</div>
                    <div className="text-xs font-semibold text-white truncate">{leg.matchLabel}</div>
                    <div className={`text-xs font-medium mt-0.5 ${accentText}`}>
                      {leg.market} · {leg.selection}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num text-sm font-bold text-white">
                      {leg.odd.toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveLeg(leg.id)}
                      aria-label="Retirer"
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary footer */}
        <div className="p-5 border-t border-slate-800 space-y-3 bg-slate-950/60">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Cote totale combinée</span>
            <span className={`font-mono-num text-lg font-extrabold ${accentText}`}>
              {combinedOdd > 0 ? combinedOdd.toFixed(2) : '0.00'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label className="text-xs text-slate-400">Mise (FCFA)</label>
            <input
              type="number"
              min={100}
              step={500}
              value={stakeFcfa}
              onChange={(e) => setStakeFcfa(Math.max(100, Number(e.target.value) || 100))}
              className="w-32 min-h-[40px] rounded-xl bg-slate-900 border border-slate-700 px-3 text-right font-mono-num text-sm text-white"
            />
          </div>
          <div className="flex items-center justify-between text-sm font-bold text-white">
            <span>Gain potentiel estimé</span>
            <span className="font-mono-num text-emerald-400">
              {potentialGain.toLocaleString('fr-FR')} FCFA
            </span>
          </div>
          {legs.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="w-full min-h-[40px] rounded-xl border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Vider le coupon
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
