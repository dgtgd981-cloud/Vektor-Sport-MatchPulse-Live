import React, { useState } from 'react';
import {
  Bell,
  Check,
  Crown,
  Download,
  ExternalLink,
  LogOut,
  MessageCircle,
  MessageSquare,
  Palette,
  Phone,
  Send,
  Smartphone,
} from 'lucide-react';
import type { AppTheme, UserPreferences, UserProfile } from '../types.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { logoutPhone } from '../utils/clientApi.ts';
import { PhoneUnlockFlow } from './PhoneUnlockFlow.tsx';

interface Props {
  user: UserProfile;
  theme: AppTheme;
  onUpdateProfile: (payload: {
    phone?: string | null;
    countryCode?: string;
    authChannel?: 'whatsapp' | 'sms';
    connectedWithPhone?: boolean;
    name?: string;
    preferences?: Partial<UserPreferences>;
  }) => Promise<void>;
  onUserUpdated: (user: UserProfile) => void;
  onTriggerNotification: (title: string, body: string) => void;
}

export const ParametresView: React.FC<Props> = ({
  user,
  theme,
  onUpdateProfile,
  onUserUpdated,
  onTriggerNotification,
}) => {
  const [saving, setSaving] = useState<boolean>(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const isGold = theme === 'gold';
  const cardSurface = isGold
    ? 'bg-[#12141A] border-amber-500/15'
    : 'bg-[#0C1426] border-slate-800/80';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';

  const handleDisconnect = async () => {
    setSaving(true);
    try {
      const res = await logoutPhone();
      onUserUpdated(res.user);
    } finally {
      setSaving(false);
    }
  };

  const buildCodeMessageUrl = (targetChannel: 'whatsapp' | 'sms') => {
    const fullNumber = user.phone || 'non précisé';
    const body = `Bonjour Vektor Sport, je souhaite recevoir ou confirmer mon code d'accès pour le numéro ${fullNumber}.`;
    if (targetChannel === 'whatsapp') {
      return `https://wa.me/22396158059?text=${encodeURIComponent(body)}`;
    }
    return `sms:+22396158059?body=${encodeURIComponent(body)}`;
  };

  const togglePref = (
    key: keyof Pick<UserPreferences, 'notifyLive' | 'notifyAi' | 'notifyNews' | 'notifyOffers'>
  ) => {
    onUpdateProfile({
      preferences: {
        ...user.preferences,
        [key]: !user.preferences[key],
      },
    });
  };

  const requestSystemNotifications = async () => {
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      await Notification.requestPermission();
    }
    onTriggerNotification(
      'Notifications Vektor Sport activées',
      'Vous recevrez les signaux 1xBet et actualités Flashscore sur l’écran.'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            Paramètres &amp; Compte
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Compte numéro de téléphone, code d’accès WhatsApp / SMS et préférences
          </p>
        </div>
      </div>

      {/* Phone Number Account Card (Replaces Google Account) */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Phone className={`w-3.5 h-3.5 ${accentText}`} />
            <span>Compte Numéro de Téléphone</span>
          </div>
          {user.vipTier !== 'free' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400">
              <Crown className="w-3.5 h-3.5" />
              {user.vipTier.toUpperCase()} · Tous Payé
            </span>
          )}
        </div>

        {user.connectedWithPhone && user.phone && user.analysisUnlocked ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-full font-bold text-base flex items-center justify-center shrink-0 ${
                    isGold
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-cyan-400 text-slate-950'
                  }`}
                >
                  <Phone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-mono-num text-base font-bold text-white truncate">
                    {user.phone}
                  </div>
                  <div className="text-xs text-emerald-400 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      5/5 étapes validées ({user.authChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'}) · Analyse débloquée
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={saving}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnecter</span>
              </button>
            </div>

            {/* 2 Choices: Send Access Code / Confirmation via WhatsApp or SMS */}
            <div className="pt-3 border-t border-slate-800/80">
              <div className="text-xs text-slate-400 mb-2">
                Envoyer un message ou vérifier votre code d’accès vers le{' '}
                <strong className="text-white font-mono-num">223 96158059</strong> :
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={buildCodeMessageUrl('whatsapp')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] rounded-xl border border-emerald-500/40 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={buildCodeMessageUrl('sms')}
                  className="min-h-[44px] rounded-xl border border-cyan-500/40 bg-cyan-500/12 hover:bg-cyan-500/20 text-cyan-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>SMS</span>
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-300">
              Complétez les 5 étapes obligatoires (numéro, canal WhatsApp ou SMS, code à 6 chiffres et code PIN) pour débloquer l’interface d’analyse.
            </p>
            <PhoneUnlockFlow
              user={user}
              theme={theme}
              onUnlocked={(updated) => onUserUpdated(updated)}
              onTriggerNotification={onTriggerNotification}
            />
          </div>
        )}
      </section>

      {/* Install on Android Phone (PWA) */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-white">
                Installer sur mon téléphone Android
              </h2>
              <p className="text-xs text-slate-400">
                {isInstalled
                  ? 'Application installée en mode autonome sur votre appareil.'
                  : 'Ajoutez Vektor Sport à votre écran d’accueil pour un accès direct.'}
              </p>
            </div>
          </div>

          {!isInstalled && (
            <>
              {isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Installer l’application</span>
                </button>
              ) : isIOS ? (
                <button
                  type="button"
                  onClick={() => setShowIOSGuide((v) => !v)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-700 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Guide iOS
                </button>
              ) : (
                <span className="text-xs text-slate-400">
                  Menu navigateur → « Installer l’application »
                </span>
              )}
            </>
          )}
        </div>
        {showIOSGuide && (
          <p className="mt-3 text-xs text-slate-300 rounded-xl bg-slate-900 p-3">
            Sur Safari iOS : touchez Partager puis « Sur l’écran d’accueil ».
          </p>
        )}
      </section>

      {/* Notifications */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Bell className={`w-5 h-5 ${accentText}`} />
            <h2 className="font-display text-base font-bold text-white">Notifications</h2>
          </div>
          <button
            type="button"
            onClick={requestSystemNotifications}
            className="min-h-[38px] px-3 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            Tester alerte écran
          </button>
        </div>

        <div className="divide-y divide-slate-800/70">
          {[
            {
              key: 'notifyLive' as const,
              title: 'Résultats & signaux en direct',
              desc: 'Alertes buts, cartons, corners et déséquilibres',
            },
            {
              key: 'notifyAi' as const,
              title: 'Analyses IA & Léa',
              desc: 'Nouveaux pronostics et scores exacts',
            },
            {
              key: 'notifyNews' as const,
              title: 'Flashscore Actualités importantes',
              desc: 'Blessures, transferts et compos officielles',
            },
            {
              key: 'notifyOffers' as const,
              title: 'Offres et nouveautés VIP',
              desc: 'Codes promo et formules Premium',
            },
          ].map((item) => {
            const enabled = user.preferences[item.key];
            return (
              <div key={item.key} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">{item.title}</div>
                  <div className="text-xs text-slate-400">{item.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => togglePref(item.key)}
                  className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 cursor-pointer ${
                    enabled
                      ? isGold
                        ? 'bg-amber-400'
                        : 'bg-cyan-400'
                      : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Theme & App Preferences */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex items-center gap-2 mb-3">
          <Palette className={`w-5 h-5 ${accentText}`} />
          <h2 className="font-display text-base font-bold text-white">
            Apparence &amp; Préférences
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onUpdateProfile({ preferences: { ...user.preferences, theme: 'midnight' } })
            }
            className={`min-h-[52px] rounded-xl border p-3 text-left cursor-pointer ${
              theme === 'midnight'
                ? 'border-cyan-400 bg-cyan-500/15'
                : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <div className="text-xs font-bold text-white">Bleu Nuit &amp; Cyan</div>
            <div className="text-[11px] text-slate-400">Thème MatchPulse par défaut</div>
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateProfile({ preferences: { ...user.preferences, theme: 'gold' } })
            }
            className={`min-h-[52px] rounded-xl border p-3 text-left cursor-pointer ${
              theme === 'gold'
                ? 'border-amber-400 bg-amber-500/15'
                : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <div className="text-xs font-bold text-white">Or &amp; Carbone</div>
            <div className="text-[11px] text-slate-400">Édition Prestige VIP</div>
          </button>
        </div>
      </section>

      {/* Direct Support: Telegram @djinvektor & WhatsApp @DjinPCS */}
      <section className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <h2 className="font-display text-base font-bold text-white mb-1">
          Contacts directs &amp; Support VIP
        </h2>
        <p className="text-xs text-slate-400 mb-3.5">
          Assistance rapide pour vos codes VIP, coupons et validations Wave / Moov Money.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href="https://t.me/djinvektor"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[52px] rounded-xl border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 px-4 py-2.5 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Send className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Telegram</div>
                <div className="text-xs text-sky-300 font-mono-num truncate">@djinvektor</div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
          </a>

          <a
            href="https://wa.me/22396158059?text=Bonjour%20DjinPCS%20-%20Je%20vous%20contacte%20depuis%20Vektor%20Sport"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[52px] rounded-xl border border-emerald-500/35 bg-emerald-500/12 hover:bg-emerald-500/22 px-4 py-2.5 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">WhatsApp (@DjinPCS)</div>
                <div className="text-xs text-emerald-300 font-mono-num truncate">
                  Ouvrir l’accès WhatsApp · 223 96158059
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
          </a>
        </div>
      </section>
    </div>
  );
};
