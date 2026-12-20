import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  HelpCircle,
  KeyRound,
  LockOpen,
  MessageCircle,
  MessageSquare,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { AppTheme, UserProfile } from '../types.ts';
import {
  authenticatePhone,
  sendPhoneAccessCode,
  verifyPhoneAccessCode,
} from '../utils/clientApi.ts';

interface CountryOption {
  name: string;
  flag: string;
  dial: string;
  placeholder: string;
}

export const COUNTRIES: CountryOption[] = [
  { name: 'Mali', flag: '🇲🇱', dial: '+223', placeholder: '96 15 80 59' },
  { name: 'Côte d’Ivoire', flag: '🇨🇮', dial: '+225', placeholder: '07 00 00 00 00' },
  { name: 'Sénégal', flag: '🇸🇳', dial: '+221', placeholder: '77 000 00 00' },
  { name: 'Burkina Faso', flag: '🇧🇫', dial: '+226', placeholder: '70 00 00 00' },
  { name: 'Guinée', flag: '🇬🇳', dial: '+224', placeholder: '620 00 00 00' },
  { name: 'Niger', flag: '🇳🇪', dial: '+227', placeholder: '90 00 00 00' },
  { name: 'Togo', flag: '🇹🇬', dial: '+228', placeholder: '90 00 00 00' },
  { name: 'Bénin', flag: '🇧🇯', dial: '+229', placeholder: '97 00 00 00' },
  { name: 'Cameroun', flag: '🇨🇲', dial: '+237', placeholder: '6 70 00 00 00' },
  { name: 'RD Congo', flag: '🇨🇩', dial: '+243', placeholder: '81 000 00 00' },
  { name: 'Maroc', flag: '🇲🇦', dial: '+212', placeholder: '6 00 00 00 00' },
  { name: 'France', flag: '🇫🇷', dial: '+33', placeholder: '6 00 00 00 00' },
  { name: 'Canada', flag: '🇨🇦', dial: '+1', placeholder: '514 000 0000' },
];

interface Props {
  user: UserProfile;
  theme: AppTheme;
  compact?: boolean;
  onUnlocked: (user: UserProfile, message: string) => void;
  onTriggerNotification: (title: string, body: string) => void;
}

const STEP_LABELS = [
  'Mode & Pays (18+)',
  'Numéro de téléphone',
  'Canal WhatsApp ou SMS',
  'Code à 6 chiffres',
  'Code PIN & Déblocage',
];

