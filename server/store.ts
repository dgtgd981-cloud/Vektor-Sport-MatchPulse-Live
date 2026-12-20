import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import type {
  HistoryItem,
  PaymentSubmission,
  TvbetRound,
  UserPreferences,
  UserProfile,
  VipTier,
} from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'vektor-store.json');
let memoryStore: StoreSchema | null = null;

export interface PhoneAccountRecord {
  phone: string;
  countryCode: string;
  pinHash: string;
  channel: 'whatsapp' | 'sms';
  vipTier: VipTier;
  vipExpiresAt: string | null;
  analysisUnlocked?: boolean;
  clientId: string;
  createdAt: string;
}

export interface PendingOtpRecord {
  phone: string;
  countryCode: string;
  channel: 'whatsapp' | 'sms';
  codeHash: string;
  expiresAt: string;
  verified: boolean;
  verifiedAt?: string;
  attempts: number;
  clientId: string;
}

export interface StoreSchema {
  history: HistoryItem[];
  users: Record<string, UserProfile>;
  phoneAccounts: Record<string, PhoneAccountRecord>;
  pendingOtps?: Record<string, PendingOtpRecord>;
  payments: PaymentSubmission[];
  usedReferences: string[];
  tvbetHistory: TvbetRound[];
}

const DEFAULT_PREFERENCES: UserPreferences = {
  notifyLive: true,
  notifyAi: true,
  notifyNews: true,
  notifyOffers: false,
  theme: 'midnight',
  language: 'fr',
  statUnit: 'european',
};

