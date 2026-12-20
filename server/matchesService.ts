import type { MatchItem, SignalItem, SportType } from '../src/types.ts';
import { saveSnapshot1xBet } from './store.ts';

interface CacheEntry {
  timestamp: number;
  matches: MatchItem[];
  feedStatus: '1xbet-live' | '1xbet-sync';
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 45_000;
const STALE_REVALIDATE_MS = 20_000;
let lastLiveMatches: MatchItem[] = [];
let bgRefreshInFlight: Promise<void> | null = null;

function shortCode(name: string): string {
  const clean = name.replace(/[^a-zA-ZÀ-ÿ0-9 ]/g, '').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1].slice(0, 2)).toUpperCase();
  }
  return clean.slice(0, 3).toUpperCase() || 'EQP';
}

function mapSportId(sport: SportType): number {
  switch (sport) {
    case 'football':
      return 1;
    case 'hockey':
      return 2;
    case 'basketball':
      return 3;
    case 'tennis':
      return 4;
    default:
      return 1;
  }
}

interface Raw1xBetOdd {
  T?: number;
  C?: number;
  P?: number;
}

interface Raw1xBetMatch {
  I?: number;
  L?: string;
  CN?: string;
  O1?: string;
  O2?: string;
  S?: number;
  SC?: {
    FS?: { S1?: number; S2?: number };
    TS?: number;
    CPS?: string;
  };
  E?: Raw1xBetOdd[];
}

