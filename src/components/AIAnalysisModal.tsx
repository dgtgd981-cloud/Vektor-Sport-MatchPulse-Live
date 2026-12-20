import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Crown,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AIAnalysisResult,
  AppTheme,
  LeaMessage,
  MatchItem,
  UserProfile,
  VipTier,
} from '../types.ts';
import { analyzeMatchAI, sendLeaMessage } from '../utils/clientApi.ts';
import { PhoneUnlockFlow } from './PhoneUnlockFlow.tsx';

interface Props {
  match: MatchItem | null;
  initialOpenLea?: boolean;
  theme: AppTheme;
  vipTier: VipTier;
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onTriggerNotification: (title: string, body: string) => void;
  onClose: () => void;
  onGoToVip: () => void;
}

export const AIAnalysisModal: React.FC<Props> = ({
  match,
  initialOpenLea = false,
  theme,
  vipTier,
  user,
  onUserUpdated,
  onTriggerNotification,
  onClose,
  onGoToVip,
}) => {
  const [mode, setMode] = useState<'analyse' | 'lea'>(initialOpenLea ? 'lea' : 'analyse');
  const [analysis, setAnalysis] = useState<AIAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [messages, setMessages] = useState<LeaMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    setMode(initialOpenLea ? 'lea' : 'analyse');
  }, [initialOpenLea, match?.id]);

  const loadAnalysis = () => {
    if (!match || !user.analysisUnlocked) return;
    setAnalysis(null);
    setError(null);
    setLoading(true);
    analyzeMatchAI(match)
      .then((res) => {
        setAnalysis(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Erreur d’analyse IA.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    if (!match) return;
    setMessages([
      {
        id: 'lea-welcome',
        role: 'lea',
        content: `Bonjour, je suis Léa. Je suis prête pour analyser ${match.team1} – ${match.team2} (${match.league}). Demandez-moi un avis sur les statistiques, marchés clés et projections de score.`,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);

    if (!user.analysisUnlocked) {
      setAnalysis(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setAnalysis(null);
    setError(null);
    setLoading(true);

    analyzeMatchAI(match)
      .then((res) => {
        if (!cancelled) setAnalysis(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erreur d’analyse IA.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [match, user.analysisUnlocked]);

  if (!match) return null;

  const parsedMinute = /(\d+)/.exec(match.minute || match.startTime || '');
  const liveMinNum = match.status === 'live' && parsedMinute ? Number(parsedMinute[1]) : 0;
  const vipLabels =
    match.sport === 'basketball'
      ? {
          total: 'Total points',
          btts: 'Handicap / Écart',
          corners: 'Rebonds & Passes',
          cards: 'Tirs à 3 pts & Fautes',
          scores: '2 Projections de score',
          period: liveMinNum >= 20 ? '2e Mi-temps' : '1re Mi-temps',
        }
      : match.sport === 'tennis'
        ? {
            total: 'Total jeux',
            btts: 'Sets & Tie-break',
            corners: 'Breaks',
            cards: 'Aces cumulés',
            scores: 'Scores exacts (sets)',
            period: liveMinNum > 0 ? 'Set en cours' : '1er Set',
          }
        : match.sport === 'hockey'
          ? {
              total: 'Total buts',
              btts: 'Les deux marquent',
              corners: 'Tirs cadrés',
              cards: 'Pénalités',
              scores: '2 Scores exacts',
              period: liveMinNum > 20 ? 'Fin de match' : '1er Tiers-temps',
            }
          : {
              total: 'Total buts',
              btts: 'BTTS',
              corners: 'Corners',
              cards: 'Total Cartons',
              scores: '2 Scores exacts conseillés',
              period: liveMinNum > 45 ? '2e période / Fin' : '1re période',
            };

  const isGold = theme === 'gold';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';
  const progressBar = isGold ? 'bg-amber-400' : 'bg-cyan-400';

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: LeaMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    };

    const updated = [...messages, userMsg];
    setMessages(updated);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await sendLeaMessage(match, updated, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `l-${Date.now()}`,
          role: 'lea',
          content: res.reply,
          timestamp: res.timestamp,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `l-err-${Date.now()}`,
          role: 'lea',
          content:
            err instanceof Error
              ? err.message
              : 'Impossible de joindre Léa pour le moment.',
          timestamp: 'Maintenant',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl border overflow-hidden ${
          isGold
            ? 'bg-[#0C0E13] border-amber-500/25'
            : 'bg-[#081022] border-slate-700/80'
        }`}
      >
        {/* Drag handle on mobile */}
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-700 mx-auto mt-3" />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-800/80 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
              <Brain className="w-3.5 h-3.5" />
              <span>Analyse IA Vektor</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
              {match.team1} – {match.team2}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {match.league} · {match.startTime}
              {match.status === 'live' ? ` (${match.score1} - ${match.score2})` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode switch: Analyse IA vs Discussion avec Léa (only when unlocked) */}
        {user.analysisUnlocked && (
          <div className="px-5 pt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('analyse')}
              className={`flex-1 min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'analyse'
                  ? isGold
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Rapport Vektor IA</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('lea')}
              className={`flex-1 min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'lea'
                  ? isGold
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Discuter avec Léa</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!user.analysisUnlocked ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">
                    5 étapes obligatoires pour débloquer l’analyse
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                    Validez votre numéro et votre code à 6 chiffres envoyé par WhatsApp ou SMS pour accéder au rapport complet et à Léa.
                  </p>
                </div>
              </div>

              <PhoneUnlockFlow
                user={user}
                theme={theme}
                compact
                onUnlocked={(updatedUser) => onUserUpdated(updatedUser)}
                onTriggerNotification={onTriggerNotification}
              />
            </div>
          ) : mode === 'analyse' ? (
            <>
              {loading && (
                <div className="space-y-3 py-4">
                  <div className="h-28 rounded-2xl bg-slate-800/50 animate-pulse" />
                  <div className="h-24 rounded-2xl bg-slate-800/40 animate-pulse" />
                  <div className="h-24 rounded-2xl bg-slate-800/40 animate-pulse" />
                </div>
              )}

              {error && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 flex items-center justify-between gap-3">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={loadAnalysis}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Réessayer
                  </button>
                </div>
              )}

              {analysis && !loading && (
                <>
                  {/* Main recommendation */}
                  <div className="rounded-2xl border border-cyan-500/25 bg-[#0D1A33]/80 p-4">
                    <div className="text-xs text-slate-400 mb-1">Recommandation principale</div>
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <h3 className="font-display text-xl font-bold text-white leading-snug">
                        {analysis.recommendation}
                      </h3>
                      <span className={`font-mono-num text-2xl font-extrabold shrink-0 ${accentText}`}>
                        {analysis.confidence}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden mb-3">
                      <div
                        className={`h-full rounded-full ${progressBar}`}
                        style={{ width: `${analysis.confidence}%` }}
                      />
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {analysis.summary}
                    </p>
                  </div>

                  {/* Estimated probabilities */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="text-xs font-medium text-slate-400 mb-3">
                      Probabilités estimées
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl bg-[#0B1325] border border-slate-800/80 p-3 text-center">
                        <div className="text-[11px] font-semibold text-slate-400 mb-1">
                          {match.team1Short}
                        </div>
                        <div className="font-mono-num text-xl font-bold text-white">
                          {analysis.probHome}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0B1325] border border-slate-800/80 p-3 text-center">
                        <div className="text-[11px] font-semibold text-slate-400 mb-1">Nul</div>
                        <div className="font-mono-num text-xl font-bold text-white">
                          {analysis.probDraw === null ? '—' : `${analysis.probDraw}%`}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0B1325] border border-slate-800/80 p-3 text-center">
                        <div className="text-[11px] font-semibold text-slate-400 mb-1">
                          {match.team2Short}
                        </div>
                        <div className="font-mono-num text-xl font-bold text-white">
                          {analysis.probAway}%
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* H2H & Last 5 Matches Form Box */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Analyse H2H &amp; Forme (5 derniers matchs)</span>
                    </div>
                    <div className="text-xs space-y-1.5 text-slate-300">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400 truncate">{match.team1} (5 dern.) :</span>
                        <span className="font-mono-num font-semibold text-white shrink-0">{match.last5Form1 || 'V G N V V'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400 truncate">{match.team2} (5 dern.) :</span>
                        <span className="font-mono-num font-semibold text-white shrink-0">{match.last5Form2 || 'P V N G V'}</span>
                      </div>
                      <div className="pt-1.5 border-t border-slate-800 text-slate-200 leading-relaxed">
                        <span className="text-slate-400 font-medium">H2H : </span> {match.h2hSummary || 'Confrontations directes équilibrées.'}
                      </div>
                    </div>
                  </div>

                  {/* Key factors */}
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-2.5">
                      <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Facteurs clés</span>
                    </div>
                    <ul className="space-y-2">
                      {analysis.keyFactors.map((factor, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                          <span>{factor}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* VIP Markets */}
                  {analysis.vipMarkets.locked ? (
                    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-amber-500/15 flex items-center justify-center shrink-0 text-amber-400">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-amber-300">Marchés VIP</div>
                          <p className="text-xs text-slate-300">
                            Total, BTTS, corners, cartons et 2 scores exacts conseillés.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onGoToVip();
                        }}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        VIP
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-amber-500/35 bg-amber-500/8 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                        <Crown className="w-4 h-4" />
                        <span>Marchés VIP Débloqués ({vipTier.toUpperCase()})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl bg-slate-950/60 p-2.5">
                          <span className="text-slate-400 block">{vipLabels.total}</span>
                          <span className="font-semibold text-white">{analysis.vipMarkets.total}</span>
                        </div>
                        <div className="rounded-xl bg-slate-950/60 p-2.5">
                          <span className="text-slate-400 block">{vipLabels.btts}</span>
                          <span className="font-semibold text-white">{analysis.vipMarkets.btts}</span>
                        </div>
                        <div className="rounded-xl bg-slate-950/60 p-2.5">
                          <span className="text-slate-400 block">{vipLabels.corners}</span>
                          <span className="font-semibold text-white">{analysis.vipMarkets.corners}</span>
                        </div>
                        <div className="rounded-xl bg-slate-950/60 p-2.5">
                          <span className="text-slate-400 block">{vipLabels.cards}</span>
                          <span className="font-semibold text-white">{analysis.vipMarkets.cards}</span>
                        </div>
                        <div className="rounded-xl bg-slate-950/60 p-2.5 sm:col-span-2 flex items-center justify-between gap-3">
                          <div>
                            <span className="text-slate-400 block">{vipLabels.scores}</span>
                            <span className="font-mono-num font-bold text-amber-300">
                              {analysis.vipMarkets.exactScores.join('  /  ')}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-400 block">{vipLabels.period}</span>
                            <span className="font-mono-num font-bold text-white">
                              {analysis.vipMarkets.firstHalf}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Methodical Structured Analysis */}
                  {analysis.structured && (
                    <div className="space-y-3">
                      {/* Confidence & Estimate */}
                      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-300">Niveau de confiance</span>
                          <span
                            className={`font-bold uppercase tracking-wide ${
                              analysis.structured.confiance.niveau === 'élevé'
                                ? 'text-emerald-400'
                                : analysis.structured.confiance.niveau === 'modéré'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                            }`}
                          >
                            {analysis.structured.confiance.niveau}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {analysis.structured.confiance.justification}
                        </p>
                        {analysis.structured.prevision.score_ou_resultat_estime && (
                          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                            <span className="text-slate-400">Estimation chiffrée :</span>
                            <span className="font-mono-num font-bold text-white">
                              {analysis.structured.prevision.score_ou_resultat_estime}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Detailed Context & Tactique */}
                      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-2.5 text-xs">
                        <div className="font-semibold text-slate-200">Analyse détaillée &amp; contexte</div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Forme &amp; statistiques :</span>
                          <p className="text-slate-200 leading-relaxed">{analysis.structured.analyse.forme_et_statistiques}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Confrontations directes :</span>
                          <p className="text-slate-200 leading-relaxed">{analysis.structured.analyse.confrontations_directes}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Effectif &amp; absences :</span>
                          <p className="text-slate-200 leading-relaxed">{analysis.structured.analyse.effectif_et_absences}</p>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">Tactique &amp; contexte :</span>
                          <p className="text-slate-200 leading-relaxed">{analysis.structured.analyse.tactique_et_contexte}</p>
                        </div>
                      </div>

                      {/* Favorable vs Unfavorable + Alternative */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-1.5">
                          <div className="font-semibold text-emerald-300">Facteurs favorables</div>
                          <ul className="space-y-1 text-slate-200">
                            {analysis.structured.prevision.facteurs_favorables.map((f, i) => (
                              <li key={i} className="leading-relaxed">• {f}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3.5 space-y-1.5">
                          <div className="font-semibold text-rose-300">Facteurs défavorables</div>
                          <ul className="space-y-1 text-slate-200">
                            {analysis.structured.prevision.facteurs_defavorables.map((f, i) => (
                              <li key={i} className="leading-relaxed">• {f}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-3.5 text-xs">
                        <div className="font-semibold text-cyan-300 mb-1">Scénario alternatif plausible</div>
                        <p className="text-slate-200 leading-relaxed">
                          {analysis.structured.prevision.scenario_alternatif}
                        </p>
                      </div>

                      {/* Data Limits */}
                      {analysis.structured.analyse.limites_des_donnees.length > 0 && (
                        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3.5 text-xs space-y-1">
                          <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Limites des données disponibles</span>
                          </div>
                          <ul className="space-y-1 text-slate-300">
                            {analysis.structured.analyse.limites_des_donnees.map((lim, i) => (
                              <li key={i} className="leading-relaxed">• {lim}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {analysis.structured.sources.length > 0 && (
                        <div className="text-[11px] text-slate-400 px-1">
                          Sources utilisées : {analysis.structured.sources.join(' · ')}
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-[11px] text-center text-slate-500">
                    {analysis.structured?.avertissement ||
                      'Cette analyse est une estimation incertaine, pas une garantie de résultat.'}
                  </p>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col h-[52vh]">
              {/* Léa header card */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-900/80 border border-slate-800 mb-3">
                <img
                  src="/src/assets/images/lea_analyst_avatar_1796206980464.jpg"
                  alt="Léa analyste Vektor Sport"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-cyan-400/40 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">Léa · Analyste Vektor</div>
                  <div className="text-xs text-slate-400 truncate">
                    En direct sur {match.team1} vs {match.team2}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                        m.role === 'user'
                          ? isGold
                            ? 'bg-amber-400 text-slate-950 font-medium'
                            : 'bg-cyan-400 text-slate-950 font-medium'
                          : 'bg-slate-900 border border-slate-800 text-slate-100'
                      }`}
                    >
                      <p>{m.content}</p>
                      <span className="block text-[10px] opacity-65 mt-1 text-right font-mono-num">
                        {m.timestamp}
                      </span>
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="text-xs text-slate-400 italic px-2">
                    Léa analyse les cotes en direct...
                  </div>
                )}
              </div>

              <form onSubmit={handleSendChat} className="pt-3 flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Demander à Léa : corners, cartons, score exact..."
                  className="flex-1 min-h-[44px] rounded-xl bg-slate-900 border border-slate-700/80 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={chatLoading || !chatInput.trim()}
                  className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                    isGold
                      ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
