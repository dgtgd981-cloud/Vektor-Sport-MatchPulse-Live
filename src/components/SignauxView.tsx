import React, { useEffect, useState } from 'react';
import { Bell, Clock, Crown, Lock, Plus, RefreshCw, Zap } from 'lucide-react';
import type { AppTheme, CouponLeg, SignalItem, VipTier } from '../types.ts';

interface Props {
  signals: SignalItem[];
  vipTier: VipTier;
  theme: AppTheme;
  loading: boolean;
  onRefresh: () => void;
  onAddLeg: (leg: CouponLeg) => void;
  onGoToVip: () => void;
  onTriggerNotification: (title: string, body: string) => void;
}

export const SignauxView: React.FC<Props> = ({
  signals,
  vipTier,
  theme,
  loading,
  onRefresh,
  onAddLeg,
  onGoToVip,
  onTriggerNotification,
}) => {
  const [filter, setFilter] = useState<string>('tous');
  const [countdown20, setCountdown20] = useState(0);
  const [countdown30, setCountdown30] = useState(0);

  useEffect(() => {
    const updateTimers = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      setCountdown20(1200 - (nowSec % 1200));
      setCountdown30(1800 - (nowSec % 1800));
    };
    updateTimers();
    const id = setInterval(updateTimers, 1000);
    return () => clearInterval(id);
  }, []);

  const fmtTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isGold = theme === 'gold';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';
  const cardSurface = isGold
    ? 'bg-[#12141A] border-amber-500/15'
    : 'bg-[#0C1426] border-slate-800/80';

  const filters = [
    { id: 'tous', label: 'Tous' },
    { id: 'gratuit', label: 'Gratuit (20 min)' },
    { id: 'vip', label: 'VIP (30 min)' },
    { id: 'pro', label: 'Pro · 3 Scores Exacts' },
    { id: 'deux_fois_non', label: 'Deux fois non' },
  ];

  const visibleSignals = signals.filter((sig) => {
    if (filter === 'tous') return true;
    if (filter === 'gratuit') return sig.tier === 'gratuit';
    if (filter === 'vip') return sig.tier === 'vip';
    if (filter === 'pro') return sig.tier === 'pro';
    if (filter === 'deux_fois_non') return sig.marketType === 'Deux fois non';
    return true;
  });

  const handleNotifyTest = () => {
    const top = signals.find((s) => !s.isLocked) ?? signals[0];
    if (top) {
      onTriggerNotification(
        `Signal Vektor · ${top.team1} vs ${top.team2}`,
        `${top.recommendation} @ ${top.odd.toFixed(2)} (${top.confidence}%)`
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Cadence Timers */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              Signaux &amp; Déséquilibres Live
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Détection automatique 1X2, Total, BTTS, Corners, Cartons, Deux fois non &amp; Scores exacts
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleNotifyTest}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerte écran</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                isGold
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Scanner</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Cycle Gratuit</div>
              <div className="text-xs font-semibold text-white">Toutes les 20 min</div>
            </div>
            <div className="flex items-center gap-1.5 font-mono-num text-sm font-bold text-emerald-400">
              <Clock className="w-4 h-4" />
              <span>{fmtTimer(countdown20)}</span>
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Cycle VIP Premium</div>
              <div className="text-xs font-semibold text-white">Toutes les 30 min</div>
            </div>
            <div className={`flex items-center gap-1.5 font-mono-num text-sm font-bold ${accentText}`}>
              <Zap className="w-4 h-4" />
              <span>{fmtTimer(countdown30)}</span>
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Analyse Quotidienne Pro</div>
              <div className="text-xs font-semibold text-white">3 Scores exacts / jour (99%)</div>
            </div>
            <span className="font-mono-num text-xs font-bold text-amber-400">
              {vipTier === 'free' ? 'Verrouillé' : 'Actif'}
            </span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? isGold
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-900/90 text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Signals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {visibleSignals.map((sig) => (
          <article key={sig.id} className={`rounded-2xl border p-4 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2 text-xs mb-2">
              <div className="flex items-center gap-1.5 text-slate-400 min-w-0">
                <span className={`font-semibold ${sig.tier === 'gratuit' ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {sig.tier === 'pro' ? 'PRO' : sig.tier.toUpperCase()}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{sig.league}</span>
              </div>
              <span className="font-mono-num text-slate-300 shrink-0">{sig.minuteOrTime}</span>
            </div>

            <h3 className="font-display text-base font-bold text-white mb-1">
              {sig.team1} – {sig.team2}
            </h3>

            <div className="flex items-center justify-between gap-3 my-2.5">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-400">
                  Marché : {sig.marketType} · {sig.cadenceLabel}
                </div>
                <div className={`text-sm font-semibold mt-0.5 ${sig.isLocked ? 'text-amber-300' : accentText}`}>
                  {sig.recommendation}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-num text-lg font-extrabold text-white">
                  {sig.isLocked ? '?.??' : sig.odd.toFixed(2)}
                </div>
                <div className="font-mono-num text-xs text-emerald-400 font-semibold">
                  {sig.confidence}% conf.
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed mb-3.5">{sig.rationale}</p>

            {sig.isLocked ? (
              <button
                type="button"
                onClick={onGoToVip}
                className="w-full min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Débloquer avec VIP / Pro</span>
                <Crown className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onAddLeg({
                    id: `sig-leg-${sig.id}`,
                    matchId: sig.matchId,
                    matchLabel: `${sig.team1} vs ${sig.team2}`,
                    league: sig.league,
                    market: sig.marketType,
                    selection: sig.recommendation,
                    odd: sig.odd,
                  })
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-700 hover:border-cyan-400/50 bg-slate-900/80 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter ce signal au coupon (@{sig.odd.toFixed(2)})</span>
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
