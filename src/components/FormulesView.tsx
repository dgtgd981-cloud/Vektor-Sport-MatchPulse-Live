import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  KeyRound,
  MessageCircle,
  MessageSquare,
  Phone,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { AppTheme, PaymentSubmission, UserProfile } from '../types.ts';
import { activateVipCode, verifyWaveMoovPayment } from '../utils/clientApi.ts';

interface Props {
  user: UserProfile;
  payments: PaymentSubmission[];
  theme: AppTheme;
  onUserUpdated: (user: UserProfile) => void;
  onPaymentSubmitted: (sub: PaymentSubmission) => void;
}

interface PlanOption {
  id: 'vip_14' | 'vip_30' | 'pro' | 'elite';
  name: string;
  duration: string;
  priceFcfa: number;
  summary: string;
}

const PLANS: PlanOption[] = [
  {
    id: 'vip_14',
    name: 'VIP Premium · 14 jours',
    duration: '14 jours',
    priceFcfa: 5000,
    summary: 'Signaux toutes les 30 min · 1X2, Total, BTTS, Corners & Cartons',
  },
  {
    id: 'vip_30',
    name: 'VIP Premium · 30 jours',
    duration: '30 jours',
    priceFcfa: 10000,
    summary: 'Accès VIP complet + 2 Scores exacts quotidiens + FIFA Virtuel',
  },
  {
    id: 'pro',
    name: 'Formule Pro',
    duration: '30 jours',
    priceFcfa: 15000,
    summary: 'Coupons 1–50 matchs jusqu’à cote 1000 + Analyse Pro 2 scores exacts',
  },
  {
    id: 'elite',
    name: 'Formule Élite',
    duration: '30 jours',
    priceFcfa: 25000,
    summary: 'Accès intégral + Discussion illimitée avec Léa + TVbet & FIFA complet',
  },
];

