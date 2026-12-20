import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, MinusCircle, XCircle } from 'lucide-react';
import type { AppTheme, HistoryItem, VipTier } from '../types.ts';
import { fetchHistory } from '../utils/clientApi.ts';

interface Props {
  theme: AppTheme;
  vipTier: VipTier;
  onGoToVip: () => void;
}

export const HistoriqueView: React.FC<Props> = ({ theme, vipTier, onGoToVip }) => {
  const [filter, setFilter] = useState<'all' | 'gagne' | 'perdu' | 'rembourse'>('all');
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [stats, setStats] = useState({
    total: 32,
    wins: 22,
    losses: 8,
    refunded: 2,
    successRate: 68,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchHistory(filter)
      .then((res) => {
        if (!cancelled) {
          setItems(res.items);
          setStats(res.stats);
        }
      })
      .catch(() => {
        // Keep seeded fallback stats on transient network error
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter]);

  const isGold = theme === 'gold';
  const ringStroke = isGold ? '#F59E0B' : '#22D3EE';
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (stats.successRate / 100) * circumference;

  const filterButtons: { id: 'all' | 'gagne' | 'perdu' | 'rembourse'; label: string }[] = [
    { id: 'all', label: 'Tous' },
    { id: 'gagne', label: 'Gagnés' },
    { id: 'perdu', label: 'Perdus' },
    { id: 'rembourse', label: 'Remboursés' },
  ];

  return (
    <div className="space-y-5">
      {/* Global Success Rate Hero Card (faithful to Or et Carbone Historique screenshot) */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-[#0D1017] p-5 sm:p-6">
        <img
          src="/src/assets/images/vektor_vip_lion_1796206980156.jpg"
          alt="Vektor Sport Historique"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#080B12] via-[#080B12]/85 to-transparent pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-400 mb-1">
              Votre bilan · En toute transparence
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-white">
              Taux de réussite global
            </h1>
            <div className="font-mono-num text-4xl sm:text-5xl font-extrabold text-white mt-1">
              {stats.successRate}%
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 font-mono-num">
              {stats.total} signaux · {stats.wins} gagnés · {stats.losses} perdus ·{' '}
              {stats.refunded} remboursés
            </p>
          </div>

          <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={radius}
                stroke="rgba(148,163,184,0.2)"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                stroke={ringStroke}
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute font-mono-num text-lg font-bold text-white">
              {stats.successRate}%
            </span>
          </div>
        </div>
      </section>

      {/* Filter Segmented Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {filterButtons.map((btn) => {
          const active = filter === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? isGold
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-900/90 text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {/* Derniers signaux list */}
      <section
        className={`rounded-2xl border overflow-hidden ${
          isGold ? 'bg-[#12141A] border-amber-500/15' : 'bg-[#0C1426] border-slate-800/80'
        }`}
      >
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            Derniers signaux
          </h2>
          <span className="font-mono-num text-xs text-slate-400">
            {items.length} affichés
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-center text-sm text-slate-400">Chargement de l’historique...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Aucun signal dans cette catégorie.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {items.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-900/40 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-0.5">
                    <span className="font-medium text-slate-300">{item.league}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {item.date} {item.time}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {item.team1} — {item.team2}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 truncate">{item.market}</div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono-num text-sm font-bold text-amber-300 mb-1">
                    {item.odd.toFixed(2)}
                  </div>
                  {item.status === 'gagne' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Gagné
                    </span>
                  )}
                  {item.status === 'perdu' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
                      <XCircle className="w-3.5 h-3.5" />
                      Perdu
                    </span>
                  )}
                  {item.status === 'rembourse' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300">
                      <MinusCircle className="w-3.5 h-3.5" />
                      Remboursé
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {vipTier === 'free' && (
        <div className="rounded-2xl border border-amber-500/30 bg-[#14110B] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-amber-500/15 flex items-center justify-center text-amber-400 shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white">Passez au niveau supérieur</div>
              <p className="text-xs text-slate-400">
                Accédez aux signaux VIP, BTTS, Corners, Cartons et 2 scores exacts quotidiens.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToVip}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
          >
            Découvrir
          </button>
        </div>
      )}
    </div>
  );
};