function buildInitialHistory(): HistoryItem[] {
  const rows: HistoryItem[] = [
    { id: 'h-1', league: 'LaLiga', team1: 'Real Madrid', team2: 'Atlético Madrid', date: '12/04/2025', time: '21:00', market: 'Plus de 2.5 buts', odd: 1.85, status: 'gagne', tier: 'gratuit' },
    { id: 'h-2', league: 'Premier League', team1: 'Arsenal', team2: 'Manchester City', date: '12/04/2025', time: '17:30', market: '1N2 : Arsenal', odd: 2.10, status: 'gagne', tier: 'vip' },
    { id: 'h-3', league: 'LaLiga', team1: 'FC Barcelone', team2: 'Villarreal', date: '12/04/2025', time: '16:15', market: 'Plus de 1.5 buts', odd: 1.72, status: 'gagne', tier: 'gratuit' },
    { id: 'h-4', league: 'Serie A', team1: 'Inter Milan', team2: 'Juventus', date: '12/04/2025', time: '18:00', market: 'Les deux équipes marquent', odd: 1.95, status: 'perdu', tier: 'vip' },
    { id: 'h-5', league: 'Ligue 1', team1: 'Marseille', team2: 'Toulouse', date: '11/04/2025', time: '21:00', market: '1N2 : Marseille (DNB)', odd: 1.68, status: 'rembourse', tier: 'gratuit' },
    { id: 'h-6', league: 'Bundesliga', team1: 'Bayern Munich', team2: 'Dortmund', date: '11/04/2025', time: '18:30', market: 'Plus de 9.5 corners', odd: 1.92, status: 'gagne', tier: 'vip' },
    { id: 'h-7', league: 'Ligue 1 Mali', team1: 'Stade Malien', team2: 'Djoliba AC', date: '10/04/2025', time: '16:00', market: 'X2 : Djoliba ou nul', odd: 1.76, status: 'gagne', tier: 'gratuit' },
    { id: 'h-8', league: 'Champions League', team1: 'Paris SG', team2: 'Liverpool', date: '10/04/2025', time: '21:00', market: 'Plus de 3.5 cartons', odd: 1.88, status: 'gagne', tier: 'pro' },
    { id: 'h-9', league: 'ATP Finals', team1: 'J. Sinner', team2: 'C. Alcaraz', date: '09/04/2025', time: '14:00', market: '1 : Sinner gagne', odd: 1.78, status: 'gagne', tier: 'vip' },
    { id: 'h-10', league: 'Serie A', team1: 'AC Milan', team2: 'Napoli', date: '09/04/2025', time: '20:45', market: 'Score exact : 2-1', odd: 8.50, status: 'gagne', tier: 'pro' },
    { id: 'h-11', league: 'Premier League', team1: 'Chelsea', team2: 'Tottenham', date: '08/04/2025', time: '20:00', market: 'Deux fois non (12)', odd: 1.32, status: 'gagne', tier: 'gratuit' },
    { id: 'h-12', league: 'Ligue 1', team1: 'Lyon', team2: 'Monaco', date: '08/04/2025', time: '19:00', market: 'BTTS : Oui', odd: 1.65, status: 'gagne', tier: 'vip' },
    { id: 'h-13', league: 'FIFA 4x4', team1: 'Liverpool', team2: 'Chelsea', date: '08/04/2025', time: '15:20', market: 'Plus de 5.5 buts', odd: 1.84, status: 'gagne', tier: 'vip' },
    { id: 'h-14', league: 'NHL', team1: 'Oilers', team2: 'Panthers', date: '07/04/2025', time: '02:00', market: 'Plus de 5.5 buts', odd: 1.90, status: 'perdu', tier: 'vip' },
    { id: 'h-15', league: 'Premier League', team1: 'Aston Villa', team2: 'Newcastle', date: '07/04/2025', time: '17:30', market: 'Plus de 8.5 corners', odd: 1.74, status: 'gagne', tier: 'gratuit' },
    { id: 'h-16', league: 'Bundesliga', team1: 'Leverkusen', team2: 'RB Leipzig', date: '06/04/2025', time: '15:30', market: '1N2 : Leverkusen', odd: 1.82, status: 'gagne', tier: 'vip' },
    { id: 'h-17', league: 'Ligue 1', team1: 'Lille', team2: 'Nice', date: '06/04/2025', time: '21:00', market: 'Score exact : 1-1', odd: 6.40, status: 'perdu', tier: 'pro' },
    { id: 'h-18', league: 'LaLiga', team1: 'Sevilla', team2: 'Real Betis', date: '05/04/2025', time: '21:00', market: 'Plus de 4.5 cartons', odd: 1.79, status: 'gagne', tier: 'vip' },
    { id: 'h-19', league: 'NBA', team1: 'LA Lakers', team2: 'Boston Celtics', date: '05/04/2025', time: '02:30', market: 'Plus de 226.5 points', odd: 1.91, status: 'gagne', tier: 'gratuit' },
    { id: 'h-20', league: 'Champions Allemagne', team1: 'Bayern Munich', team2: 'Leverkusen', date: '05/04/2025', time: '13:45', market: 'Plus de 2.5 buts', odd: 1.62, status: 'gagne', tier: 'vip' },
    { id: 'h-21', league: 'Premier League', team1: 'Manchester Utd', team2: 'Brighton', date: '04/04/2025', time: '16:00', market: '1N2 : Brighton DNB', odd: 1.98, status: 'rembourse', tier: 'vip' },
    { id: 'h-22', league: 'Serie A', team1: 'AS Roma', team2: 'Lazio', date: '04/04/2025', time: '18:00', market: 'Plus de 5.5 cartons', odd: 1.95, status: 'gagne', tier: 'pro' },
    { id: 'h-23', league: 'ATP Finals', team1: 'A. Zverev', team2: 'D. Medvedev', date: '03/04/2025', time: '15:00', market: 'Plus de 22.5 jeux', odd: 1.86, status: 'perdu', tier: 'vip' },
    { id: 'h-24', league: 'Ligue 1', team1: 'Paris SG', team2: 'Lens', date: '03/04/2025', time: '21:00', market: 'But avant la mi-temps', odd: 1.66, status: 'gagne', tier: 'gratuit' },
    { id: 'h-25', league: 'FIFA 3x3', team1: 'Real Madrid', team2: 'Man City', date: '02/04/2025', time: '19:10', market: '1re période : +2.5 buts', odd: 1.89, status: 'gagne', tier: 'vip' },
    { id: 'h-26', league: 'LaLiga', team1: 'Athletic Bilbao', team2: 'Real Sociedad', date: '02/04/2025', time: '21:00', market: 'Moins de 2.5 buts', odd: 1.71, status: 'perdu', tier: 'gratuit' },
    { id: 'h-27', league: 'Premier League', team1: 'Liverpool', team2: 'Everton', date: '01/04/2025', time: '20:45', market: '1 & Plus de 1.5 buts', odd: 1.64, status: 'gagne', tier: 'vip' },
    { id: 'h-28', league: 'Bundesliga', team1: 'Eintracht Francfort', team2: 'Stuttgart', date: '01/04/2025', time: '18:30', market: 'BTTS : Oui', odd: 1.69, status: 'gagne', tier: 'gratuit' },
    { id: 'h-29', league: 'Champions League', team1: 'Bayern Munich', team2: 'Inter Milan', date: '31/03/2025', time: '21:00', market: 'Score exact : 2-1', odd: 8.20, status: 'perdu', tier: 'pro' },
    { id: 'h-30', league: 'Serie A', team1: 'Atalanta', team2: 'Bologna', date: '31/03/2025', time: '15:00', market: 'Plus de 8.5 corners', odd: 1.80, status: 'gagne', tier: 'vip' },
    { id: 'h-31', league: 'NHL', team1: 'Rangers', team2: 'Bruins', date: '30/03/2025', time: '01:00', market: '1X : Rangers ou nul', odd: 1.54, status: 'perdu', tier: 'gratuit' },
    { id: 'h-32', league: 'Ligue 1', team1: 'Rennes', team2: 'Brest', date: '30/03/2025', time: '17:00', market: '1N2 : Brest ou nul', odd: 1.77, status: 'perdu', tier: 'vip' },
  ];
  return rows;
}

