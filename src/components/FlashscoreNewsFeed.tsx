import React, { useState } from 'react';
import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import type { AppTheme, FlashNewsItem } from '../types.ts';

interface Props {
  items: FlashNewsItem[];
  liveFeed: boolean;
  loading: boolean;
  theme: AppTheme;
  onRefresh: () => void;
}

export const FlashscoreNewsFeed: React.FC<Props> = ({
  items,
  liveFeed,
  loading,
  theme,
  onRefresh,
}) => {
  const [category, setCategory] = useState<string>('Tous');
  const categories = ['Tous', 'Urgent', 'Football', 'Tennis', 'Blessures', 'Mercato'];

  const filtered =
    category === 'Tous' ? items : items.filter((i) => i.category === category);

  const isGold = theme === 'gold';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';
  const cardSurface = isGold
    ? 'bg-[#12141A] border-amber-500/15'
    : 'bg-[#0C1426] border-slate-800/80';

  return (
    <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Newspaper className={`w-5 h-5 shrink-0 ${accentText}`} />
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-semibold text-white truncate">
              Flashscore Actualités en temps réel
            </h2>
            <p className="text-xs text-slate-400">
              {liveFeed ? 'Flux RSS sportif connecté' : 'Dépêches sportives synchronisées'} · Mise à jour continue
            </p>
          </div>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-200 hover:bg-slate-800/70 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-3">
        {categories.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? isGold
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-900/80 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div className="divide-y divide-slate-800/70">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            Aucune actualité disponible dans cette catégorie pour le moment.
          </p>
        ) : (
          filtered.slice(0, 6).map((item) => (
            <article key={item.id} className="py-3 first:pt-1 last:pb-1">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`font-medium ${
                      item.isBreaking ? 'text-rose-400' : accentText
                    }`}
                  >
                    {item.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{item.source}</span>
                </div>
                <span className="font-mono-num shrink-0">{item.publishedAt}</span>
              </div>
              <h3 className="text-sm font-semibold text-slate-100 leading-snug mb-1">
                {item.title}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                {item.summary}
              </p>
              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1 text-xs font-medium mt-1.5 hover:underline ${accentText}`}
                >
                  Lire la dépêche
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
};