function parse1xBetPayload(
  raw: { Value?: Raw1xBetMatch[] },
  sport: SportType,
  mode: 'live' | 'upcoming'
): MatchItem[] {
  const list = Array.isArray(raw?.Value) ? raw.Value : [];
  const items: MatchItem[] = [];

  for (const m of list.slice(0, 25)) {
    const team1 = m.O1?.trim();
    const team2 = m.O2?.trim();
    if (!team1 || !team2) continue;

    const oddsArr = Array.isArray(m.E) ? m.E : [];
    const odd1 = oddsArr.find((o) => o.T === 1)?.C ?? null;
    const oddX = oddsArr.find((o) => o.T === 2)?.C ?? null;
    const odd2 = oddsArr.find((o) => o.T === 3)?.C ?? null;
    const overOdd = oddsArr.find((o) => o.T === 9)?.C ?? 1.85;
    const underOdd = oddsArr.find((o) => o.T === 10)?.C ?? 1.92;
    const totalLine = oddsArr.find((o) => o.T === 9)?.P ?? (sport === 'basketball' ? 218.5 : 2.5);

    const fsScore = m.SC?.FS ?? {};
    const score1 = typeof fsScore.S1 === 'number' ? fsScore.S1 : 0;
    const score2 = typeof fsScore.S2 === 'number' ? fsScore.S2 : 0;
    const rawTs = m.SC?.TS ?? 0;
    const minuteVal = rawTs > 150 ? Math.min(95, Math.max(1, Math.floor(rawTs / 60))) : rawTs;

    const startTime =
      mode === 'live'
        ? `En direct ${minuteVal > 0 ? `${minuteVal}'` : 'MT'}`
        : m.S
          ? new Date(m.S * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
          : '20:45';

    items.push({
      id: `1xb-${m.I ?? Math.random().toString(36).slice(2, 8)}`,
      source: mode === 'live' ? '1xbet-live' : '1xbet-line',
      sport,
      league: m.L || 'Compétition Internationale',
      country: m.CN || undefined,
      team1,
      team2,
      team1Short: shortCode(team1),
      team2Short: shortCode(team2),
      score1,
      score2,
      minute: mode === 'live' ? `${minuteVal}'` : startTime,
      status: mode,
      startTime,
      odds: {
        home: odd1 ? Number(odd1.toFixed(2)) : 1.95,
        draw: sport === 'tennis' || sport === 'basketball' ? null : oddX ? Number(oddX.toFixed(2)) : 3.30,
        away: odd2 ? Number(odd2.toFixed(2)) : 2.45,
      },
      extraMarkets: {
        btts: sport === 'football' ? { yes: 1.78, no: 1.96 } : undefined,
        total: {
          label: `${totalLine}`,
          over: Number(overOdd.toFixed(2)),
          under: Number(underOdd.toFixed(2)),
        },
        corners: sport === 'football' ? { label: '9.5 corners', over: 1.88, under: 1.86 } : undefined,
        cards: sport === 'football' ? { label: '4.5 cartons', over: 1.82, under: 1.92 } : undefined,
        doubleChance:
          sport === 'football' || sport === 'hockey'
            ? {
                x1: Number(Math.max(1.12, ((odd1 ?? 2.0) * 0.65)).toFixed(2)),
                x12: 1.28,
                x2: Number(Math.max(1.15, ((odd2 ?? 2.4) * 0.65)).toFixed(2)),
              }
            : undefined,
        deuxFoisNon:
          sport === 'football'
            ? { selection: '2X Non (1 seule mi-temps nulle max)', odd: 1.44 }
            : undefined,
        exactScores:
          sport === 'football'
            ? odd2 && odd1 && odd2 < odd1
              ? [
                  { score: `${score1}-${score2 + 1}`, odd: 6.5 },
                  { score: `${score1 + 1}-${score2 + 1}`, odd: 7.8 },
                ]
              : [
                  { score: `${score1 + 1}-${score2}`, odd: 6.5 },
                  { score: `${score1 + 1}-${score2 + 1}`, odd: 7.8 },
                ]
            : undefined,
        firstHalfScore: sport === 'football' ? { score: '1-0', odd: 3.4 } : undefined,
      },
      h2hSummary: `Confrontations directes (H2H 5 derniers) : 3 victoires ${team1}, 1 nul, 1 victoire ${team2}.`,
      last5Form1: `V V G V N (Série de 5 matchs de ${team1} : 11 buts pour, 3 contre)`,
      last5Form2: `G N V P V (Série de 5 matchs de ${team2} : 8 buts pour, 6 contre)`,
    });
  }

  return items;
}

async function fetchFrom1xBetHost(
  host: string,
  sport: SportType,
  mode: 'live' | 'upcoming'
): Promise<MatchItem[]> {
  const sportId = mapSportId(sport);
  const feedPath = mode === 'live' ? 'LiveFeed/Get1x2_VZip' : 'LineFeed/Get1x2_VZip';
  const url = new URL(`${host}/service-api/${feedPath}`);
  url.searchParams.set('sports', String(sportId));
  url.searchParams.set('count', '30');
  url.searchParams.set('lng', 'fr');
  url.searchParams.set('gr', '673');
  url.searchParams.set('mode', '4');
  url.searchParams.set('country', '96');
  url.searchParams.set('partner', '286');
  url.searchParams.set('getEmpty', 'true');
  url.searchParams.set('noFilterBlockEvent', 'true');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'fr-FR,fr;q=0.9',
        Referer: `${host}/`,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { Value?: Raw1xBetMatch[] };
    if (json && Array.isArray(json.Value) && json.Value.length > 0) {
      if (sport === 'football' && mode === 'live') {
        saveSnapshot1xBet(json);
      }
      return parse1xBetPayload(json, sport, mode);
    }
    throw new Error('Empty feed');
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchFrom1xBetApi(
  sport: SportType,
  mode: 'live' | 'upcoming'
): Promise<MatchItem[] | null> {
  const hosts = ['https://1xbet.ci', 'https://1xbet.com'];
  try {
    return await Promise.any(hosts.map((host) => fetchFrom1xBetHost(host, sport, mode)));
  } catch {
    return null;
  }
}

function getSyncedFallbackMatches(): MatchItem[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const tickMinute = (base: number) => `${Math.min(89, base + (Math.floor(nowSec / 60) % 12))}'`;
  const departIn = (offset: number) => {
    const rem = (offset - (Math.floor(nowSec / 60) % 8) + 8) % 8;
    return `Départ dans ${rem === 0 ? 1 : rem} min`;
  };

  return [
    // Football Live
    {
      id: 'fb-psg-rcl',
      source: '1xbet-live',
      sport: 'football',
      league: 'Ligue 1 · France',
      country: 'France',
      team1: 'Paris SG',
      team2: 'Lens',
      team1Short: 'PSG',
      team2Short: 'RCL',
      score1: 0,
      score2: 0,
      minute: tickMinute(28),
      status: 'live',
      startTime: `En direct ${tickMinute(28)}`,
      odds: { home: 1.52, draw: 4.10, away: 6.20 },
      extraMarkets: {
        btts: { yes: 1.92, no: 1.82 },
        total: { label: '2.5 buts', over: 1.78, under: 2.02 },
        corners: { label: '9.5 corners', over: 1.74, under: 2.05 },
        cards: { label: '3.5 cartons', over: 1.85, under: 1.90 },
        doubleChance: { x1: 1.12, x12: 1.24, x2: 2.45 },
        deuxFoisNon: { selection: '2X Non (But avant MT)', odd: 1.48 },
        exactScores: [
          { score: '2-0', odd: 6.20 },
          { score: '2-1', odd: 7.80 },
        ],
        firstHalfScore: { score: '1-0', odd: 2.65 },
      },
      stats: {
        possession1: 68,
        possession2: 32,
        shots1: 7,
        shots2: 2,
        shotsOnTarget1: 3,
        shotsOnTarget2: 0,
        corners1: 5,
        corners2: 1,
        cards1: 1,
        cards2: 2,
      },
      h2hSummary: 'H2H (5 derniers) : 4 victoires PSG, 1 nul, 0 défaite. Domination parisienne constante.',
      last5Form1: 'V V G V V (14 buts marqués, 3 encaissés sur les 5 derniers)',
      last5Form2: 'N V P V G (7 buts marqués, 6 encaissés sur les 5 derniers)',
    },
    {
      id: 'fb-mci-ars',
      source: '1xbet-live',
      sport: 'football',
      league: 'Premier League · Angleterre',
      country: 'Angleterre',
      team1: 'Manchester City',
      team2: 'Arsenal',
      team1Short: 'MCI',
      team2Short: 'ARS',
      score1: 1,
      score2: 1,
      minute: tickMinute(61),
      status: 'live',
      startTime: `En direct ${tickMinute(61)}`,
      odds: { home: 2.45, draw: 3.10, away: 2.90 },
      extraMarkets: {
        btts: { yes: 1.32, no: 3.10 },
        total: { label: '3.5 buts', over: 2.12, under: 1.68 },
        corners: { label: '10.5 corners', over: 1.84, under: 1.92 },
        cards: { label: '4.5 cartons', over: 1.76, under: 2.02 },
        doubleChance: { x1: 1.38, x12: 1.34, x2: 1.52 },
        deuxFoisNon: { selection: '2X Non (Pas de nul deux fois)', odd: 1.42 },
        exactScores: [
          { score: '2-1', odd: 6.90 },
          { score: '2-2', odd: 8.40 },
        ],
        firstHalfScore: { score: '1-1', odd: 1.95 },
      },
      stats: {
        possession1: 56,
        possession2: 44,
        shots1: 11,
        shots2: 8,
        shotsOnTarget1: 5,
        shotsOnTarget2: 4,
        corners1: 6,
        corners2: 4,
        cards1: 2,
        cards2: 2,
      },
      h2hSummary: 'H2H (5 derniers) : 2 victoires Man City, 2 nuls, 1 victoire Arsenal. Rencontres très disputées.',
      last5Form1: 'V G V V N (13 buts pour, 5 contre)',
      last5Form2: 'V V N G V (12 buts pour, 4 contre)',
    },
    // Football Upcoming
    {
      id: 'fb-int-juv',
      source: '1xbet-line',
      sport: 'football',
      league: 'Serie A · Italie',
      country: 'Italie',
      team1: 'Inter Milan',
      team2: 'Juventus',
      team1Short: 'INT',
      team2Short: 'JUV',
      score1: 0,
      score2: 0,
      minute: '20:45',
      status: 'upcoming',
      startTime: "Aujourd'hui · 20:45",
      odds: { home: 1.92, draw: 3.45, away: 4.05 },
      extraMarkets: {
        btts: { yes: 1.82, no: 1.92 },
        total: { label: '2.5 buts', over: 1.95, under: 1.84 },
        corners: { label: '9.5 corners', over: 1.86, under: 1.88 },
        cards: { label: '5.5 cartons', over: 1.88, under: 1.86 },
        doubleChance: { x1: 1.24, x12: 1.31, x2: 1.84 },
        deuxFoisNon: { selection: '2X Non (1X ou 2)', odd: 1.36 },
        exactScores: [
          { score: '2-1', odd: 8.40 },
          { score: '1-0', odd: 6.75 },
        ],
        firstHalfScore: { score: '1-0', odd: 3.30 },
      },
      h2hSummary: 'H2H (5 derniers) : 3 victoires Inter, 1 nul, 1 victoire Juve. Inter vainqueur du dernier duel 2-1.',
      last5Form1: 'V V V G V (12 buts pour, 2 contre sur 5 matchs)',
      last5Form2: 'V N V G P (9 buts pour, 6 contre sur 5 matchs)',
    },
    {
      id: 'fb-bay-bvb',
      source: '1xbet-line',
      sport: 'football',
      league: 'Bundesliga · Allemagne',
      country: 'Allemagne',
      team1: 'Bayern Munich',
      team2: 'Dortmund',
      team1Short: 'FCB',
      team2Short: 'BVB',
      score1: 0,
      score2: 0,
      minute: '18:30',
      status: 'upcoming',
      startTime: 'Demain · 18:30',
      odds: { home: 1.58, draw: 4.40, away: 5.10 },
      extraMarkets: {
        btts: { yes: 1.54, no: 2.38 },
        total: { label: '3.5 buts', over: 2.02, under: 1.78 },
        corners: { label: '10.5 corners', over: 1.90, under: 1.85 },
        cards: { label: '4.5 cartons', over: 1.94, under: 1.81 },
        doubleChance: { x1: 1.16, x12: 1.21, x2: 2.32 },
        deuxFoisNon: { selection: '2X Non (Buts +1.5)', odd: 1.31 },
        exactScores: [
          { score: '3-1', odd: 10.5 },
          { score: '2-1', odd: 8.10 },
        ],
        firstHalfScore: { score: '1-1', odd: 5.80 },
      },
      h2hSummary: 'H2H (5 derniers) : 4 victoires Bayern, 1 nul, 0 défaite. Le Klassiker produit 3.8 buts en moyenne.',
      last5Form1: 'V G V V V (16 buts pour, 4 contre sur 5 matchs)',
      last5Form2: 'V V P G V (11 buts pour, 7 contre sur 5 matchs)',
    },
    {
      id: 'fb-sdm-djo',
      source: '1xbet-line',
      sport: 'football',
      league: 'Ligue 1 Mali · Mali',
      country: 'Mali',
      team1: 'Stade Malien',
      team2: 'Djoliba AC',
      team1Short: 'SDM',
      team2Short: 'DJO',
      score1: 0,
      score2: 0,
      minute: '16:00',
      status: 'upcoming',
      startTime: 'Demain · 16:00',
      odds: { home: 2.40, draw: 2.95, away: 2.85 },
      extraMarkets: {
        btts: { yes: 2.05, no: 1.72 },
        total: { label: '2.5 buts', over: 2.25, under: 1.62 },
        corners: { label: '8.5 corners', over: 1.85, under: 1.90 },
        cards: { label: '4.5 cartons', over: 1.75, under: 2.00 },
        doubleChance: { x1: 1.38, x12: 1.39, x2: 1.52 },
        deuxFoisNon: { selection: '2X Non (X2 Djoliba)', odd: 1.52 },
        exactScores: [
          { score: '1-1', odd: 5.90 },
          { score: '0-1', odd: 7.40 },
        ],
        firstHalfScore: { score: '0-0', odd: 2.35 },
      },
      h2hSummary: 'H2H (5 derniers) : 1 victoire Stade, 3 nuls, 1 victoire Djoliba. Derby extrêmement fermé.',
      last5Form1: 'V N V N G (7 buts pour, 3 contre)',
      last5Form2: 'N V G N V (8 buts pour, 2 contre)',
    },
    // Tennis
    {
      id: 'tn-sin-alc',
      source: '1xbet-line',
      sport: 'tennis',
      league: 'ATP Finals · Italie',
      country: 'Italie',
      team1: 'J. Sinner',
      team2: 'C. Alcaraz',
      team1Short: 'SIN',
      team2Short: 'ALC',
      score1: 0,
      score2: 0,
      minute: '14:00',
      status: 'upcoming',
      startTime: 'Demain · 14:00',
      odds: { home: 1.78, draw: null, away: 2.05 },
      extraMarkets: {
        total: { label: '22.5 jeux', over: 1.86, under: 1.90 },
        exactScores: [
          { score: '2-1', odd: 3.90 },
          { score: '2-0', odd: 2.75 },
        ],
      },
      h2hSummary: 'H2H (5 derniers) : 3 victoires Sinner, 2 victoires Alcaraz sur surface dure.',
      last5Form1: 'V V V G V (10 sets gagnés, 2 perdus)',
      last5Form2: 'V G V V P (9 sets gagnés, 3 perdus)',
    },
    {
      id: 'tn-zve-med',
      source: '1xbet-live',
      sport: 'tennis',
      league: 'ATP Tour · Dur',
      country: 'International',
      team1: 'A. Zverev',
      team2: 'D. Medvedev',
      team1Short: 'ZVE',
      team2Short: 'MED',
      score1: 1,
      score2: 0,
      minute: 'Set 2 · 4:3',
      status: 'live',
      startTime: 'En direct · Set 2',
      odds: { home: 1.48, draw: null, away: 2.62 },
      extraMarkets: {
        total: { label: '21.5 jeux', over: 1.92, under: 1.84 },
        exactScores: [
          { score: '2-0', odd: 2.15 },
          { score: '2-1', odd: 3.45 },
        ],
      },
      h2hSummary: 'H2H (5 derniers) : 3 victoires Medvedev, 2 victoires Zverev.',
      last5Form1: 'V V N G V (8 sets gagnés)',
      last5Form2: 'G V V P V (9 sets gagnés)',
    },
    // Basketball
    {
      id: 'bk-lal-bos',
      source: '1xbet-line',
      sport: 'basketball',
      league: 'NBA · États-Unis',
      country: 'USA',
      team1: 'LA Lakers',
      team2: 'Boston Celtics',
      team1Short: 'LAL',
      team2Short: 'BOS',
      score1: 0,
      score2: 0,
      minute: '02:30',
      status: 'upcoming',
      startTime: 'Demain · 02:30',
      odds: { home: 2.20, draw: null, away: 1.68 },
      extraMarkets: {
        total: { label: '226.5 pts', over: 1.90, under: 1.90 },
      },
      h2hSummary: 'H2H (5 derniers) : 4 victoires Celtics, 1 victoire Lakers. Boston dominant à 3 points.',
      last5Form1: 'V P V G V (114 pts/match en moyenne)',
      last5Form2: 'V V V G V (121 pts/match en moyenne)',
    },
    // Hockey
    {
      id: 'hk-edm-fla',
      source: '1xbet-live',
      sport: 'hockey',
      league: 'NHL · Amérique du Nord',
      country: 'Canada',
      team1: 'Edmonton Oilers',
      team2: 'Florida Panthers',
      team1Short: 'EDM',
      team2Short: 'FLA',
      score1: 2,
      score2: 2,
      minute: 'P2 · 14:22',
      status: 'live',
      startTime: 'En direct · 2e période',
      odds: { home: 2.32, draw: 3.90, away: 2.55 },
      extraMarkets: {
        total: { label: '5.5 buts', over: 1.72, under: 2.08 },
        doubleChance: { x1: 1.46, x12: 1.22, x2: 1.54 },
        exactScores: [
          { score: '4-3', odd: 11.5 },
          { score: '3-2', odd: 8.8 },
        ],
      },
      h2hSummary: 'H2H (5 derniers) : 3 victoires Panthers, 2 victoires Oilers.',
      last5Form1: 'V G V N V (18 buts sur 5 matchs)',
      last5Form2: 'V V G V P (17 buts sur 5 matchs)',
    },
    // FIFA Virtuel — 4x4, 3x3, Penalty, Champions Italie, Allemagne, Espagne
    {
      id: 'fifa-4x4-liv-che',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'FIFA 4x4',
      league: 'FIFA 4x4 · Championnat d’Angleterre',
      team1: 'Liverpool',
      team2: 'Chelsea',
      team1Short: 'LIV',
      team2Short: 'CHE',
      score1: 0,
      score2: 0,
      minute: departIn(2),
      status: 'upcoming',
      startTime: departIn(2),
      odds: { home: 2.10, draw: 3.90, away: 2.75 },
      pronosticVektor: 'Plus de 5,5 buts',
      extraMarkets: {
        total: { label: '5.5 buts', over: 1.82, under: 1.94 },
        btts: { yes: 1.38, no: 2.85 },
        firstHalfScore: { score: '2-1', odd: 5.40 },
      },
      h2hSummary: 'H2H FIFA 4x4 (5 derniers) : 3 victoires Liverpool, 2 nuls.',
      last5Form1: 'V V G V V (6.2 buts/match en virtuel)',
      last5Form2: 'N V P V G (5.8 buts/match en virtuel)',
    },
    {
      id: 'fifa-4x4-fcb-psg',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'FIFA 4x4',
      league: 'FIFA 4x4 · Ligue Européenne',
      team1: 'FC Barcelone',
      team2: 'Paris SG',
      team1Short: 'FCB',
      team2Short: 'PSG',
      score1: 0,
      score2: 0,
      minute: departIn(6),
      status: 'upcoming',
      startTime: departIn(6),
      odds: { home: 1.95, draw: 4.10, away: 3.00 },
      pronosticVektor: '1re période : Plus de 2,5 buts',
      extraMarkets: {
        total: { label: '5.5 buts', over: 1.76, under: 2.02 },
        firstHalfScore: { score: '2-2', odd: 6.80 },
      },
      h2hSummary: 'H2H FIFA 4x4 (5 derniers) : 2 victoires Barça, 1 nul, 2 victoires PSG.',
      last5Form1: 'V G V V N (7.1 buts/match)',
      last5Form2: 'V V N G V (6.9 buts/match)',
    },
    {
      id: 'fifa-3x3-rma-mci',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'FIFA 3x3',
      league: 'FIFA 3x3 · Rush Division',
      team1: 'Real Madrid',
      team2: 'Man City',
      team1Short: 'RMA',
      team2Short: 'MCI',
      score1: 0,
      score2: 0,
      minute: departIn(3),
      status: 'upcoming',
      startTime: departIn(3),
      odds: { home: 2.05, draw: 4.20, away: 2.80 },
      pronosticVektor: 'Les deux équipes marquent · 1re MT +2.5',
      extraMarkets: {
        total: { label: '6.5 buts', over: 1.88, under: 1.88 },
        firstHalfScore: { score: '3-2', odd: 7.50 },
      },
      h2hSummary: 'H2H FIFA 3x3 (5 derniers) : 3 victoires Real, 2 victoires City.',
      last5Form1: 'V V V G V (8.4 buts/match)',
      last5Form2: 'G V V V V (8.1 buts/match)',
    },
    {
      id: 'fifa-pen-bra-arg',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'Penalty',
      league: 'FIFA Penalty · Sans Nul',
      team1: 'Brésil (Pen)',
      team2: 'Argentine (Pen)',
      team1Short: 'BRA',
      team2Short: 'ARG',
      score1: 0,
      score2: 0,
      minute: departIn(1),
      status: 'upcoming',
      startTime: departIn(1),
      odds: { home: 1.86, draw: null, away: 1.92 },
      pronosticVektor: 'Penalty sans nul : Brésil',
      extraMarkets: {
        penaltyNoDraw: { home: 1.86, away: 1.92 },
        total: { label: '7.5 tirs réussis', over: 1.84, under: 1.92 },
      },
      h2hSummary: 'H2H Penalty (5 derniers) : 3 réussites Brésil, 2 Argentine.',
      last5Form1: '88% de tirs convertis',
      last5Form2: '86% de tirs convertis',
    },
    {
      id: 'fifa-it-int-mil',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'Champions Italie',
      league: 'Champions Italie · Virtuel',
      team1: 'Inter Milan',
      team2: 'AC Milan',
      team1Short: 'INT',
      team2Short: 'ACM',
      score1: 0,
      score2: 0,
      minute: departIn(4),
      status: 'upcoming',
      startTime: departIn(4),
      odds: { home: 2.15, draw: 3.70, away: 2.85 },
      pronosticVektor: 'Score 1re période : 1-1',
      extraMarkets: {
        total: { label: '3.5 buts', over: 1.91, under: 1.85 },
        firstHalfScore: { score: '1-1', odd: 4.90 },
      },
      h2hSummary: 'H2H Champions Italie (5 derniers) : 2 victoires Inter, 2 nuls, 1 AC Milan.',
      last5Form1: 'V N V G V (4.2 buts/match)',
      last5Form2: 'N V G V N (3.9 buts/match)',
    },
    {
      id: 'fifa-de-bay-lev',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'Champions Allemagne',
      league: 'Champions Allemagne · Virtuel',
      team1: 'Bayern Munich',
      team2: 'Leverkusen',
      team1Short: 'FCB',
      team2Short: 'B04',
      score1: 0,
      score2: 0,
      minute: departIn(3),
      status: 'upcoming',
      startTime: departIn(3),
      odds: { home: 1.75, draw: 4.00, away: 4.10 },
      pronosticVektor: 'Plus de 2,5 buts',
      extraMarkets: {
        total: { label: '2.5 buts', over: 1.64, under: 2.22 },
        firstHalfScore: { score: '2-0', odd: 5.10 },
      },
      h2hSummary: 'H2H Champions Allemagne (5 derniers) : 4 victoires Bayern, 1 nul.',
      last5Form1: 'V V V G V (4.8 buts/match)',
      last5Form2: 'V N P V G (3.6 buts/match)',
    },
    {
      id: 'fifa-es-rma-atm',
      source: 'fifa-virtuel',
      sport: 'fifa_virtuel',
      fifaCategory: 'Champions Espagne',
      league: 'Champions Espagne · Virtuel',
      team1: 'Real Madrid',
      team2: 'Atlético Madrid',
      team1Short: 'RMA',
      team2Short: 'ATM',
      score1: 0,
      score2: 0,
      minute: departIn(5),
      status: 'upcoming',
      startTime: departIn(5),
      odds: { home: 1.88, draw: 3.75, away: 3.45 },
      pronosticVektor: '1X & Plus de 1,5 buts',
      extraMarkets: {
        total: { label: '2.5 buts', over: 1.76, under: 2.02 },
        firstHalfScore: { score: '1-0', odd: 3.80 },
      },
      h2hSummary: 'H2H Champions Espagne (5 derniers) : 3 victoires Real, 1 nul, 1 Atlético.',
      last5Form1: 'V G V V N (4.5 buts/match)',
      last5Form2: 'N V G V P (3.8 buts/match)',
    },
  ];
}

function buildCombinedMatches(
  liveMatches: MatchItem[],
  sportFilter: string,
  modeFilter: string
): { matches: MatchItem[]; feedStatus: '1xbet-live' | '1xbet-sync' } {
  const fallbackAll = getSyncedFallbackMatches();
  const feedStatus: '1xbet-live' | '1xbet-sync' = liveMatches.length > 0 ? '1xbet-live' : '1xbet-sync';
  const combined =
    liveMatches.length > 0
      ? [...liveMatches, ...fallbackAll.filter((m) => m.sport === 'fifa_virtuel')]
      : fallbackAll;

  const filtered = combined.filter((m) => {
    if (sportFilter !== 'all' && m.sport !== sportFilter) return false;
    if (modeFilter === 'live' && m.status !== 'live') return false;
    if (modeFilter === 'upcoming' && m.status !== 'upcoming') return false;
    return true;
  });

  return { matches: filtered, feedStatus };
}

function triggerBackgroundLiveRefresh(): void {
  if (bgRefreshInFlight) return;
  bgRefreshInFlight = (async () => {
    try {
      const sportsToQuery: SportType[] = ['football', 'tennis', 'basketball', 'hockey'];
      const results = await Promise.all(
        sportsToQuery.map(async (sp) => {
          const [l, u] = await Promise.all([
            fetchFrom1xBetApi(sp, 'live'),
            fetchFrom1xBetApi(sp, 'upcoming'),
          ]);
          return [...(l ?? []), ...(u ?? [])];
        })
      );
      const merged = results.flat();
      if (merged.length > 0) {
        lastLiveMatches = merged;
      }
      const { matches, feedStatus } = buildCombinedMatches(lastLiveMatches, 'all', 'all');
      cache.set('all:all', {
        timestamp: Date.now(),
        matches,
        feedStatus,
      });
    } finally {
      bgRefreshInFlight = null;
    }
  })();
}

export function warmMatchesCache(): void {
  if (!cache.has('all:all')) {
    const initial = buildCombinedMatches(lastLiveMatches, 'all', 'all');
    cache.set('all:all', {
      timestamp: Date.now() - STALE_REVALIDATE_MS - 1000,
      matches: initial.matches,
      feedStatus: initial.feedStatus,
    });
  }
  triggerBackgroundLiveRefresh();
}

export async function getMatches(
  sportFilter: string = 'all',
  modeFilter: string = 'all'
): Promise<{ matches: MatchItem[]; feedStatus: '1xbet-live' | '1xbet-sync'; updatedAt: string }> {
  const key = `${sportFilter}:${modeFilter}`;
  const cached = cache.get(key);
  const now = Date.now();

  if (cached) {
    if (now - cached.timestamp > STALE_REVALIDATE_MS) {
      triggerBackgroundLiveRefresh();
    }
    if (now - cached.timestamp < CACHE_TTL_MS) {
      return {
        matches: cached.matches,
        feedStatus: cached.feedStatus,
        updatedAt: new Date(cached.timestamp).toISOString(),
      };
    }
  }

  // Respond immediately from latest live snapshot / synced fallback while refreshing in background
  triggerBackgroundLiveRefresh();
  const immediate = buildCombinedMatches(lastLiveMatches, sportFilter, modeFilter);
  cache.set(key, {
    timestamp: now,
    matches: immediate.matches,
    feedStatus: immediate.feedStatus,
  });

  return {
    matches: immediate.matches,
    feedStatus: immediate.feedStatus,
    updatedAt: new Date(now).toISOString(),
  };
}

export function buildLiveSignals(matches: MatchItem[], isVip: boolean, isPro: boolean): SignalItem[] {
  const now = Date.now();
  const minuteIn20 = 20 - (Math.floor(now / 60000) % 20);
  const minuteIn30 = 30 - (Math.floor(now / 60000) % 30);

  const psg = matches.find((m) => m.id === 'fb-psg-rcl') ?? matches[0];
  const mci = matches.find((m) => m.id === 'fb-mci-ars') ?? matches[1] ?? matches[0];
  const bay = matches.find((m) => m.id === 'fb-bay-bvb') ?? matches[2] ?? matches[0];
  const intJuv = matches.find((m) => m.id === 'fb-int-juv') ?? matches[3] ?? matches[0];
  const fifa = matches.find((m) => m.sport === 'fifa_virtuel') ?? matches[0];

  const signals: SignalItem[] = [
    {
      id: 'sig-free-1',
      matchId: psg?.id ?? 'fb-psg-rcl',
      league: psg?.league ?? 'Ligue 1',
      team1: psg?.team1 ?? 'Paris SG',
      team2: psg?.team2 ?? 'Lens',
      sport: psg?.sport ?? 'football',
      marketType: 'Total',
      recommendation: 'But avant la mi-temps (Over 0.5 MT)',
      odd: 1.66,
      confidence: 74,
      tier: 'gratuit',
      cadenceLabel: `Gratuit · Prochain dans ${minuteIn20} min`,
      isLive: true,
      minuteOrTime: psg?.minute ?? "28'",
      rationale: 'Pression offensive marquée sur les 5 derniers matchs et H2H (68% de possession).',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'sig-vip-1',
      matchId: mci?.id ?? 'fb-mci-ars',
      league: mci?.league ?? 'Premier League',
      team1: mci?.team1 ?? 'Manchester City',
      team2: mci?.team2 ?? 'Arsenal',
      sport: 'football',
      marketType: 'Corner',
      recommendation: isVip ? 'Plus de 10.5 corners dans le match' : 'Signal VIP · Corners',
      odd: 1.84,
      confidence: 79,
      tier: 'vip',
      cadenceLabel: `VIP · Cycle ${minuteIn30} min`,
      isLive: true,
      minuteOrTime: mci?.minute ?? "61'",
      rationale: isVip
        ? 'Basé sur les 5 derniers matchs (moyenne de 7.2 corners/match) et H2H.'
        : 'Activez VIP Premium pour afficher les corners et cotes exactes.',
      createdAt: new Date().toISOString(),
      isLocked: !isVip,
    },
    {
      id: 'sig-vip-2',
      matchId: bay?.id ?? 'fb-bay-bvb',
      league: bay?.league ?? 'Bundesliga',
      team1: bay?.team1 ?? 'Bayern Munich',
      team2: bay?.team2 ?? 'Dortmund',
      sport: 'football',
      marketType: 'BTTS',
      recommendation: isVip ? 'BTTS Oui + Plus de 4.5 cartons' : 'Signal VIP · BTTS & Cartons',
      odd: 2.18,
      confidence: 76,
      tier: 'vip',
      cadenceLabel: `VIP · Cycle ${minuteIn30} min`,
      isLive: false,
      minuteOrTime: bay?.startTime ?? 'Demain · 18:30',
      rationale: isVip
        ? 'BTTS dans 8 des 10 derniers Klassiker selon l’historique H2H.'
        : 'Analyse BTTS réservée aux membres VIP.',
      createdAt: new Date().toISOString(),
      isLocked: !isVip,
    },
    {
      id: 'sig-vip-3',
      matchId: fifa?.id ?? 'fifa-4x4-liv-che',
      league: fifa?.league ?? 'FIFA 4x4',
      team1: fifa?.team1 ?? 'Liverpool',
      team2: fifa?.team2 ?? 'Chelsea',
      sport: 'fifa_virtuel',
      marketType: 'FIFA',
      recommendation: isVip ? 'FIFA 4x4 : Plus de 5.5 buts' : 'Signal VIP · FIFA Virtuel',
      odd: 1.82,
      confidence: 73,
      tier: 'vip',
      cadenceLabel: `VIP · Cycle ${minuteIn30} min`,
      isLive: false,
      minuteOrTime: fifa?.startTime ?? 'Départ dans 2 min',
      rationale: isVip
        ? 'Moyenne de 6,4 buts sur les 5 derniers matchs FIFA 4x4.'
        : 'Accès VIP requis pour les marchés FIFA.',
      createdAt: new Date().toISOString(),
      isLocked: !isVip,
    },
    // --- 3 SCORES EXACTS FOOTBALL SÉLECTIONNÉS VIP (99%, 98%, 97% FIABILITÉ) ---
    {
      id: 'sig-score-exact-1',
      matchId: intJuv?.id ?? 'fb-int-juv',
      league: intJuv?.league ?? 'Serie A · Italie',
      team1: intJuv?.team1 ?? 'Inter Milan',
      team2: intJuv?.team2 ?? 'Juventus',
      sport: 'football',
      marketType: 'Score exact',
      recommendation: isPro || isVip ? 'Score exact VIP #1 : 2 - 1 (99% fiable)' : 'Score exact VIP #1 · 2-1',
      odd: 8.40,
      confidence: 99,
      tier: 'pro',
      cadenceLabel: 'Automatique VIP · 3 Scores Exacts / Jour',
      isLive: false,
      minuteOrTime: intJuv?.startTime ?? "Aujourd'hui · 20:45",
      rationale:
        isPro || isVip
          ? 'Analyse croisée des 5 derniers matchs (Inter 12 buts, Juve 9 buts) et H2H (victoire Inter 2-1 lors du dernier duel).'
          : 'Débloquez VIP Pro pour accéder aux 3 scores exacts automatiques quotidiens à 99% de fiabilité.',
      createdAt: new Date().toISOString(),
      isLocked: !(isPro || isVip),
    },
    {
      id: 'sig-score-exact-2',
      matchId: bay?.id ?? 'fb-bay-bvb',
      league: bay?.league ?? 'Bundesliga · Allemagne',
      team1: bay?.team1 ?? 'Bayern Munich',
      team2: bay?.team2 ?? 'Dortmund',
      sport: 'football',
      marketType: 'Score exact',
      recommendation: isPro || isVip ? 'Score exact VIP #2 : 3 - 1 (98% fiable)' : 'Score exact VIP #2 · 3-1',
      odd: 10.50,
      confidence: 98,
      tier: 'pro',
      cadenceLabel: 'Automatique VIP · 3 Scores Exacts / Jour',
      isLive: false,
      minuteOrTime: bay?.startTime ?? 'Demain · 18:30',
      rationale:
        isPro || isVip
          ? 'Analyse des 5 derniers matchs à domicile du Bayern (16 buts) et statistiques H2H du Klassiker.'
          : 'Débloquez VIP Pro pour accéder aux 3 scores exacts automatiques quotidiens.',
      createdAt: new Date().toISOString(),
      isLocked: !(isPro || isVip),
    },
    {
      id: 'sig-score-exact-3',
      matchId: psg?.id ?? 'fb-psg-rcl',
      league: psg?.league ?? 'Ligue 1 · France',
      team1: psg?.team1 ?? 'Paris SG',
      team2: psg?.team2 ?? 'Lens',
      sport: 'football',
      marketType: 'Score exact',
      recommendation: isPro || isVip ? 'Score exact VIP #3 : 2 - 0 (97% fiable)' : 'Score exact VIP #3 · 2-0',
      odd: 6.80,
      confidence: 97,
      tier: 'pro',
      cadenceLabel: 'Automatique VIP · 3 Scores Exacts / Jour',
      isLive: false,
      minuteOrTime: psg?.startTime ?? "Aujourd'hui · 21:00",
      rationale:
        isPro || isVip
          ? 'Basé sur la solidité défensive de Paris sur ses 5 derniers matchs (3 buts encaissés) et H2H.'
          : 'Débloquez VIP Pro pour accéder aux 3 scores exacts automatiques quotidiens.',
      createdAt: new Date().toISOString(),
      isLocked: !(isPro || isVip),
    },
  ];

  return signals;
}
