export type SportType =
  | 'football'
  | 'tennis'
  | 'hockey'
  | 'basketball'
  | 'fifa_virtuel'
  | 'tvbet';

export type AppTab = 'accueil' | 'signaux' | 'historique' | 'formules' | 'parametres';

export type AppTheme = 'midnight' | 'gold';

export type VipTier = 'free' | 'vip_14' | 'vip_30' | 'pro' | 'elite';

export interface MatchStats {
  possession1?: number;
  possession2?: number;
  shots1?: number;
  shots2?: number;
  shotsOnTarget1?: number;
  shotsOnTarget2?: number;
  corners1?: number;
  corners2?: number;
  cards1?: number;
  cards2?: number;
}

export interface ExtraMarkets {
  btts?: { yes: number; no: number };
  total?: { label: string; over: number; under: number };
  corners?: { label: string; over: number; under: number };
  cards?: { label: string; over: number; under: number };
  doubleChance?: { x1: number; x12: number; x2: number };
  deuxFoisNon?: { selection: string; odd: number };
  exactScores?: { score: string; odd: number }[];
  firstHalfScore?: { score: string; odd: number };
  penaltyNoDraw?: { home: number; away: number };
}

export interface MatchItem {
  id: string;
  source: '1xbet-live' | '1xbet-line' | 'fifa-virtuel' | 'tvbet';
  sport: SportType;
  league: string;
  country?: string;
  team1: string;
  team2: string;
  team1Short: string;
  team2Short: string;
  score1: number;
  score2: number;
  minute: string;
  status: 'live' | 'upcoming' | 'finished';
  startTime: string;
  odds: {
    home: number | null;
    draw: number | null;
    away: number | null;
  };
  extraMarkets: ExtraMarkets;
  fifaCategory?:
    | 'FIFA 4x4'
    | 'FIFA 3x3'
    | 'Penalty'
    | 'Champions Italie'
    | 'Champions Allemagne'
    | 'Champions Espagne';
  pronosticVektor?: string;
  stats?: MatchStats;
  h2hSummary?: string;
  last5Form1?: string;
  last5Form2?: string;
}

export interface SignalItem {
  id: string;
  matchId: string;
  league: string;
  team1: string;
  team2: string;
  sport: SportType;
  marketType:
    | '1X2'
    | 'Total'
    | 'BTTS'
    | 'Corner'
    | 'Carton'
    | 'Score exact'
    | 'Deux fois non'
    | 'FIFA'
    | 'TVbet';
  recommendation: string;
  odd: number;
  confidence: number;
  tier: 'gratuit' | 'vip' | 'pro';
  cadenceLabel: string;
  isLive: boolean;
  minuteOrTime: string;
  rationale: string;
  createdAt: string;
  isLocked?: boolean;
}

export interface HistoryItem {
  id: string;
  league: string;
  team1: string;
  team2: string;
  date: string;
  time: string;
  market: string;
  odd: number;
  status: 'gagne' | 'perdu' | 'rembourse';
  tier: 'gratuit' | 'vip' | 'pro';
}

export interface FlashNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  category: 'Football' | 'Tennis' | 'Hockey' | 'Mercato' | 'Blessures' | 'Urgent';
  publishedAt: string;
  url?: string;
  isBreaking?: boolean;
}

export interface CouponLeg {
  id: string;
  matchId: string;
  matchLabel: string;
  league: string;
  market: string;
  selection: string;
  odd: number;
}

export interface StructuredMatchAnalysis {
  analyse: {
    forme_et_statistiques: string;
    confrontations_directes: string;
    effectif_et_absences: string;
    tactique_et_contexte: string;
    limites_des_donnees: string[];
  };
  prevision: {
    score_ou_resultat_estime: string | null;
    facteurs_favorables: string[];
    facteurs_defavorables: string[];
    scenario_alternatif: string;
  };
  confiance: {
    niveau: 'faible' | 'modéré' | 'élevé';
    justification: string;
  };
  sources: string[];
  avertissement: string;
}

export interface AIAnalysisResult {
  matchId: string;
  recommendation: string;
  confidence: number;
  summary: string;
  probHome: number;
  probDraw: number | null;
  probAway: number;
  keyFactors: string[];
  vipMarkets: {
    locked: boolean;
    total: string;
    btts: string;
    corners: string;
    cards: string;
    exactScores: string[];
    firstHalf: string;
  };
  structured?: StructuredMatchAnalysis;
}

export interface LeaMessage {
  id: string;
  role: 'user' | 'lea';
  content: string;
  timestamp: string;
}

export interface UserPreferences {
  notifyLive: boolean;
  notifyAi: boolean;
  notifyNews: boolean;
  notifyOffers: boolean;
  theme: AppTheme;
  language: 'fr' | 'en';
  statUnit: 'european' | 'decimal';
}

export interface UserProfile {
  clientId: string;
  phone: string | null;
  countryCode: string;
  authChannel: 'whatsapp' | 'sms';
  connectedWithPhone: boolean;
  phoneVerified: boolean;
  analysisUnlocked: boolean;
  name: string;
  lastSync: string;
  vipTier: VipTier;
  vipExpiresAt: string | null;
  preferences: UserPreferences;
}

export interface PaymentSubmission {
  id: string;
  operator: 'wave' | 'moov';
  reference: string;
  amountFcfa: number;
  planId: string;
  status: 'valide' | 'en_attente' | 'rejete';
  aiNotes: string;
  createdAt: string;
}

export interface TvbetRound {
  id: string;
  game: 'Poker' | 'Wheel';
  roundNumber: string;
  resultLabel: string;
  winningOdd: number;
  codeSignature: string;
  timestamp: string;
}