export const FormulesView: React.FC<Props> = ({
  user,
  payments,
  theme,
  onUserUpdated,
  onPaymentSubmitted,
}) => {
  const [code, setCode] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<PlanOption>(PLANS[0]);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeFeedback, setCodeFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [operator, setOperator] = useState<'wave' | 'moov'>('wave');
  const [reference, setReference] = useState('');
  const [screenshotBase64, setScreenshotBase64] = useState<string>('');
  const [screenshotMime, setScreenshotMime] = useState<string>('image/jpeg');
  const [screenshotName, setScreenshotName] = useState<string>('');
  const [payLoading, setPayLoading] = useState(false);
  const [payFeedback, setPayFeedback] = useState<{ status: string; msg: string } | null>(null);
  const [copiedNum, setCopiedNum] = useState(false);

  const isGold = theme === 'gold';
  const cardSurface = isGold
    ? 'bg-[#12141A] border-amber-500/15'
    : 'bg-[#0C1426] border-slate-800/80';

  const handleActivateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || codeLoading) return;
    setCodeLoading(true);
    setCodeFeedback(null);
    try {
      const res = await activateVipCode(code.trim(), selectedPlan.id);
      onUserUpdated(res.user);
      setCode('');
      setCodeFeedback({ ok: true, msg: res.message });
    } catch (err) {
      setCodeFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Code invalide.',
      });
    } finally {
      setCodeLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScreenshotName(file.name);
    setScreenshotMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reference.trim() || payLoading) return;
    setPayLoading(true);
    setPayFeedback(null);
    try {
      const res = await verifyWaveMoovPayment({
        operator,
        planId: selectedPlan.id,
        reference: reference.trim(),
        amountFcfa: selectedPlan.priceFcfa,
        screenshotBase64: screenshotBase64 || undefined,
        screenshotMimeType: screenshotMime,
      });
      onUserUpdated(res.user);
      onPaymentSubmitted(res.submission);
      setReference('');
      setScreenshotBase64('');
      setScreenshotName('');
      setPayFeedback({
        status: res.submission.status,
        msg: res.submission.aiNotes,
      });
    } catch (err) {
      setPayFeedback({
        status: 'error',
        msg: err instanceof Error ? err.message : 'Échec de vérification du paiement.',
      });
    } finally {
      setPayLoading(false);
    }
  };

  const copyPhone = () => {
    navigator.clipboard?.writeText('22396158059');
    setCopiedNum(true);
    setTimeout(() => setCopiedNum(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* VIP Premium Lion Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-[#0D1017] p-5 sm:p-6">
        <img
          src="/src/assets/images/vektor_vip_lion_1796206980156.jpg"
          alt="Vektor VIP Premium"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07090E] via-[#07090E]/85 to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-lg">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
              <Crown className="w-4 h-4" />
              <span>
                {user.vipTier === 'free'
                  ? 'VIP Premium · Pro · Élite'
                  : `Statut actif : ${user.vipTier.toUpperCase()}`}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
              Passez au niveau supérieur
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
              Signaux exclusifs 1X2, Total, BTTS, Corners, Total cartons, 2 scores exacts quotidiens et coupons jusqu’à cote 1000.
            </p>
          </div>
          <div className="rounded-2xl bg-black/55 border border-amber-500/30 px-4 py-3 shrink-0 text-left sm:text-right">
            <div className="font-mono-num text-2xl font-extrabold text-amber-400">+73%</div>
            <div className="text-[11px] text-slate-300">
              Taux de réussite moyen des membres VIP
            </div>
          </div>
        </div>
      </section>

      {/* Activation by server-validated code */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex items-center gap-2.5 mb-2">
          <KeyRound className="w-5 h-5 text-amber-400" />
          <div>
            <h2 className="font-display text-base font-bold text-white">Activer par code</h2>
            <p className="text-xs text-slate-400">
              Vérification sécurisée côté serveur (aucun code n’est stocké dans l’application)
            </p>
          </div>
        </div>

        {/* Linked Phone Account Indicator */}
        <div className="mt-3 rounded-xl bg-slate-950/70 border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Phone className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>
              {user.connectedWithPhone && user.phone
                ? `Numéro connecté : ${user.phone} · Formules payées synchronisées`
                : 'Mode Numéro : connectez votre numéro dans Paramètres pour lier vos paiements'}
            </span>
          </div>
          {user.vipTier !== 'free' && (
            <span className="font-bold text-emerald-400">Tous Payé · {user.vipTier.toUpperCase()}</span>
          )}
        </div>

        <form onSubmit={handleActivateCode} className="mt-3 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Entrez votre code d’accès VIP"
            className="flex-1 min-h-[44px] rounded-xl bg-slate-950 border border-slate-700/80 px-3.5 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={codeLoading || !code.trim()}
            className="min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            {codeLoading ? 'Validation...' : 'Activer'}
          </button>
        </form>

        {/* 2 Choices: Request Access Code via WhatsApp or SMS */}
        <div className="mt-3 pt-3 border-t border-slate-800/80">
          <div className="text-[11px] text-slate-400 mb-2">
            Recevoir votre code d’accès ou envoyer votre preuve vers le{' '}
            <strong className="text-white font-mono-num">223 96158059</strong> (2 choix) :
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={`https://wa.me/22396158059?text=${encodeURIComponent(
                `Bonjour Vektor Sport, je souhaite activer ma formule ${selectedPlan.name} (${selectedPlan.priceFcfa} FCFA) pour mon numéro ${user.phone || 'non connecté'}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] rounded-xl border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Message WhatsApp</span>
            </a>
            <a
              href={`sms:+22396158059?body=${encodeURIComponent(
                `Vektor Sport: Activation ${selectedPlan.name} (${selectedPlan.priceFcfa} FCFA) - Numéro: ${user.phone || 'non connecté'}`
              )}`}
              className="min-h-[40px] rounded-xl border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Message SMS</span>
            </a>
          </div>
        </div>

        {codeFeedback && (
          <p
            className={`mt-2.5 text-xs font-medium ${
              codeFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {codeFeedback.msg}
          </p>
        )}
      </section>

      {/* Plans selection */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <h2 className="font-display text-base font-bold text-white mb-3">
          Nos formules VIP
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PLANS.map((plan) => {
            const active = selectedPlan.id === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlan(plan)}
                className={`text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-bold text-white">{plan.name}</span>
                  <span className="font-mono-num text-sm font-extrabold text-amber-400 shrink-0">
                    {plan.priceFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{plan.summary}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Wave / Moov Money Payment + AI Screenshot Scan */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Paiement Wave / Moov Money
            </h2>
            <p className="text-xs text-slate-400">
              Envoyez {selectedPlan.priceFcfa.toLocaleString('fr-FR')} FCFA vers le{' '}
              <strong className="text-white font-mono-num">223 96158059</strong> puis validez votre référence unique.
            </p>
          </div>
          <button
            type="button"
            onClick={copyPhone}
            className="min-h-[38px] px-3 rounded-lg border border-slate-700 text-xs font-mono-num text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedNum ? 'Copié !' : '223 96158059'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <button
            type="button"
            onClick={() => setOperator('wave')}
            className={`min-h-[48px] rounded-xl border px-3 text-left transition-colors cursor-pointer ${
              operator === 'wave'
                ? 'border-sky-400 bg-sky-500/15 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-300'
            }`}
          >
            <div className="text-xs font-bold">Wave</div>
            <div className="text-[11px] text-slate-400">Paiement mobile instantané</div>
          </button>
          <button
            type="button"
            onClick={() => setOperator('moov')}
            className={`min-h-[48px] rounded-xl border px-3 text-left transition-colors cursor-pointer ${
              operator === 'moov'
                ? 'border-orange-400 bg-orange-500/15 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-300'
            }`}
          >
            <div className="text-xs font-bold">Moov Money</div>
            <div className="text-[11px] text-slate-400">Transfert vers 223 96158059</div>
          </button>
        </div>

        <form onSubmit={handleSubmitPayment} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Référence unique de transaction ({operator === 'wave' ? 'ID Wave' : 'Réf Moov'})
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ex : WV-84920194 ou MP261202..."
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700/80 px-3.5 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Capture d’écran du reçu (vérification automatique par IA)
            </label>
            <label className="min-h-[48px] rounded-xl border border-dashed border-slate-700 hover:border-amber-400/60 bg-slate-950/60 px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2 text-xs text-slate-300 truncate">
                <Upload className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  {screenshotName || 'Joindre une capture Wave / Moov (optionnel)'}
                </span>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={payLoading || !reference.trim()}
            className={`w-full min-h-[46px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
              isGold
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {payLoading
                ? 'Analyse IA de la capture en cours...'
                : `Soumettre le paiement (${selectedPlan.priceFcfa.toLocaleString('fr-FR')} FCFA)`}
            </span>
          </button>
        </form>

        {payFeedback && (
          <div
            className={`mt-3 rounded-xl border p-3 text-xs ${
              payFeedback.status === 'valide'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : payFeedback.status === 'en_attente'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
            }`}
          >
            <div className="font-bold mb-0.5">
              {payFeedback.status === 'valide'
                ? 'Paiement validé automatiquement'
                : payFeedback.status === 'en_attente'
                  ? 'Statut : En attente de vérification'
                  : 'Erreur'}
            </div>
            <p>{payFeedback.msg}</p>
          </div>
        )}

        {payments.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              Dernières vérifications enregistrées
            </div>
            {payments.slice(0, 3).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 text-xs py-1.5"
              >
                <div className="min-w-0">
                  <span className="font-mono-num text-white font-semibold">{p.reference}</span>
                  <span className="text-slate-400 ml-2">
                    {p.operator.toUpperCase()} · {p.amountFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                    p.status === 'valide' ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {p.status === 'valide' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  {p.status === 'valide' ? 'Validé' : 'En attente'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