function buildInitialTvbetHistory(): TvbetRound[] {
  return [
    { id: 'tv-1', game: 'Poker', roundNumber: '#PK-84920', resultLabel: 'Main Joueur 4 · Paire de Rois', winningOdd: 3.45, codeSignature: 'TVB-PK-84920', timestamp: 'Il y a 3 min' },
    { id: 'tv-2', game: 'Wheel', roundNumber: '#WH-31044', resultLabel: 'Secteur 14 · Couleur Rouge', winningOdd: 2.10, codeSignature: 'TVB-WH-31044', timestamp: 'Il y a 6 min' },
    { id: 'tv-3', game: 'Poker', roundNumber: '#PK-84919', resultLabel: 'Main Joueur 2 · Couleur', winningOdd: 6.80, codeSignature: 'TVB-PK-84919', timestamp: 'Il y a 9 min' },
    { id: 'tv-4', game: 'Wheel', roundNumber: '#WH-31043', resultLabel: 'Secteur 7 · Noir Pair', winningOdd: 3.15, codeSignature: 'TVB-WH-31043', timestamp: 'Il y a 12 min' },
  ];
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(`vektor-pin:${pin.trim()}`).digest('hex');
}

function hashOtp(phone: string, code: string): string {
  return crypto.createHash('sha256').update(`vektor-otp:${phone}:${code.trim()}`).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function normalizePhone(rawPhone: string, countryCode = '+223'): string {
  const digits = rawPhone.replace(/\D/g, '');
  const ccDigits = countryCode.replace(/\D/g, '') || '223';
  if (!digits) return '';
  if (digits.startsWith(ccDigits) && digits.length >= ccDigits.length + 6) {
    return `+${digits}`;
  }
  return `+${ccDigits}${digits}`;
}

function seedOwnerPhoneAccount(accounts: Record<string, PhoneAccountRecord>): Record<string, PhoneAccountRecord> {
  const ownerPhone = '+22396158059';
  if (!accounts[ownerPhone]) {
    accounts[ownerPhone] = {
      phone: ownerPhone,
      countryCode: '+223',
      pinHash: hashPin('9615'),
      channel: 'whatsapp',
      vipTier: 'elite',
      vipExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      analysisUnlocked: false,
      clientId: 'owner-22396158059',
      createdAt: new Date().toISOString(),
    };
  }
  return accounts;
}

export function readStore(): StoreSchema {
  if (memoryStore) {
    return memoryStore;
  }
  ensureDataDir();
  if (!fs.existsSync(STORE_FILE)) {
    const initial: StoreSchema = {
      history: buildInitialHistory(),
      users: {},
      phoneAccounts: seedOwnerPhoneAccount({}),
      pendingOtps: {},
      payments: [],
      usedReferences: [],
      tvbetHistory: buildInitialTvbetHistory(),
    };
    memoryStore = initial;
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoreSchema;
    const phoneAccounts = seedOwnerPhoneAccount(parsed.phoneAccounts ?? {});
    memoryStore = {
      history: parsed.history?.length ? parsed.history : buildInitialHistory(),
      users: parsed.users ?? {},
      phoneAccounts,
      pendingOtps: parsed.pendingOtps ?? {},
      payments: parsed.payments ?? [],
      usedReferences: parsed.usedReferences ?? [],
      tvbetHistory: parsed.tvbetHistory?.length ? parsed.tvbetHistory : buildInitialTvbetHistory(),
    };
    return memoryStore;
  } catch {
    memoryStore = {
      history: buildInitialHistory(),
      users: {},
      phoneAccounts: seedOwnerPhoneAccount({}),
      pendingOtps: {},
      payments: [],
      usedReferences: [],
      tvbetHistory: buildInitialTvbetHistory(),
    };
    return memoryStore;
  }
}

export function writeStore(store: StoreSchema): void {
  memoryStore = store;
  ensureDataDir();
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function sanitizeUserShape(raw: UserProfile & { email?: string | null; connectedWithGoogle?: boolean }): UserProfile {
  const connected = Boolean(raw.connectedWithPhone && raw.phone);
  return {
    clientId: raw.clientId,
    phone: raw.phone ?? null,
    countryCode: raw.countryCode ?? '+223',
    authChannel: raw.authChannel === 'sms' ? 'sms' : 'whatsapp',
    connectedWithPhone: connected,
    phoneVerified: Boolean(connected && raw.phoneVerified),
    analysisUnlocked: Boolean(connected && raw.phoneVerified && raw.analysisUnlocked),
    name: raw.name || 'Parieur Vektor',
    lastSync: raw.lastSync || new Date().toISOString(),
    vipTier: raw.vipTier || 'free',
    vipExpiresAt: raw.vipExpiresAt ?? null,
    preferences: { ...DEFAULT_PREFERENCES, ...(raw.preferences ?? {}) },
  };
}

export function getOrCreateUser(clientId: string): UserProfile {
  const safeId = clientId.replace(/[^a-zA-Z0-9_@.-]/g, '').slice(0, 80) || 'guest-default';
  const store = readStore();
  if (!store.users[safeId]) {
    store.users[safeId] = {
      clientId: safeId,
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
      preferences: { ...DEFAULT_PREFERENCES },
    };
    writeStore(store);
  }
  const user = sanitizeUserShape(store.users[safeId]);
  store.users[safeId] = user;

  // Check VIP expiration
  if (user.vipTier !== 'free' && user.vipExpiresAt) {
    if (new Date(user.vipExpiresAt).getTime() < Date.now()) {
      user.vipTier = 'free';
      user.vipExpiresAt = null;
      writeStore(store);
    }
  }
  return user;
}

export function updateUser(
  clientId: string,
  updater: (user: UserProfile) => UserProfile
): UserProfile {
  const safeId = clientId.replace(/[^a-zA-Z0-9_@.-]/g, '').slice(0, 80) || 'guest-default';
  const store = readStore();
  const current = sanitizeUserShape(store.users[safeId] ?? getOrCreateUser(safeId));
  const updated = sanitizeUserShape(updater(current));
  updated.lastSync = new Date().toISOString();
  store.users[safeId] = updated;
  if (updated.connectedWithPhone && updated.phone && store.phoneAccounts[updated.phone]) {
    store.phoneAccounts[updated.phone].vipTier = updated.vipTier;
    store.phoneAccounts[updated.phone].vipExpiresAt = updated.vipExpiresAt;
    store.phoneAccounts[updated.phone].channel = updated.authChannel;
    store.phoneAccounts[updated.phone].analysisUnlocked = updated.analysisUnlocked;
  }
  writeStore(store);
  return updated;
}

export function upgradeUserVip(clientId: string, tier: VipTier, days: number): UserProfile {
  return updateUser(clientId, (user) => {
    const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    return {
      ...user,
      vipTier: tier,
      vipExpiresAt: expires,
    };
  });
}

export function issuePhoneOtp(params: {
  clientId: string;
  countryCode: string;
  rawPhone: string;
  channel: 'whatsapp' | 'sms';
}):
  | {
      ok: true;
      normalizedPhone: string;
      channel: 'whatsapp' | 'sms';
      expiresInSeconds: number;
      deliveryCode?: string;
    }
  | { ok: false; error: string; status: number } {
  const normalizedPhone = normalizePhone(params.rawPhone, params.countryCode);
  if (normalizedPhone.length < 9) {
    return { ok: false, error: 'Numéro de téléphone invalide.', status: 400 };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const expiresMs = 10 * 60 * 1000;
  const expiresAt = new Date(Date.now() + expiresMs).toISOString();
  const key = `${params.clientId}:${normalizedPhone}`;

  const store = readStore();
  const pending = store.pendingOtps ?? {};
  pending[key] = {
    phone: normalizedPhone,
    countryCode: params.countryCode,
    channel: params.channel,
    codeHash: hashOtp(normalizedPhone, code),
    expiresAt,
    verified: false,
    attempts: 0,
    clientId: params.clientId,
  };
  store.pendingOtps = pending;
  writeStore(store);

  const hasExternalGateway = Boolean(
    process.env.TWILIO_ACCOUNT_SID || process.env.WHATSAPP_CLOUD_TOKEN
  );

  return {
    ok: true,
    normalizedPhone,
    channel: params.channel,
    expiresInSeconds: Math.floor(expiresMs / 1000),
    deliveryCode: hasExternalGateway ? undefined : code,
  };
}

export function verifyPhoneOtp(params: {
  clientId: string;
  countryCode: string;
  rawPhone: string;
  code: string;
}):
  | { ok: true; normalizedPhone: string; channel: 'whatsapp' | 'sms' }
  | { ok: false; error: string; status: number } {
  const normalizedPhone = normalizePhone(params.rawPhone, params.countryCode);
  if (normalizedPhone.length < 9) {
    return { ok: false, error: 'Numéro de téléphone invalide.', status: 400 };
  }
  const cleanCode = params.code.replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'Veuillez saisir les 6 chiffres du code d’accès.', status: 400 };
  }

  const key = `${params.clientId}:${normalizedPhone}`;
  const store = readStore();
  const pending = store.pendingOtps ?? {};
  const record = pending[key];

  if (!record) {
    return {
      ok: false,
      error: 'Aucun code actif pour ce numéro. Demandez un nouvel envoi par WhatsApp ou SMS.',
      status: 404,
    };
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    delete pending[key];
    store.pendingOtps = pending;
    writeStore(store);
    return {
      ok: false,
      error: 'Ce code à 6 chiffres a expiré. Cliquez sur « Renvoyer le code ».',
      status: 410,
    };
  }

  if (record.attempts >= 5) {
    delete pending[key];
    store.pendingOtps = pending;
    writeStore(store);
    return {
      ok: false,
      error: 'Trop d’essais incorrects. Veuillez demander un nouveau code à 6 chiffres.',
      status: 429,
    };
  }

  const expectedHash = hashOtp(normalizedPhone, cleanCode);
  if (!safeEqualHex(record.codeHash, expectedHash)) {
    record.attempts += 1;
    pending[key] = record;
    store.pendingOtps = pending;
    writeStore(store);
    return {
      ok: false,
      error: `Code à 6 chiffres incorrect (${5 - record.attempts} essai(s) restant(s)).`,
      status: 401,
    };
  }

  record.verified = true;
  record.verifiedAt = new Date().toISOString();
  pending[key] = record;
  store.pendingOtps = pending;
  writeStore(store);

  return {
    ok: true,
    normalizedPhone,
    channel: record.channel,
  };
}

export function registerOrConnectPhoneAccount(params: {
  clientId: string;
  mode: 'register' | 'login';
  countryCode: string;
  rawPhone: string;
  pin: string;
  channel: 'whatsapp' | 'sms';
}): { ok: true; user: UserProfile; message: string } | { ok: false; error: string; status: number } {
  const normalizedPhone = normalizePhone(params.rawPhone, params.countryCode);
  if (normalizedPhone.length < 9) {
    return { ok: false, error: 'Numéro de téléphone invalide.', status: 400 };
  }
  if (!/^\d{4}$/.test(params.pin.trim())) {
    return { ok: false, error: 'Le code d’accès doit contenir exactement 4 chiffres.', status: 400 };
  }

  const store = readStore();
  const otpKey = `${params.clientId}:${normalizedPhone}`;
  const otpRecord = store.pendingOtps?.[otpKey];
  const otpValid =
    Boolean(otpRecord?.verified) &&
    Boolean(otpRecord?.verifiedAt) &&
    Date.now() - new Date(otpRecord!.verifiedAt!).getTime() <= 30 * 60 * 1000;

  if (!otpValid) {
    return {
      ok: false,
      error: 'Veuillez d’abord valider le code à 6 chiffres envoyé par WhatsApp ou SMS (Étape 4).',
      status: 403,
    };
  }

  const existing = store.phoneAccounts[normalizedPhone];
  const pinDigest = hashPin(params.pin);

  if (params.mode === 'register') {
    if (existing) {
      if (!safeEqualHex(existing.pinHash, pinDigest)) {
        return {
          ok: false,
          error: 'Ce numéro possède déjà un compte. Utilisez « Se connecter » ou vérifiez votre code à 4 chiffres.',
          status: 409,
        };
      }
      if (store.pendingOtps) {
        delete store.pendingOtps[otpKey];
        writeStore(store);
      }
      const user = updateUser(params.clientId, (u) => ({
        ...u,
        phone: normalizedPhone,
        countryCode: params.countryCode,
        authChannel: params.channel,
        connectedWithPhone: true,
        phoneVerified: true,
        analysisUnlocked: true,
        name: normalizedPhone,
        vipTier: existing.vipTier,
        vipExpiresAt: existing.vipExpiresAt,
      }));
      return {
        ok: true,
        user,
        message: `Interface d’analyse débloquée · ${normalizedPhone} (${existing.vipTier === 'free' ? 'Gratuit' : `${existing.vipTier.toUpperCase()} · Tous Payé`}).`,
      };
    }

    const currentUser = getOrCreateUser(params.clientId);
    const carryGuestVip = !currentUser.connectedWithPhone && currentUser.vipTier !== 'free';
    const initialVipTier: VipTier = carryGuestVip ? currentUser.vipTier : 'free';
    const initialVipExpiresAt: string | null = carryGuestVip ? currentUser.vipExpiresAt : null;
    const newRecord: PhoneAccountRecord = {
      phone: normalizedPhone,
      countryCode: params.countryCode,
      pinHash: pinDigest,
      channel: params.channel,
      vipTier: initialVipTier,
      vipExpiresAt: initialVipExpiresAt,
      analysisUnlocked: true,
      clientId: params.clientId,
      createdAt: new Date().toISOString(),
    };
    const latestStore = readStore();
    latestStore.phoneAccounts[normalizedPhone] = newRecord;
    if (latestStore.pendingOtps) {
      delete latestStore.pendingOtps[otpKey];
    }
    writeStore(latestStore);

    const user = updateUser(params.clientId, (u) => ({
      ...u,
      phone: normalizedPhone,
      countryCode: params.countryCode,
      authChannel: params.channel,
      connectedWithPhone: true,
      phoneVerified: true,
      analysisUnlocked: true,
      name: normalizedPhone,
      vipTier: initialVipTier,
      vipExpiresAt: initialVipExpiresAt,
    }));

    return {
      ok: true,
      user,
      message: `Compte créé et interface d’analyse débloquée pour ${normalizedPhone} (${params.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}).`,
    };
  }

  // mode === 'login'
  if (!existing) {
    return {
      ok: false,
      error: 'Aucun compte trouvé pour ce numéro. Sélectionnez « Créer un compte ».',
      status: 404,
    };
  }
  if (!safeEqualHex(existing.pinHash, pinDigest)) {
    return {
      ok: false,
      error: 'Code d’accès à 4 chiffres incorrect.',
      status: 401,
    };
  }

  if (store.pendingOtps) {
    delete store.pendingOtps[otpKey];
    writeStore(store);
  }

  const user = updateUser(params.clientId, (u) => {
    const keepHigherTier =
      u.vipTier !== 'free' && existing.vipTier === 'free' ? u.vipTier : existing.vipTier;
    const keepExpires =
      u.vipTier !== 'free' && existing.vipTier === 'free' ? u.vipExpiresAt : existing.vipExpiresAt;
    return {
      ...u,
      phone: normalizedPhone,
      countryCode: params.countryCode || existing.countryCode,
      authChannel: params.channel,
      connectedWithPhone: true,
      phoneVerified: true,
      analysisUnlocked: true,
      name: normalizedPhone,
      vipTier: keepHigherTier,
      vipExpiresAt: keepExpires,
    };
  });

  return {
    ok: true,
    user,
    message: `Interface d’analyse débloquée · ${normalizedPhone}${user.vipTier !== 'free' ? ` · ${user.vipTier.toUpperCase()} (Tous Payé)` : ''}.`,
  };
}

export function saveSnapshot1xBet(rawPayload: unknown): void {
  try {
    ensureDataDir();
    const target = path.resolve(DATA_DIR, 'live_1xbet.json');
    if (!target.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(target, JSON.stringify(rawPayload, null, 2), 'utf-8');
  } catch {
    // Non-fatal snapshot error
  }
}
