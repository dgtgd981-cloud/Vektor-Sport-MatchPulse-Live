import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Crown,
  Download,
  Gamepad2,
  History,
  Home,
  RefreshCw,
  Search,
  Settings,
  Ticket,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppTab,
  CouponLeg,
  FlashNewsItem,
  MatchItem,
  PaymentSubmission,
  SignalItem,
  UserPreferences,
  UserProfile,
} from './types.ts';
import {
  fetchBootstrap,
  fetchFlashscoreNews,
  fetchMatches,
  fetchSignals,
  saveProfile,
} from './utils/clientApi.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import { MatchCard } from './components/MatchCard.tsx';
import { AIAnalysisModal } from './components/AIAnalysisModal.tsx';
import { CouponDrawer } from './components/CouponDrawer.tsx';
import { FlashscoreNewsFeed } from './components/FlashscoreNewsFeed.tsx';
import { TvbetSection } from './components/TvbetSection.tsx';
import { SignauxView } from './components/SignauxView.tsx';
import { HistoriqueView } from './components/HistoriqueView.tsx';
import { FormulesView } from './components/FormulesView.tsx';
import { ParametresView } from './components/ParametresView.tsx';

const DEFAULT_USER: UserProfile = {
  clientId: 'guest-default',
  phone: null,
  countryCode: '+223',
  authChannel: 'whatsapp',
  connectedWithPhone: false,
  phoneVerified: false,
  analysisUnlocked: false,
  name: 'Parieur Vektor',
  lastSync: new Date().toISOString(),
  vipTier: 'free',
  vipExpiresAt: null,
  preferences: {
    notifyLive: true,
    notifyAi: true,
    notifyNews: true,
    notifyOffers: false,
    theme: 'midnight',
    language: 'fr',
    statUnit: 'european',
  },
};

const BOOTSTRAP_CACHE_KEY = 'vektor_bootstrap_cache_v1';

interface CachedBootstrap {
  user?: UserProfile;
  payments?: PaymentSubmission[];
  matches?: MatchItem[];
  feedStatus?: '1xbet-live' | '1xbet-sync';
  signals?: SignalItem[];
  newsItems?: FlashNewsItem[];
  newsLive?: boolean;
}

function readCachedBootstrap(): CachedBootstrap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BOOTSTRAP_CACHE_KEY);
    return raw ? (JSON.parse(raw) as CachedBootstrap) : {};
  } catch {
    return {};
  }
}

