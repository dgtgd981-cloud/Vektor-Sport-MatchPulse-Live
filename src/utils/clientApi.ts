import type {
  AIAnalysisResult,
  CouponLeg,
  FlashNewsItem,
  HistoryItem,
  LeaMessage,
  MatchItem,
  PaymentSubmission,
  SignalItem,
  TvbetRound,
  UserPreferences,
  UserProfile,
} from '../types.ts';

const CLIENT_ID_KEY = 'vektor_client_id';
let memoryClientId = '';

export function getClientId(): string {
  if (typeof window === 'undefined') return 'guest-default';
  try {
    let id = window.localStorage.getItem(CLIENT_ID_KEY);
    if (!id) {
      id = `vk-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      window.localStorage.setItem(CLIENT_ID_KEY, id);
    }
    return id;
  } catch {
    if (!memoryClientId) {
      memoryClientId = `vk-${Math.random().toString(36).slice(2, 10)}`;
    }
    return memoryClientId;
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}, attempt = 0): Promise<T> {
  const headers: Record<string, string> = {
    'x-vektor-client': getClientId(),
  };
  if (options.headers && typeof options.headers === 'object' && !(options.headers instanceof Headers)) {
    Object.assign(headers, options.headers);
  }
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch (err) {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
      return apiFetch<T>(url, options, attempt + 1);
    }
    throw err;
  }

  if (res.status >= 502 && attempt < 2) {
    await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
    return apiFetch<T>(url, options, attempt + 1);
  }

  const text = await res.text();
  let data: (T & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as T & { error?: string }) : ({} as T & { error?: string });
  } catch {
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
      return apiFetch<T>(url, options, attempt + 1);
    }
    if (!res.ok) {
      throw new Error(`Service temporairement indisponible (${res.status}).`);
    }
    throw new Error('Réponse invalide reçue du serveur.');
  }

  if (!res.ok) {
    throw new Error(data?.error || `Erreur serveur (${res.status})`);
  }
  return data;
}

export function fetchBootstrap() {
  return apiFetch<{
    user: UserProfile;
    payments: PaymentSubmission[];
    matches: MatchItem[];
    feedStatus: '1xbet-live' | '1xbet-sync';
    signals: SignalItem[];
    newsItems: FlashNewsItem[];
    newsLive: boolean;
  }>('/api/bootstrap');
}

export function fetchMatches(sport: string = 'all', mode: string = 'all') {
  const q = new URLSearchParams({ sport, mode });
  return apiFetch<{
    matches: MatchItem[];
    feedStatus: '1xbet-live' | '1xbet-sync';
    updatedAt: string;
  }>(`/api/matches?${q.toString()}`);
}

export function fetchSignals() {
  return apiFetch<{
    signals: SignalItem[];
    vipTier: UserProfile['vipTier'];
    feedStatus: string;
    generatedAt: string;
  }>('/api/signals');
}

export function fetchHistory(filter: string = 'all') {
  return apiFetch<{
    items: HistoryItem[];
    stats: {
      total: number;
      wins: number;
      losses: number;
      refunded: number;
      successRate: number;
    };
  }>(`/api/history?filter=${encodeURIComponent(filter)}`);
}

export function fetchFlashscoreNews() {
  return apiFetch<{ items: FlashNewsItem[]; liveFeed: boolean }>('/api/news/flashscore');
}

export function fetchTvbet() {
  return apiFetch<{
    history: TvbetRound[];
    analysis: {
      pokerHotSeat: string;
      wheelHotSector: string;
      totalLogged: number;
      pokerCount: number;
      wheelCount: number;
    };
  }>('/api/tvbet');
}

export function logTvbetRound(game: 'Poker' | 'Wheel', resultLabel: string, winningOdd: number) {
  return apiFetch<{ entry: TvbetRound; history: TvbetRound[] }>('/api/tvbet/log', {
    method: 'POST',
    body: JSON.stringify({ game, resultLabel, winningOdd }),
  });
}

export function fetchProfile() {
  return apiFetch<{ user: UserProfile; payments: PaymentSubmission[] }>('/api/profile');
}

export function saveProfile(payload: {
  phone?: string | null;
  countryCode?: string;
  authChannel?: 'whatsapp' | 'sms';
  connectedWithPhone?: boolean;
  name?: string;
  preferences?: Partial<UserPreferences>;
}) {
  return apiFetch<{ user: UserProfile }>('/api/profile', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function sendPhoneAccessCode(payload: {
  countryCode: string;
  phone: string;
  channel: 'whatsapp' | 'sms';
}) {
  return apiFetch<{
    success: boolean;
    normalizedPhone: string;
    channel: 'whatsapp' | 'sms';
    expiresInSeconds: number;
    deliveryCode?: string;
    message: string;
  }>('/api/auth/phone/send-code', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyPhoneAccessCode(payload: {
  countryCode: string;
  phone: string;
  code: string;
}) {
  return apiFetch<{
    verified: boolean;
    normalizedPhone: string;
    channel: 'whatsapp' | 'sms';
    message: string;
  }>('/api/auth/phone/verify-code', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function authenticatePhone(payload: {
  mode: 'register' | 'login';
  countryCode: string;
  phone: string;
  pin: string;
  channel: 'whatsapp' | 'sms';
}) {
  return apiFetch<{ user: UserProfile; message: string }>('/api/auth/phone', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutPhone() {
  return apiFetch<{ user: UserProfile }>('/api/auth/phone/logout', {
    method: 'POST',
  });
}

export function activateVipCode(code: string, plan: string) {
  return apiFetch<{ success: boolean; message: string; user: UserProfile }>('/api/vip/activate', {
    method: 'POST',
    body: JSON.stringify({ code, plan }),
  });
}

export function verifyWaveMoovPayment(payload: {
  operator: 'wave' | 'moov';
  planId: string;
  reference: string;
  amountFcfa: number;
  screenshotBase64?: string;
  screenshotMimeType?: string;
}) {
  return apiFetch<{ submission: PaymentSubmission; user: UserProfile }>(
    '/api/vip/verify-payment',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function analyzeMatchAI(match: MatchItem) {
  return apiFetch<AIAnalysisResult>('/api/ai/analyze-match', {
    method: 'POST',
    body: JSON.stringify({ match }),
  });
}

export function sendLeaMessage(
  match: MatchItem | null,
  history: LeaMessage[],
  message: string
) {
  return apiFetch<{ reply: string; timestamp: string }>('/api/ai/lea-chat', {
    method: 'POST',
    body: JSON.stringify({ match, history, message }),
  });
}

export function generateCouponAI(count: number, targetOdd: number) {
  return apiFetch<{ legs: CouponLeg[]; rationale: string }>('/api/ai/coupon-generate', {
    method: 'POST',
    body: JSON.stringify({ count, targetOdd }),
  });
}