export const PhoneUnlockFlow: React.FC<Props> = ({
  user,
  theme,
  compact = false,
  onUnlocked,
  onTriggerNotification,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [countryCode, setCountryCode] = useState<string>(user.countryCode || '+223');
  const [isAdult, setIsAdult] = useState<boolean>(true);
  const [phoneInput, setPhoneInput] = useState<string>(
    user.phone ? user.phone.replace(/^\+\d{1,3}/, '') : ''
  );
  const [channel, setChannel] = useState<'whatsapp' | 'sms'>(user.authChannel || 'whatsapp');
  const [normalizedPhone, setNormalizedPhone] = useState<string>('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [showOtpHelp, setShowOtpHelp] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const isGold = theme === 'gold';
  const currentCountry = COUNTRIES.find((c) => c.dial === countryCode) ?? COUNTRIES[0];

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (step === 4) {
      setTimeout(() => otpRefs.current[0]?.focus(), 60);
    }
  }, [step]);

  const formatDisplayPhone = () => {
    const digits = phoneInput.replace(/\D/g, '');
    if (normalizedPhone) return normalizedPhone;
    return digits ? `${countryCode} ${digits}` : `${countryCode} ...`;
  };

  const buildSupportMessageUrl = (targetChannel: 'whatsapp' | 'sms') => {
    const num = formatDisplayPhone();
    const body = `Bonjour Vektor Sport, je demande mon code d'accès à 6 chiffres pour le numéro ${num}.`;
    if (targetChannel === 'whatsapp') {
      return `https://wa.me/22396158059?text=${encodeURIComponent(body)}`;
    }
    return `sms:+22396158059?body=${encodeURIComponent(body)}`;
  };

  const handleStep1Next = () => {
    setFeedback(null);
    if (!isAdult) {
      setFeedback({ ok: false, msg: 'Vous devez confirmer avoir 18 ans ou plus pour continuer.' });
      return;
    }
    setStep(2);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length < 7) {
      setFeedback({
        ok: false,
        msg: 'Saisissez un numéro de téléphone valide (au moins 7 chiffres).',
      });
      return;
    }
    setStep(3);
  };

  const handleSendOtp = async (overrideChannel?: 'whatsapp' | 'sms') => {
    const activeChannel = overrideChannel ?? channel;
    if (overrideChannel) setChannel(overrideChannel);
    setFeedback(null);
    setLoading(true);
    try {
      const res = await sendPhoneAccessCode({
        countryCode,
        phone: phoneInput.trim(),
        channel: activeChannel,
      });
      setNormalizedPhone(res.normalizedPhone);
      setOtpDigits(['', '', '', '', '', '']);
      setResendCooldown(15);
      setPreviewOtp(res.deliveryCode ?? null);
      if (res.deliveryCode) {
        onTriggerNotification(
          `Code envoyé par ${activeChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'}`,
          `Votre code à 6 chiffres pour ${res.normalizedPhone} : ${res.deliveryCode}`
        );
      } else {
        onTriggerNotification(
          `Code envoyé par ${activeChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'}`,
          res.message
        );
      }
      setStep(4);
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Impossible d’envoyer le code d’accès.',
      });
    } finally {
      setLoading(false);
    }
  };

  const submitOtpCode = async (code: string) => {
    if (loading || code.length !== 6) return;
    setFeedback(null);
    setLoading(true);
    try {
      const res = await verifyPhoneAccessCode({
        countryCode,
        phone: phoneInput.trim(),
        code,
      });
      setNormalizedPhone(res.normalizedPhone);
      setStep(5);
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Code à 6 chiffres invalide.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawVal: string) => {
    const onlyDigits = rawVal.replace(/\D/g, '');
    if (!onlyDigits) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    if (onlyDigits.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        next[i] = onlyDigits[i] ?? '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(5, onlyDigits.length - 1);
      otpRefs.current[focusIdx]?.focus();
      const joined = next.join('');
      if (joined.length === 6) {
        void submitOtpCode(joined);
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = onlyDigits;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 6) {
      void submitOtpCode(joined);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setFeedback({
        ok: false,
        msg: 'Saisissez les 6 chiffres du code reçu.',
      });
      return;
    }
    await submitOtpCode(code);
  };

  const submitPinUnlock = async (rawPin: string) => {
    const cleanPin = rawPin.trim();
    if (loading || !/^\d{4}$/.test(cleanPin)) return;
    setFeedback(null);
    setLoading(true);
    try {
      const res = await authenticatePhone({
        mode: authMode,
        countryCode,
        phone: phoneInput.trim(),
        pin: cleanPin,
        channel,
      });
      setPinInput('');
      onTriggerNotification('Interface d’analyse débloquée', res.message);
      onUnlocked(res.user, res.message);
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : 'Échec de validation du code PIN.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput.trim())) {
      setFeedback({
        ok: false,
        msg: 'Veuillez saisir un code PIN personnel à 4 chiffres.',
      });
      return;
    }
    await submitPinUnlock(pinInput);
  };

  const primaryBtnClass = isGold
    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
    : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300';

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* 5-Step Progress Indicator */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-white">
            Étape {step} sur 5 · {STEP_LABELS[step - 1]}
          </span>
          <span className="font-mono-num text-slate-400 shrink-0">{step}/5 obligatoire</span>
        </div>

        <div className="grid grid-cols-5 gap-1.5" aria-label="Progression des 5 étapes obligatoires">
          {[1, 2, 3, 4, 5].map((n) => {
            const done = n < step;
            const active = n === step;
            return (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-colors ${
                  done
                    ? 'bg-emerald-400'
                    : active
                      ? isGold
                        ? 'bg-amber-400'
                        : 'bg-cyan-400'
                      : 'bg-slate-800'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* STEP 1: Account Mode + Country + 18+ */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setFeedback(null);
              }}
              className={`min-h-[42px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Créer un compte
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setFeedback(null);
              }}
              className={`min-h-[42px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                authMode === 'login'
                  ? primaryBtnClass
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Se connecter
            </button>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">Votre pays</label>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700/80 px-3.5 text-sm text-white focus:outline-none focus:border-cyan-400"
            >
              {COUNTRIES.map((c) => (
                <option key={c.dial} value={c.dial}>
                  {c.flag} {c.name} ({c.dial})
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isAdult}
              onChange={(e) => setIsAdult(e.target.checked)}
              className="w-4 h-4 rounded border-slate-600 bg-slate-950 accent-emerald-400"
            />
            <span>Je confirme avoir 18 ans ou plus et accepter les 5 étapes de vérification</span>
          </label>

          {feedback && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {feedback.msg}
            </div>
          )}

          <button
            type="button"
            onClick={handleStep1Next}
            className={`w-full min-h-[46px] rounded-xl text-sm font-bold transition-opacity cursor-pointer ${primaryBtnClass}`}
          >
            Continuer (Étape 1/5)
          </button>
        </div>
      )}

      {/* STEP 2: Phone Number Entry */}
      {step === 2 && (
        <form onSubmit={handleStep2Next} className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setStep(1);
              }}
              className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              aria-label="Retour à l'étape 1"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span>
              {authMode === 'register' ? 'Nouveau compte' : 'Connexion'} · {currentCountry.flag}{' '}
              {currentCountry.name}
            </span>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              Votre numéro de téléphone (WhatsApp / SMS)
            </label>
            <div className="flex items-center gap-2">
              <div className="min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700/80 flex items-center justify-center font-mono-num text-sm font-bold text-cyan-400 shrink-0">
                {countryCode}
              </div>
              <input
                type="tel"
                inputMode="tel"
                autoFocus
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder={currentCountry.placeholder}
                className="flex-1 min-h-[46px] rounded-xl bg-slate-950 border border-slate-700/80 px-3.5 font-mono-num text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Votre code d’accès à 6 chiffres et vos accès VIP payés seront liés à ce numéro.
            </p>
          </div>

          {feedback && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {feedback.msg}
            </div>
          )}

          <button
            type="submit"
            className={`w-full min-h-[46px] rounded-xl text-sm font-bold cursor-pointer ${primaryBtnClass}`}
          >
            Valider mon numéro (Étape 2/5)
          </button>
        </form>
      )}

      {/* STEP 3: Choose WhatsApp or SMS & Send Code */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setStep(2);
              }}
              className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              aria-label="Retour à l'étape 2"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-num text-slate-200">{formatDisplayPhone()}</span>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-200 mb-2">
              Choisissez comment recevoir votre code d’accès à 6 chiffres :
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setChannel('whatsapp')}
                className={`min-h-[54px] rounded-xl border px-3 text-left transition-colors cursor-pointer ${
                  channel === 'whatsapp'
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span>WhatsApp</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Envoi instantané</div>
              </button>

              <button
                type="button"
                onClick={() => setChannel('sms')}
                className={`min-h-[54px] rounded-xl border px-3 text-left transition-colors cursor-pointer ${
                  channel === 'sms'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <MessageSquare className="w-4 h-4 text-cyan-400" />
                  <span>SMS</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Message texte direct</div>
              </button>
            </div>
          </div>

          {feedback && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {feedback.msg}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => handleSendOtp()}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-sm font-bold hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Envoi du code en cours...'
              : `Envoyer le code par ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} (Étape 3/5)`}
          </button>
        </div>
      )}

      {/* STEP 4: 6-Digit Code Screen (Matches user's reference screenshot) */}
      {step === 4 && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setStep(3);
              }}
              aria-label="Retour au choix WhatsApp ou SMS"
              className="min-h-[40px] min-w-[40px] rounded-full border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/70 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowOtpHelp((v) => !v)}
              aria-label="Aide code d'accès"
              className="min-h-[40px] min-w-[40px] rounded-full border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/70 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <h3 className="font-display text-xl font-bold text-white">
              Saisis le code à 6 chiffres
            </h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Ton code a été envoyé à{' '}
              <span className="font-mono-num font-semibold text-slate-200">
                {normalizedPhone || formatDisplayPhone()}
              </span>{' '}
              via {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}.
            </p>
          </div>

          {previewOtp && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span>Message {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} : </span>
                <span className="font-mono-num text-sm font-extrabold text-emerald-300 tracking-widest">
                  {previewOtp}
                </span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  const arr = previewOtp.slice(0, 6).split('');
                  setOtpDigits(arr);
                  void submitOtpCode(previewOtp.slice(0, 6));
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold text-[11px] hover:bg-emerald-300 cursor-pointer shrink-0"
              >
                Valider auto
              </button>
            </div>
          )}

          {showOtpHelp && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2.5 text-xs text-slate-300">
              <p>
                Vous pouvez aussi demander ou confirmer votre code directement auprès du{' '}
                <strong className="font-mono-num text-white">223 96158059</strong> :
              </p>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={buildSupportMessageUrl('whatsapp')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={buildSupportMessageUrl('sms')}
                  className="min-h-[40px] rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>SMS</span>
                </a>
              </div>
            </div>
          )}

          {/* 6 Underline OTP Boxes */}
          <div className="grid grid-cols-6 gap-2 sm:gap-3 pt-1">
            {otpDigits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  otpRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                value={digit}
                onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                aria-label={`Chiffre ${idx + 1} sur 6`}
                className={`h-12 sm:h-14 w-full bg-transparent border-0 border-b-2 text-center font-mono-num text-2xl font-bold text-white focus:outline-none transition-colors ${
                  digit
                    ? isGold
                      ? 'border-amber-400'
                      : 'border-cyan-400'
                    : 'border-slate-700 focus:border-rose-400'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
            <button
              type="button"
              disabled={resendCooldown > 0 || loading}
              onClick={() => handleSendOtp(channel)}
              className="font-semibold text-cyan-400 hover:underline disabled:text-slate-500 disabled:no-underline cursor-pointer"
            >
              {resendCooldown > 0
                ? `Renvoyer le code (${resendCooldown}s)`
                : `Renvoyer par ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}`}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSendOtp(channel === 'whatsapp' ? 'sms' : 'whatsapp')}
              className="text-slate-300 hover:text-white underline cursor-pointer"
            >
              Recevoir plutôt par {channel === 'whatsapp' ? 'SMS' : 'WhatsApp'}
            </button>
          </div>

          {feedback && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {feedback.msg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || otpDigits.join('').length !== 6}
            className={`w-full min-h-[46px] rounded-xl text-sm font-bold disabled:opacity-50 cursor-pointer ${primaryBtnClass}`}
          >
            {loading ? 'Vérification...' : 'Valider le code à 6 chiffres (Étape 4/5)'}
          </button>
        </form>
      )}

      {/* STEP 5: 4-Digit Personal PIN & Final Unlock */}
      {step === 5 && (
        <form onSubmit={handleCompleteUnlock} className="space-y-4">
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Numéro <strong className="font-mono-num">{normalizedPhone}</strong> vérifié via{' '}
              {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}.
            </span>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1.5">
              {authMode === 'register'
                ? 'Créez votre code PIN personnel (4 chiffres)'
                : 'Saisissez votre code PIN personnel (4 chiffres)'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setPinInput(clean);
                  if (clean.length === 4) {
                    void submitPinUnlock(clean);
                  }
                }}
                placeholder="• • • •"
                className="w-full min-h-[46px] rounded-xl bg-slate-950 border border-slate-700/80 pl-10 pr-4 text-center font-mono-num text-lg tracking-[0.5em] text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Dernière étape obligatoire pour ouvrir le rapport d’analyse Vektor IA et le chat avec Léa.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 flex items-center gap-2.5 text-xs text-slate-300">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              Débloque immédiatement : Analyse IA, 5 derniers matchs H2H, probabilités et discussion Léa.
            </span>
          </div>

          {feedback && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {feedback.msg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || pinInput.length !== 4}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <LockOpen className="w-4 h-4" />
            <span>
              {loading
                ? 'Déblocage en cours...'
                : 'Débloquer l’interface d’analyse (Étape 5/5)'}
            </span>
          </button>
        </form>
      )}

      {/* Footer note with 223 96158059 reference */}
      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Phone className="w-3 h-3 text-slate-500" />
          <span>Support code : 223 96158059</span>
        </span>
        <span>WhatsApp / SMS</span>
      </div>
    </div>
  );
};