export default function App() {
  const initialCache = useMemo(() => readCachedBootstrap(), []);

  const [activeTab, setActiveTab] = useState<AppTab>('accueil');
  const [user, setUser] = useState<UserProfile>(() => initialCache.user ?? DEFAULT_USER);
  const [payments, setPayments] = useState<PaymentSubmission[]>(() => initialCache.payments ?? []);

  const [sportFilter, setSportFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'live' | 'upcoming'>('all');
  const [fifaFilter, setFifaFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [matches, setMatches] = useState<MatchItem[]>(() => initialCache.matches ?? []);
  const [feedStatus, setFeedStatus] = useState<'1xbet-live' | '1xbet-sync'>(
    () => initialCache.feedStatus ?? '1xbet-sync'
  );
  const [matchesLoading, setMatchesLoading] = useState<boolean>(
    () => !(initialCache.matches && initialCache.matches.length > 0)
  );
  const [matchesError, setMatchesError] = useState<string | null>(null);

  const [signals, setSignals] = useState<SignalItem[]>(() => initialCache.signals ?? []);
  const [signalsLoading, setSignalsLoading] = useState<boolean>(false);

  const [newsItems, setNewsItems] = useState<FlashNewsItem[]>(() => initialCache.newsItems ?? []);
  const [newsLive, setNewsLive] = useState<boolean>(() => Boolean(initialCache.newsLive));
  const [newsLoading, setNewsLoading] = useState<boolean>(false);

  const [couponLegs, setCouponLegs] = useState<CouponLeg[]>([]);
  const [couponOpen, setCouponOpen] = useState<boolean>(false);

  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [openLeaDirect, setOpenLeaDirect] = useState<boolean>(false);

  const [bannerNotif, setBannerNotif] = useState<{ title: string; body: string } | null>(null);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const theme = user.preferences.theme;
  const isGold = theme === 'gold';

  const triggerScreenNotification = useCallback((title: string, body: string) => {
    setBannerNotif({ title, body });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Ignore if browser blocks background Notification constructor
      }
    }
    setTimeout(() => {
      setBannerNotif((prev) => (prev?.title === title ? null : prev));
    }, 5500);
  }, []);

  const loadMatches = useCallback(async () => {
    setMatchesLoading(true);
    setMatchesError(null);
    try {
      const res = await fetchMatches('all', 'all');
      setMatches(res.matches);
      setFeedStatus(res.feedStatus);
    } catch (err) {
      setMatchesError(err instanceof Error ? err.message : 'Erreur réseau 1xBet.');
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  const loadSignals = useCallback(async () => {
    setSignalsLoading(true);
    try {
      const res = await fetchSignals();
      setSignals(res.signals);
    } catch {
      // Non-fatal: keep existing signals on transient network hiccup
    } finally {
      setSignalsLoading(false);
    }
  }, []);

  const loadNews = useCallback(async () => {
    setNewsLoading(true);
    try {
      const res = await fetchFlashscoreNews();
      setNewsItems(res.items);
      setNewsLive(res.liveFeed);
    } catch {
      // Non-fatal: keep existing news on transient network hiccup
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap()
      .then((res) => {
        setUser(res.user);
        setPayments(res.payments);
        setMatches(res.matches);
        setFeedStatus(res.feedStatus);
        setSignals(res.signals);
        setNewsItems(res.newsItems);
        setNewsLive(res.newsLive);
        setMatchesLoading(false);
        try {
          window.localStorage.setItem(BOOTSTRAP_CACHE_KEY, JSON.stringify(res));
        } catch {
          // Ignore quota issues
        }
      })
      .catch(() => {
        loadMatches();
        loadSignals();
        loadNews();
      });

    const interval = setInterval(() => {
      loadMatches();
      loadSignals();
    }, 30000);
    return () => clearInterval(interval);
  }, [loadMatches, loadSignals, loadNews]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const current = readCachedBootstrap();
      window.localStorage.setItem(
        BOOTSTRAP_CACHE_KEY,
        JSON.stringify({ ...current, user })
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [user]);

  const handleUpdateProfile = async (payload: {
    phone?: string | null;
    countryCode?: string;
    authChannel?: 'whatsapp' | 'sms';
    connectedWithPhone?: boolean;
    name?: string;
    preferences?: Partial<UserPreferences>;
  }) => {
    const res = await saveProfile(payload);
    setUser(res.user);
    loadSignals();
  };

  const handleToggleLeg = (leg: CouponLeg) => {
    setCouponLegs((prev) => {
      const exists = prev.some((l) => l.id === leg.id);
      if (exists) {
        return prev.filter((l) => l.id !== leg.id);
      }
      if (prev.length >= 50) {
        triggerScreenNotification('Limite atteinte', 'Un coupon accepte jusqu’à 50 matchs maximum.');
        return prev;
      }
      return [...prev, leg];
    });
  };

  const selectedLegIds = useMemo(() => new Set(couponLegs.map((l) => l.id)), [couponLegs]);

  const sportsMatches = useMemo(() => {
    return matches.filter((m) => {
      if (m.sport === 'fifa_virtuel') return false;
      if (sportFilter !== 'all' && m.sport !== sportFilter) return false;
      if (modeFilter !== 'all' && m.status !== modeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.team1.toLowerCase().includes(q) ||
          m.team2.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [matches, sportFilter, modeFilter, searchQuery]);

  const fifaMatches = useMemo(() => {
    return matches.filter((m) => {
      if (m.sport !== 'fifa_virtuel') return false;
      if (fifaFilter !== 'all' && m.fifaCategory !== fifaFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.team1.toLowerCase().includes(q) ||
          m.team2.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [matches, fifaFilter, searchQuery]);

  const navTabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'accueil', label: 'Accueil', icon: <Home className="w-5 h-5" /> },
    { id: 'signaux', label: 'Signaux', icon: <Bell className="w-5 h-5" /> },
    { id: 'historique', label: 'Historique', icon: <History className="w-5 h-5" /> },
    { id: 'formules', label: 'Formules', icon: <Crown className="w-5 h-5" /> },
    { id: 'parametres', label: 'Paramètres', icon: <Settings className="w-5 h-5" /> },
  ];

  const sportButtons = [
    { id: 'all', label: 'Tous' },
    { id: 'football', label: 'Football' },
    { id: 'tennis', label: 'Tennis' },
    { id: 'basketball', label: 'Basket' },
    { id: 'hockey', label: 'Hockey' },
    { id: 'fifa_virtuel', label: 'FIFA Virtuel' },
    { id: 'tvbet', label: 'TVbet' },
  ];

  const fifaSubFilters = [
    'all',
    'FIFA 4x4',
    'FIFA 3x3',
    'Penalty',
    'Champions Italie',
    'Champions Allemagne',
    'Champions Espagne',
  ];

  const shellBg = isGold ? 'bg-[#07080B]' : 'bg-[#060B18]';
  const accentText = isGold ? 'text-amber-400' : 'text-cyan-400';

  return (
    <div className={`min-h-screen ${shellBg} text-slate-100 pb-20 md:pb-10`}>
      {/* Phone-Screen Signal Toast Notification */}
      {bannerNotif && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md rounded-2xl border border-cyan-400/40 bg-[#0A1328]/95 backdrop-blur-md p-3.5 shadow-2xl flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <img
              src="/src/assets/images/vektor_sport_logo_1796206979165.jpg"
              alt="Vektor Sport"
              className="w-9 h-9 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-cyan-300 truncate">{bannerNotif.title}</div>
              <div className="text-xs text-slate-200 mt-0.5">{bannerNotif.body}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerNotif(null)}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
            aria-label="Fermer la notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Offline banner */}
      {!isOnline && (
        <div className="bg-amber-500 text-slate-950 text-xs font-semibold px-4 py-1.5 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Mode hors ligne — Données en cache affichées</span>
        </div>
      )}

      {/* Top Navigation Bar (Desktop 3-zone contract + Compact Mobile Bar) */}
      <header
        className={`sticky top-0 z-30 backdrop-blur-md border-b ${
          isGold
            ? 'bg-[#07080B]/90 border-amber-500/15'
            : 'bg-[#060B18]/90 border-slate-800/80'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand Mark */}
          <button
            type="button"
            onClick={() => setActiveTab('accueil')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/vektor_sport_logo_1796206979165.jpg"
              alt="Logo Vektor Sport"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-cyan-400/30"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              Vektor Sport
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6">
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? isGold
                        ? 'text-amber-400 border-amber-400'
                        : 'text-cyan-400 border-cyan-400'
                      : 'text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action (Coupon Drawer + optional PWA install on desktop) */}
          <div className="flex items-center gap-2 shrink-0">
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="hidden sm:inline-flex min-h-[38px] px-3 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Installer</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCouponOpen(true)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isGold
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              }`}
            >
              <Ticket className="w-4 h-4" />
              <span>Coupon ({couponLegs.length})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6">
        {activeTab === 'accueil' && (
          <div className="space-y-6">
            {/* Compact Hero / Workspace Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  MatchPulse Live · Flux 1xBet
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                  Source {feedStatus === '1xbet-live' ? '1xBet LiveFeed connectée' : '1xBet synchronisée'} · Matchs en direct, avant-match, FIFA Virtuel &amp; Flashscore Actualités
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Équipe ou ligue..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                {(['all', 'live', 'upcoming'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModeFilter(m)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      modeFilter === m
                        ? isGold
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-900/90 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {m === 'all' ? 'Tout' : m === 'live' ? 'En direct' : 'À venir'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={loadMatches}
                  disabled={matchesLoading}
                  aria-label="Actualiser les matchs"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${matchesLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Sport Category Strip */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {sportButtons.map((sp) => {
                const active = sportFilter === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setSportFilter(sp.id)}
                    className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? isGold
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {sp.label}
                  </button>
                );
              })}
            </div>

            {matchesError && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
                {matchesError}
              </div>
            )}

            {/* Desktop 2-column layout: Left main feed, Right Flashscore Actualités + Léa quick card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-6">
                {/* Live & Upcoming Sports Matches */}
                {sportFilter !== 'fifa_virtuel' && sportFilter !== 'tvbet' && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-lg font-bold text-white">
                        Matchs en direct &amp; à venir
                      </h2>
                      <span className="font-mono-num text-xs text-slate-400">
                        {sportsMatches.length} rencontres
                      </span>
                    </div>

                    {matchesLoading && sportsMatches.length === 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {[1, 2, 3, 4].map((n) => (
                          <div
                            key={n}
                            className="h-44 rounded-2xl bg-slate-900/70 border border-slate-800/70 animate-pulse"
                          />
                        ))}
                      </div>
                    ) : sportsMatches.length === 0 ? (
                      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
                        Aucun match ne correspond à ce filtre.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {sportsMatches.map((match) => (
                          <MatchCard
                            key={match.id}
                            match={match}
                            theme={theme}
                            vipTier={user.vipTier}
                            selectedLegIds={selectedLegIds}
                            onToggleLeg={handleToggleLeg}
                            onOpenAnalysis={(m, lea) => {
                              setSelectedMatch(m);
                              setOpenLeaDirect(Boolean(lea));
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* FIFA Virtuel Section (Avant-match, 4x4, 3x3, Penalty, Champions Italie/Allemagne/Espagne) */}
                {(sportFilter === 'all' || sportFilter === 'fifa_virtuel') && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-bold text-white">
                          FIFA virtuel
                        </h2>
                        <p className="text-xs text-slate-400">
                          Avant-match uniquement · départs toutes les 2 min · 1re période &amp; Penalty sans nul
                        </p>
                      </div>
                      <Gamepad2 className={`w-6 h-6 shrink-0 ${accentText}`} />
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {fifaSubFilters.map((cat) => {
                        const active = fifaFilter === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setFifaFilter(cat)}
                            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              active
                                ? isGold
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'bg-cyan-400 text-slate-950'
                                : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white'
                            }`}
                          >
                            {cat === 'all' ? 'Tous FIFA' : cat}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {fifaMatches.map((match) => (
                        <MatchCard
                          key={match.id}
                          match={match}
                          theme={theme}
                          vipTier={user.vipTier}
                          selectedLegIds={selectedLegIds}
                          onToggleLeg={handleToggleLeg}
                          onOpenAnalysis={(m, lea) => {
                            setSelectedMatch(m);
                            setOpenLeaDirect(Boolean(lea));
                          }}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* TVbet Poker & Wheel */}
                {(sportFilter === 'all' || sportFilter === 'tvbet') && (
                  <TvbetSection theme={theme} onAddLeg={handleToggleLeg} />
                )}
              </div>

              {/* Right Column: Flashscore Actualités + Léa Direct Card */}
              <div className="lg:col-span-4 space-y-5">
                {/* Léa Quick Access Card */}
                <section
                  className={`rounded-2xl border p-4 ${
                    isGold
                      ? 'bg-[#12141A] border-amber-500/20'
                      : 'bg-[#0C1426] border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <img
                      src="/src/assets/images/lea_analyst_avatar_1796206980464.jpg"
                      alt="Léa analyste Vektor"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover border border-cyan-400/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-white">
                        Discussion en direct avec Léa
                      </h2>
                      <p className="text-xs text-slate-400">
                        Analyse tactique 1X2, Total, BTTS, Corners &amp; Cartons
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const first = matches[0];
                      if (first) {
                        setSelectedMatch(first);
                        setOpenLeaDirect(true);
                      }
                    }}
                    className={`w-full min-h-[42px] rounded-xl text-xs font-bold cursor-pointer ${
                      isGold
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                    }`}
                  >
                    Ouvrir l’analyse avec Léa
                  </button>
                </section>

                {/* Flashscore Actualités en temps réel */}
                <FlashscoreNewsFeed
                  items={newsItems}
                  liveFeed={newsLive}
                  loading={newsLoading}
                  theme={theme}
                  onRefresh={loadNews}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'signaux' && (
          <SignauxView
            signals={signals}
            vipTier={user.vipTier}
            theme={theme}
            loading={signalsLoading}
            onRefresh={loadSignals}
            onAddLeg={handleToggleLeg}
            onGoToVip={() => setActiveTab('formules')}
            onTriggerNotification={triggerScreenNotification}
          />
        )}

        {activeTab === 'historique' && (
          <HistoriqueView
            theme={theme}
            vipTier={user.vipTier}
            onGoToVip={() => setActiveTab('formules')}
          />
        )}

        {activeTab === 'formules' && (
          <FormulesView
            user={user}
            payments={payments}
            theme={theme}
            onUserUpdated={(updated) => {
              setUser(updated);
              loadSignals();
            }}
            onPaymentSubmitted={(sub) => {
              setPayments((prev) => [sub, ...prev]);
            }}
          />
        )}

        {activeTab === 'parametres' && (
          <ParametresView
            user={user}
            theme={theme}
            onUpdateProfile={handleUpdateProfile}
            onUserUpdated={(updated) => {
              setUser(updated);
              loadSignals();
            }}
            onTriggerNotification={triggerScreenNotification}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom 5-Tab Navigation Bar */}
      <nav
        aria-label="Navigation principale"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md pb-safe ${
          isGold
            ? 'bg-[#08090D]/95 border-amber-500/20'
            : 'bg-[#060B18]/95 border-slate-800/90'
        }`}
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? isGold
                      ? 'text-amber-400'
                      : 'text-cyan-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.icon}
                <span className="text-[10px] font-medium leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* AI Analysis & Léa Chat Modal */}
      <AIAnalysisModal
        match={selectedMatch}
        initialOpenLea={openLeaDirect}
        theme={theme}
        vipTier={user.vipTier}
        user={user}
        onUserUpdated={(updated) => {
          setUser(updated);
          loadSignals();
        }}
        onTriggerNotification={triggerScreenNotification}
        onClose={() => setSelectedMatch(null)}
        onGoToVip={() => setActiveTab('formules')}
      />

      {/* Coupon Drawer (1–50 matches, up to 1000 odds) */}
      <CouponDrawer
        open={couponOpen}
        legs={couponLegs}
        theme={theme}
        onClose={() => setCouponOpen(false)}
        onRemoveLeg={(id) => setCouponLegs((prev) => prev.filter((l) => l.id !== id))}
        onClear={() => setCouponLegs([])}
        onSetLegs={setCouponLegs}
      />
    </div>
  );
}
