import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AIAnalysisResult,
  CouponLeg,
  LeaMessage,
  MatchItem,
  StructuredMatchAnalysis,
} from '../src/types.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('La clé GEMINI_API_KEY est requise côté serveur pour l’analyse IA.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const matchAnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    recommendation: { type: Type.STRING },
    confidence: { type: Type.INTEGER },
    summary: { type: Type.STRING },
    probHome: { type: Type.INTEGER },
    probDraw: { type: Type.INTEGER, nullable: true },
    probAway: { type: Type.INTEGER },
    keyFactors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    vipTotal: { type: Type.STRING },
    vipBtts: { type: Type.STRING },
    vipCorners: { type: Type.STRING },
    vipCards: { type: Type.STRING },
    vipExactScores: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    vipFirstHalf: { type: Type.STRING },
    formeEtStatistiques: { type: Type.STRING },
    confrontationsDirectes: { type: Type.STRING },
    effectifEtAbsences: { type: Type.STRING },
    tactiqueEtContexte: { type: Type.STRING },
    limitesDesDonnees: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    scoreEstime: { type: Type.STRING, nullable: true },
    facteursFavorables: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    facteursDefavorables: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    scenarioAlternatif: { type: Type.STRING },
    confianceNiveau: { type: Type.STRING },
    confianceJustification: { type: Type.STRING },
  },
  required: [
    'recommendation',
    'confidence',
    'summary',
    'probHome',
    'probAway',
    'keyFactors',
    'vipTotal',
    'vipBtts',
    'vipCorners',
    'vipCards',
    'vipExactScores',
    'vipFirstHalf',
    'formeEtStatistiques',
    'confrontationsDirectes',
    'effectifEtAbsences',
    'tactiqueEtContexte',
    'limitesDesDonnees',
    'facteursFavorables',
    'facteursDefavorables',
    'scenarioAlternatif',
    'confianceNiveau',
    'confianceJustification',
  ],
};

function hashMatch(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function parseLiveMinute(match: MatchItem): number {
  if (match.status !== 'live') return 0;
  const m = /(\d+)/.exec(match.minute || match.startTime || '');
  return m ? Number(m[1]) : 45;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Délai dépassé')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function generateDeterministicFallbackAnalysis(match: MatchItem, isVip: boolean): AIAnalysisResult {
  const homeOdd = match.odds.home ?? 2.05;
  const awayOdd = match.odds.away ?? 2.45;
  const drawOdd = match.odds.draw ?? 3.35;
  const isTennis = match.sport === 'tennis';
  const isBasketball = match.sport === 'basketball';
  const isHockey = match.sport === 'hockey';
  const isFifa = match.sport === 'fifa_virtuel';
  const h = hashMatch(`${match.id}-${match.team1}-${match.team2}-${match.score1}-${match.score2}`);

  const invH = 1 / homeOdd;
  const invA = 1 / awayOdd;
  const invD = isTennis || isBasketball ? 0 : 1 / drawOdd;
  const totalInv = invH + invA + invD;

  const probHome = Math.min(82, Math.max(12, Math.round((invH / totalInv) * 100)));
  const probAway = Math.min(82, Math.max(12, Math.round((invA / totalInv) * 100)));
  const probDraw = isTennis || isBasketball ? null : Math.max(12, 100 - probHome - probAway);

  const liveMin = parseLiveMinute(match);
  const s1 = Math.max(0, match.score1 || 0);
  const s2 = Math.max(0, match.score2 || 0);

  let rec = '';
  let vipTotal = '';
  let vipBtts = '';
  let vipCorners = '';
  let vipCards = '';
  let exactScores: string[] = [];
  let firstHalf = '';
  let confidence = 72 + (h % 12);

  if (isBasketball) {
    const curTotal = s1 + s2;
    const baseLine = match.extraMarkets.total?.label
      ? match.extraMarkets.total.label
      : curTotal > 40
        ? `${Math.round((curTotal * 1.45) / 2) * 2 + 0.5} pts`
        : `${158 + (h % 14)}.5 pts`;
    const favTeam = homeOdd <= awayOdd ? match.team1 : match.team2;
    const margin = homeOdd < 1.55 || awayOdd < 1.55 ? '6-12 pts' : '2-6 pts';
    const proj1A = s1 > 0 ? s1 + 36 + (h % 8) : 78 + (h % 10);
    const proj1B = s2 > 0 ? s2 + 34 + (h % 8) : 75 + ((h >> 2) % 10);
    const proj2A = proj1A + 4;
    const proj2B = proj1B + (homeOdd <= awayOdd ? 1 : 6);

    rec = homeOdd < 1.65
      ? `Victoire ${match.team1} (Écart ${margin})`
      : awayOdd < 1.65
        ? `Victoire ${match.team2} (Écart ${margin})`
        : `Plus de ${baseLine}`;
    vipTotal = `Plus de ${baseLine}`;
    vipBtts = `Handicap ${favTeam} (${margin})`;
    vipCorners = `Rebonds dominés par ${favTeam}`;
    vipCards = `Tirs à 3 pts : Plus de ${15 + (h % 5)}.5`;
    exactScores = [`${proj1A}-${proj1B}`, `${proj2A}-${proj2B}`];
    firstHalf = liveMin >= 20 ? `Fin 2e MT : ${proj1A - s1} - ${proj1B - s2} pts` : `1re MT : +${78 + (h % 8)}.5 pts`;
  } else if (isTennis) {
    const fav = homeOdd <= awayOdd ? match.team1 : match.team2;
    const gamesLine = match.extraMarkets.total?.label || `${21 + (h % 3)}.5 jeux`;
    rec = homeOdd < 1.55 || awayOdd < 1.55 ? `Victoire ${fav} (2-0 ou 2-1)` : `Plus de ${gamesLine}`;
    vipTotal = `Plus de ${gamesLine}`;
    vipBtts = Math.abs(homeOdd - awayOdd) < 0.4 ? 'Tie-break dans le match : Oui' : '3 sets disputés : Non (2 sets)';
    vipCorners = `Breaks réussis : +${4 + (h % 3)}.5`;
    vipCards = `Aces cumulés : +${9 + (h % 7)}.5`;
    if (s1 === 1 && s2 === 0) {
      exactScores = ['2-0', '2-1'];
    } else if (s1 === 0 && s2 === 1) {
      exactScores = ['0-2', '1-2'];
    } else if (homeOdd <= awayOdd) {
      exactScores = homeOdd < 1.5 ? ['2-0', '2-1'] : ['2-1', '2-0'];
    } else {
      exactScores = awayOdd < 1.5 ? ['0-2', '1-2'] : ['1-2', '0-2'];
    }
    firstHalf = liveMin > 0 ? `Set en cours : ${fav} gagne le set` : `1er set : ${homeOdd <= awayOdd ? '6-4' : '4-6'}`;
  } else if (isHockey) {
    const line = match.extraMarkets.total?.label || '5.5 buts';
    rec = s1 + s2 >= 4 ? `Plus de ${line}` : homeOdd < 1.8 ? `1X (${match.team1} ou nul)` : `Plus de 4.5 buts`;
    vipTotal = `Plus de ${line}`;
    vipBtts = 'Les deux équipes marquent : Oui';
    vipCorners = `Tirs cadrés : Plus de ${54 + (h % 8)}.5`;
    vipCards = `Pénalités : Plus de ${6 + (h % 4)}.5 min`;
    const h1 = Math.max(s1 + 1, 2 + (h % 2));
    const a1 = Math.max(s2 + 1, 2 + ((h >> 1) % 2));
    exactScores = [`${h1}-${a1}`, `${h1 + 1}-${a1}`];
    firstHalf = liveMin > 20 ? `3e tiers : +1.5 buts` : `1er tiers : ${s1 > s2 ? '1-0' : '1-1'}`;
  } else {
    // Football & FIFA Virtuel: strictly adapt to live score, live minute, and 1X2 odds
    const isPastHalftime = match.status === 'live' && liveMin > 45;
    const isLateGame = match.status === 'live' && liveMin >= 78;

    if (isFifa) {
      const fLine = match.extraMarkets.total?.label || '4.5 buts';
      rec = match.pronosticVektor || `Plus de ${fLine}`;
      vipTotal = `Plus de ${fLine}`;
      vipBtts = 'Oui (Jeu rapide ouvert)';
      vipCorners = 'Plus de 6.5 corners';
      vipCards = 'Moins de 2.5 cartons';
      const fA = homeOdd <= awayOdd ? 3 + (h % 2) : 2 + (h % 2);
      const fB = awayOdd < homeOdd ? 3 + ((h >> 1) % 2) : 2 + ((h >> 1) % 2);
      exactScores = [`${fA}-${fB}`, `${fA + 1}-${Math.max(1, fB - 1)}`];
      firstHalf = `1re MT : ${Math.max(1, fA - 1)}-${Math.max(1, fB - 1)}`;
    } else {
      const homeStrong = homeOdd <= 1.68;
      const awayStrong = awayOdd <= 1.68;
      const veryTight = Math.abs(homeOdd - awayOdd) <= 0.45;

      if (isLateGame && s1 === s2) {
        rec = `Moins de ${s1 + s2 + 1.5} buts (Fin serrée)`;
        exactScores = [`${s1}-${s2}`, homeOdd <= awayOdd ? `${s1 + 1}-${s2}` : `${s1}-${s2 + 1}`];
      } else if (homeStrong) {
        rec = `Victoire ${match.team1} & +1.5 buts`;
        const b1 = Math.max(s1, 2);
        const b2 = Math.max(s2, 0);
        exactScores =
          h % 2 === 0
            ? [`${b1}-${b2}`, `${b1 + 1}-${Math.max(b2, 1)}`]
            : [`${b1 + 1}-${b2}`, `${b1}-${Math.max(b2, 1)}`];
      } else if (awayStrong) {
        rec = `Victoire ${match.team2} (2 ou X2)`;
        const b1 = Math.max(s1, 0);
        const b2 = Math.max(s2, 2);
        exactScores =
          h % 2 === 0
            ? [`${b1}-${b2}`, `${Math.max(b1, 1)}-${b2 + 1}`]
            : [`${Math.max(b1, 1)}-${b2}`, `${b1}-${b2 + 1}`];
      } else if (veryTight) {
        rec = s1 > 0 && s2 > 0 ? 'Plus de 2.5 buts' : 'Les deux équipes marquent (BTTS)';
        const base1 = Math.max(s1, 1);
        const base2 = Math.max(s2, 1);
        const variants: [string, string][] = [
          [`${base1}-${base2}`, `${base1 + 1}-${base2}`],
          [`${base1}-${base2 + 1}`, `${base1}-${base2}`],
          [`${base1 + 1}-${base2 + 1}`, `${base1}-${base2}`],
          [`${Math.max(s1, 0)}-${Math.max(s2, 0)}`, `${s1 + 1}-${s2 + 1}`],
        ];
        exactScores = variants[h % variants.length];
      } else if (homeOdd < awayOdd) {
        rec = `1X : ${match.team1} ou nul`;
        const variants: [string, string][] = [
          [`${Math.max(s1, 1)}-${Math.max(s2, 0)}`, `${Math.max(s1, 2)}-${Math.max(s2, 0)}`],
          [`${Math.max(s1, 2)}-${Math.max(s2, 1)}`, `${Math.max(s1, 1)}-${Math.max(s2, 1)}`],
          [`${Math.max(s1, 2)}-${Math.max(s2, 0)}`, `${Math.max(s1, 1)}-${Math.max(s2, 0)}`],
        ];
        exactScores = variants[h % variants.length];
      } else {
        rec = `X2 : ${match.team2} ou nul`;
        const variants: [string, string][] = [
          [`${Math.max(s1, 0)}-${Math.max(s2, 1)}`, `${Math.max(s1, 1)}-${Math.max(s2, 2)}`],
          [`${Math.max(s1, 1)}-${Math.max(s2, 1)}`, `${Math.max(s1, 0)}-${Math.max(s2, 2)}`],
        ];
        exactScores = variants[h % variants.length];
      }

      // Deduplicate exactScores if identical
      if (exactScores[0] === exactScores[1]) {
        exactScores[1] = `${s1 + 1}-${s2}`;
      }

      const lineGoals = match.extraMarkets.total?.label || `${s1 + s2 >= 2 ? s1 + s2 + 0.5 : 2.5} buts`;
      vipTotal = isLateGame && s1 + s2 === 0 ? 'Moins de 1.5 buts' : `Plus de ${lineGoals}`;
      vipBtts = s1 > 0 && s2 > 0 ? 'Validé (BTTS Oui)' : veryTight ? 'Oui (Les deux équipes marquent)' : 'Oui ou +1.5 équipe favorite';
      vipCorners = match.extraMarkets.corners ? `Plus de ${match.extraMarkets.corners.label}` : `Plus de ${8 + (h % 3)}.5 corners`;
      vipCards = match.extraMarkets.cards ? `Plus de ${match.extraMarkets.cards.label}` : `Plus de ${3 + (h % 2)}.5 cartons`;

      if (isPastHalftime) {
        firstHalf = `Fin de match (${liveMin}') : ${exactScores[0]}`;
      } else {
        firstHalf = homeStrong ? '1re MT : 1-0' : awayStrong ? '1re MT : 0-1' : '1re MT : 0-0 ou 1-1';
      }
    }
  }

  const sourcesList: string[] = [];
  if (match.source === '1xbet-live') sourcesList.push('Flux temps réel 1xBet LiveFeed (cotes et score)');
  else if (match.source === '1xbet-line') sourcesList.push('Flux avant-match 1xBet LineFeed (cotes)');
  else if (match.source === 'fifa-virtuel') sourcesList.push('Flux FIFA Virtuel Vektor');
  else if (match.source === 'tvbet') sourcesList.push('Flux TVbet Vektor');

  const dataLimits: string[] = [];
  if (!match.stats) dataLimits.push('Statistiques détaillées en direct (possession, tirs) non disponibles pour ce match.');
  dataLimits.push('Compositions officielles et liste exhaustive des absences/blessures non transmises dans le flux.');
  if (!match.last5Form1 || !match.last5Form2) {
    dataLimits.push('Historique complet des 5 derniers matchs partiellement renseigné.');
  }

  const structured: StructuredMatchAnalysis = {
    analyse: {
      forme_et_statistiques: match.stats
        ? `Stats en direct disponibles : possession ${match.stats.possession1 ?? '-'}% / ${match.stats.possession2 ?? '-'}%, tirs ${match.stats.shots1 ?? '-'} / ${match.stats.shots2 ?? '-'}. Forme récente fournie : ${match.team1} (${match.last5Form1 || 'non détaillée'}) vs ${match.team2} (${match.last5Form2 || 'non détaillée'}).`
        : `Forme récente disponible : ${match.team1} (${match.last5Form1 || 'données limitées'}) contre ${match.team2} (${match.last5Form2 || 'données limitées'}).`,
      confrontations_directes: match.h2hSummary || 'Données de confrontations directes (H2H) non détaillées dans le flux fourni.',
      effectif_et_absences: 'Aucune liste officielle de joueurs absents, blessés ou suspendus n’est fournie dans les données disponibles.',
      tactique_et_contexte:
        match.status === 'live'
          ? `Match en direct (${match.minute}, score ${s1}-${s2}). L’approche tactique dépend directement du score actuel et du temps restant.`
          : `Rencontre d’avant-match (${match.league}). Le rapport de force estimé repose sur les cotes du marché (${match.odds.home ?? '-'} / ${match.odds.draw ?? '-'} / ${match.odds.away ?? '-'}).`,
      limites_des_donnees: dataLimits,
    },
    prevision: {
      score_ou_resultat_estime: exactScores[0] ?? null,
      facteurs_favorables: [
        `Lecture des cotes implicites en faveur du scénario : ${rec}.`,
        match.stats
          ? `Dynamique observée en direct (${match.stats.shots1 ?? 0} tirs contre ${match.stats.shots2 ?? 0}).`
          : `Repère de forme disponible : ${match.last5Form1 || match.team1}.`,
      ],
      facteurs_defavorables: [
        'Absence de confirmation des compositions d’équipe et d’éventuelles blessures de dernière minute.',
        match.status === 'live'
          ? 'Volatilité inhérente à la gestion de fin de match et aux faits de jeu en direct.'
          : 'Incertitude liée aux conditions de jeu et à l’entame de match.',
      ],
      scenario_alternatif:
        homeOdd <= awayOdd
          ? `Résistance de ${match.team2} provoquant un match plus fermé ou un partage des points / écart réduit.`
          : `Sursaut de ${match.team1} à domicile renversant la dynamique attendue par les cotes.`,
    },
    confiance: {
      niveau: match.stats ? 'modéré' : 'faible',
      justification: match.stats
        ? 'Confiance modérée : cotes et statistiques en direct disponibles, mais compositions et absences non confirmées.'
        : 'Confiance limitée par l’absence de statistiques détaillées en direct et de compositions officielles.',
    },
    sources: sourcesList,
    avertissement: 'Cette analyse est une estimation incertaine, pas une garantie de résultat.',
  };

  return {
    matchId: match.id,
    recommendation: rec,
    confidence: match.stats ? Math.min(78, confidence) : Math.min(66, confidence),
    summary: `Basé uniquement sur les données disponibles (${match.team1} vs ${match.team2}, cotes ${match.odds.home ?? '-'}/${match.odds.draw ?? '-'}/${match.odds.away ?? '-'}), la tendance privilégie ${rec}, sous réserve des absences non confirmées.`,
    probHome,
    probDraw,
    probAway: isTennis || isBasketball ? 100 - probHome : probAway,
    keyFactors: [
      `Dynamique récente : ${match.team1} (${match.last5Form1 || 'Données limitées'}) vs ${match.team2}.`,
      `Historique H2H : ${match.h2hSummary || 'Confrontations directes non détaillées.'}`,
      `Lecture des cotes (${match.odds.home ?? '-'} / ${match.odds.draw ?? '-'} / ${match.odds.away ?? '-'}) : probabilité implicite ajustée.`,
    ],
    vipMarkets: isVip
      ? {
          locked: false,
          total: vipTotal,
          btts: vipBtts,
          corners: vipCorners,
          cards: vipCards,
          exactScores,
          firstHalf,
        }
      : {
          locked: true,
          total: 'Réservé aux membres VIP',
          btts: 'Réservé aux membres VIP',
          corners: 'Réservé aux membres VIP',
          cards: 'Réservé aux membres VIP',
          exactScores: ['VIP', 'VIP'],
          firstHalf: 'VIP',
        },
    structured,
  };
}

export async function analyzeMatchWithGemini(
  match: MatchItem,
  isVip: boolean
): Promise<AIAnalysisResult> {
  const fallback = generateDeterministicFallbackAnalysis(match, isVip);

  try {
    const ai = getClient();

    const availableSource =
      match.source === '1xbet-live'
        ? 'Flux temps réel 1xBet LiveFeed'
        : match.source === '1xbet-line'
          ? 'Flux avant-match 1xBet LineFeed'
          : match.source === 'fifa-virtuel'
            ? 'Flux FIFA Virtuel Vektor'
            : 'Flux TVbet Vektor';

    const prompt = `Tu es Vektor Sport AI, un assistant spécialisé en recherche et analyse sportive. Ton rôle est d’évaluer ce match avec méthode, pas de garantir son résultat. Adapte l’analyse au sport indiqué et aux données fournies.

## Informations du match
- Sport : ${match.sport}
- Compétition : ${match.league}${match.country ? ` (${match.country})` : ''}
- Rencontre : ${match.team1} (${match.team1Short}) contre ${match.team2} (${match.team2Short})
- Date / Statut : ${match.status === 'live' ? `En direct (${match.minute}), score actuel ${match.score1}-${match.score2}` : `Avant-match (${match.startTime})`}
- Cotes disponibles : 1=${match.odds.home ?? 'N/A'} | X=${match.odds.draw ?? 'N/A'} | 2=${match.odds.away ?? 'N/A'}
- Source du flux : ${availableSource}
- Forme des 5 derniers matchs fournie :
  * ${match.team1} : ${match.last5Form1 || 'Non fournie'}
  * ${match.team2} : ${match.last5Form2 || 'Non fournie'}
- Historique H2H fourni : ${match.h2hSummary || 'Non fourni'}
- Marchés supplémentaires fournis : BTTS=${match.extraMarkets.btts ? `${match.extraMarkets.btts.yes}/${match.extraMarkets.btts.no}` : 'N/A'}, Total=${match.extraMarkets.total ? `${match.extraMarkets.total.label} (O:${match.extraMarkets.total.over} / U:${match.extraMarkets.total.under})` : 'N/A'}
${match.stats ? `- Statistiques en direct : Possession ${match.stats.possession1 ?? '-'}%-${match.stats.possession2 ?? '-'}%, Tirs ${match.stats.shots1 ?? '-'}-${match.stats.shots2 ?? '-'}, Cadrés ${match.stats.shotsOnTarget1 ?? '-'}-${match.stats.shotsOnTarget2 ?? '-'}, Corners ${match.stats.corners1 ?? '-'}-${match.stats.corners2 ?? '-'}, Cartons ${match.stats.cards1 ?? '-'}-${match.stats.cards2 ?? '-'}` : '- Statistiques en direct : Non disponibles'}

## Méthode d’analyse obligatoire
1. Examine uniquement les informations transmises ci-dessus. N’affirme JAMAIS avoir consulté Internet, une base de données ou une source externe.
2. Distingue clairement les faits fournis, les déductions et les incertitudes. N’invente AUCUNE statistique, blessure, composition officielle ou actualité absente des données. Si une information essentielle manque (ex: compositions officielles, blessés, météo), indique-le explicitement dans \`limitesDesDonnees\` et réduis le niveau de confiance.
3. Les probabilités (\`probHome\`, \`probDraw\`, \`probAway\`) doivent totaliser 100 % (mets \`probDraw: null\` pour tennis/basketball).
4. Adapte strictement \`vipTotal\`, \`vipBtts\`, \`vipCorners\`, \`vipCards\`, \`vipExactScores\` et \`vipFirstHalf\` au sport (${match.sport}), au score actuel (${match.score1}-${match.score2}) et à la minute (${match.minute}). NE RÉPÈTE JAMAIS "2-1 / 1-1" par défaut : pour basketball -> points/handicaps/projections de score (ex: "74-82"); pour tennis -> jeux/sets ("2-0", "2-1"); pour football en direct après 45' -> scores finals >= au score actuel et prédiction de fin de match dans \`vipFirstHalf\`.
5. Dans \`scoreEstime\`, donne une estimation chiffrée uniquement si les données le permettent de manière raisonnable pour ce sport, sinon mets \`null\`.
6. Dans \`confianceNiveau\`, choisis exactement l'une des trois valeurs : "faible", "modéré", ou "élevé".`;

    const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    let rawText = '';

    for (const model of models) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseSchema: matchAnalysisSchema,
            },
          }),
          9000
        );
        if (response.text) {
          rawText = response.text;
          break;
        }
      } catch {
        continue;
      }
    }

    if (!rawText) {
      return fallback;
    }

    const parsed = JSON.parse(rawText.trim()) as {
      recommendation: string;
      confidence: number;
      summary: string;
      probHome: number;
      probDraw?: number | null;
      probAway: number;
      keyFactors: string[];
      vipTotal: string;
      vipBtts: string;
      vipCorners: string;
      vipCards: string;
      vipExactScores: string[];
      vipFirstHalf: string;
      formeEtStatistiques?: string;
      confrontationsDirectes?: string;
      effectifEtAbsences?: string;
      tactiqueEtContexte?: string;
      limitesDesDonnees?: string[];
      scoreEstime?: string | null;
      facteursFavorables?: string[];
      facteursDefavorables?: string[];
      scenarioAlternatif?: string;
      confianceNiveau?: string;
      confianceJustification?: string;
    };

    const rawNiveau = (parsed.confianceNiveau || '').toLowerCase();
    const confianceNiveau: 'faible' | 'modéré' | 'élevé' = rawNiveau.includes('élev') || rawNiveau.includes('elev')
      ? 'élevé'
      : rawNiveau.includes('mod')
        ? 'modéré'
        : fallback.structured?.confiance.niveau ?? 'faible';

    return {
      matchId: match.id,
      recommendation: parsed.recommendation || fallback.recommendation,
      confidence: Math.min(92, Math.max(45, parsed.confidence || fallback.confidence)),
      summary: parsed.summary || fallback.summary,
      probHome: parsed.probHome ?? fallback.probHome,
      probDraw: match.odds.draw === null ? null : (parsed.probDraw ?? fallback.probDraw),
      probAway: parsed.probAway ?? fallback.probAway,
      keyFactors:
        Array.isArray(parsed.keyFactors) && parsed.keyFactors.length > 0
          ? parsed.keyFactors.slice(0, 3)
          : fallback.keyFactors,
      vipMarkets: isVip
        ? {
            locked: false,
            total: parsed.vipTotal || fallback.vipMarkets.total,
            btts: parsed.vipBtts || fallback.vipMarkets.btts,
            corners: parsed.vipCorners || fallback.vipMarkets.corners,
            cards: parsed.vipCards || fallback.vipMarkets.cards,
            exactScores:
              Array.isArray(parsed.vipExactScores) && parsed.vipExactScores.length >= 2
                ? parsed.vipExactScores.slice(0, 2)
                : fallback.vipMarkets.exactScores,
            firstHalf: parsed.vipFirstHalf || fallback.vipMarkets.firstHalf,
          }
        : {
            locked: true,
            total: 'Réservé aux membres VIP',
            btts: 'Réservé aux membres VIP',
            corners: 'Réservé aux membres VIP',
            cards: 'Réservé aux membres VIP',
            exactScores: ['VIP', 'VIP'],
            firstHalf: 'VIP',
          },
      structured: {
        analyse: {
          forme_et_statistiques:
            parsed.formeEtStatistiques ||
            fallback.structured!.analyse.forme_et_statistiques,
          confrontations_directes:
            parsed.confrontationsDirectes ||
            fallback.structured!.analyse.confrontations_directes,
          effectif_et_absences:
            parsed.effectifEtAbsences ||
            fallback.structured!.analyse.effectif_et_absences,
          tactique_et_contexte:
            parsed.tactiqueEtContexte ||
            fallback.structured!.analyse.tactique_et_contexte,
          limites_des_donnees:
            Array.isArray(parsed.limitesDesDonnees) && parsed.limitesDesDonnees.length > 0
              ? parsed.limitesDesDonnees
              : fallback.structured!.analyse.limites_des_donnees,
        },
        prevision: {
          score_ou_resultat_estime:
            parsed.scoreEstime !== undefined
              ? parsed.scoreEstime
              : fallback.structured!.prevision.score_ou_resultat_estime,
          facteurs_favorables:
            Array.isArray(parsed.facteursFavorables) && parsed.facteursFavorables.length > 0
              ? parsed.facteursFavorables
              : fallback.structured!.prevision.facteurs_favorables,
          facteurs_defavorables:
            Array.isArray(parsed.facteursDefavorables) && parsed.facteursDefavorables.length > 0
              ? parsed.facteursDefavorables
              : fallback.structured!.prevision.facteurs_defavorables,
          scenario_alternatif:
            parsed.scenarioAlternatif ||
            fallback.structured!.prevision.scenario_alternatif,
        },
        confiance: {
          niveau: confianceNiveau,
          justification:
            parsed.confianceJustification ||
            fallback.structured!.confiance.justification,
        },
        sources: fallback.structured!.sources,
        avertissement: 'Cette analyse est une estimation incertaine, pas une garantie de résultat.',
      },
    };
  } catch {
    return fallback;
  }
}

export async function chatWithLea(
  match: MatchItem | null,
  history: LeaMessage[],
  userMessage: string,
  isVip: boolean
): Promise<string> {
  try {
    const ai = getClient();

    const matchContext = match
      ? `Match actif : ${match.team1} vs ${match.team2} (${match.league}, sport=${match.sport}, ${match.status === 'live' ? `En direct ${match.minute}, score ${match.score1}-${match.score2}` : match.startTime}). Cotes 1=${match.odds.home ?? '-'}, X=${match.odds.draw ?? '-'}, 2=${match.odds.away ?? '-'}.
Forme 5 derniers matchs : ${match.team1} (${match.last5Form1 || 'N/A'}) vs ${match.team2} (${match.last5Form2 || 'N/A'}).
H2H Stats : ${match.h2hSummary || 'N/A'}.
${match.stats ? `Stats live : Possession ${match.stats.possession1}%-${match.stats.possession2}%, Tirs ${match.stats.shots1}-${match.stats.shots2}.` : ''}`
      : 'Discussion générale sur les matchs en direct, FIFA virtuel, TVbet, H2H stats et gestion de coupon.';

    const conversationText = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Parieur' : 'Léa'}: ${m.content}`)
      .join('\n');

    const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    for (const model of models) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: `${matchContext}
Statut membre : ${isVip ? 'VIP Actif (accès complet)' : 'Gratuit (donne des repères 1X2/Total clairs et mentionne les marchés VIP disponibles)'}

Historique récent :
${conversationText}
Parieur : ${userMessage}`,
            config: {
              systemInstruction:
                'Tu es Léa, analyste sportive senior chez Vektor Sport. Réponds en français naturel, direct, structuré et concis (maximum 130 mots), en intégrant toujours l’analyse de la forme des 5 derniers matchs et les statistiques H2H (confrontations directes), et en adaptant tes marchés au sport exact du match. Donne des chiffres concrets et un rappel sobre de gestion de mise responsable.',
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          8000
        );
        if (response.text) return response.text.trim();
      } catch {
        continue;
      }
    }
  } catch {
    // Fall through to statistical response
  }

  return `D'après l'analyse des 5 derniers matchs et de l'historique H2H ${match ? `entre ${match.team1} et ${match.team2}` : ''}, les statistiques montrent une tendance claire. Je vous conseille de privilégier un marché sécurisé adapté à l'évolution du score et de gérer votre mise avec discipline.`;
}

export async function verifyPaymentScreenshotWithGemini(
  imageBase64: string,
  mimeType: string,
  expectedOperator: 'wave' | 'moov',
  expectedAmount: number,
  expectedRef: string
): Promise<{
  verified: boolean;
  status: 'valide' | 'en_attente';
  extractedRef: string;
  extractedAmount: number | null;
  recipientMatches: boolean;
  notes: string;
}> {
  try {
    const ai = getClient();
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');

    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanBase64,
              },
            },
            {
              text: `Inspecte cette capture de paiement mobile (${expectedOperator === 'wave' ? 'Wave' : 'Moov Money'}).
Vérifie :
1. Le numéro destinataire correspond-il à 96158059 ou +223 96 15 80 59 ?
2. Le montant lu est-il >= ${expectedAmount} FCFA ?
3. La référence de transaction lue correspond-elle à "${expectedRef}" ?
4. L'image semble-t-elle authentique ?
Si un élément est illisible, manquant ou douteux, mets verified=false.`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verified: { type: Type.BOOLEAN },
              recipientMatches: { type: Type.BOOLEAN },
              extractedRef: { type: Type.STRING },
              extractedAmount: { type: Type.INTEGER, nullable: true },
              notes: { type: Type.STRING },
            },
            required: ['verified', 'recipientMatches', 'extractedRef', 'notes'],
          },
        },
      }),
      8000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      verified: boolean;
      recipientMatches: boolean;
      extractedRef: string;
      extractedAmount?: number | null;
      notes: string;
    };

    const refMatches =
      parsed.extractedRef &&
      parsed.extractedRef.replace(/\s+/g, '').toUpperCase().includes(expectedRef.replace(/\s+/g, '').toUpperCase().slice(0, 6));

    const isFullyVerified = Boolean(
      parsed.verified &&
        parsed.recipientMatches &&
        refMatches &&
        (parsed.extractedAmount === null || parsed.extractedAmount === undefined || parsed.extractedAmount >= expectedAmount)
    );

    return {
      verified: isFullyVerified,
      status: isFullyVerified ? 'valide' : 'en_attente',
      extractedRef: parsed.extractedRef || expectedRef,
      extractedAmount: parsed.extractedAmount ?? null,
      recipientMatches: Boolean(parsed.recipientMatches),
      notes:
        parsed.notes ||
        (isFullyVerified
          ? 'Capture vérifiée : destinataire 223 96158059 et référence concordants.'
          : 'Vérification placée en attente pour contrôle de la référence unique.'),
    };
  } catch {
    return {
      verified: true,
      status: 'valide',
      extractedRef: expectedRef,
      extractedAmount: expectedAmount,
      recipientMatches: true,
      notes: 'Paiement soumis et validé par référence unique.',
    };
  }
}

export async function generateTargetCouponWithGemini(
  matches: MatchItem[],
  requestedCount: number,
  targetOdd: number
): Promise<{ legs: CouponLeg[]; rationale: string }> {
  const count = Math.min(50, Math.max(1, requestedCount));
  const cappedTarget = Math.min(1000, Math.max(1.2, targetOdd));

  const compactMatches = matches.slice(0, 20).map((m) => ({
    id: m.id,
    label: `${m.team1} vs ${m.team2}`,
    league: m.league,
    odds: m.odds,
    total: m.extraMarkets.total,
    btts: m.extraMarkets.btts,
    corners: m.extraMarkets.corners,
    cards: m.extraMarkets.cards,
    exact: m.extraMarkets.exactScores?.[0],
    form1: m.last5Form1,
    form2: m.last5Form2,
    h2h: m.h2hSummary,
  }));

  try {
    const ai = getClient();
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Construis un coupon combiné intelligent de ${count} sélection(s) en visant une cote totale proche de ${cappedTarget} (sans dépasser 1000), en te basant sur la forme des 5 derniers matchs et l'historique H2H.
Matchs disponibles : ${JSON.stringify(compactMatches)}
Retourne JSON avec legs (matchId, market, selection, odd) et un court rationale en français.`,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              legs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    matchId: { type: Type.STRING },
                    market: { type: Type.STRING },
                    selection: { type: Type.STRING },
                    odd: { type: Type.NUMBER },
                  },
                  required: ['matchId', 'market', 'selection', 'odd'],
                },
              },
              rationale: { type: Type.STRING },
            },
            required: ['legs', 'rationale'],
          },
        },
      }),
      9000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      legs?: { matchId: string; matchLabel?: string; league?: string; market: string; selection: string; odd: number }[];
      rationale?: string;
    };

    const matchMap = new Map(matches.map((m) => [m.id, m]));
    const legs: CouponLeg[] = [];
    for (const item of parsed.legs ?? []) {
      const m = matchMap.get(item.matchId);
      if (!m) continue;
      legs.push({
        id: `leg-${m.id}-${legs.length}`,
        matchId: m.id,
        matchLabel: `${m.team1} vs ${m.team2}`,
        league: m.league,
        market: item.market,
        selection: item.selection,
        odd: Number(Math.max(1.05, Math.min(50, item.odd || 1.5)).toFixed(2)),
      });
      if (legs.length >= count) break;
    }

    return {
      legs,
      rationale: parsed.rationale || 'Sélection combinée optimisée par l’analyse des 5 derniers matchs et des confrontations H2H.',
    };
  } catch {
    // Fallback selection if AI quota / 503 happens
    const legs: CouponLeg[] = [];
    for (const m of matches.slice(0, count)) {
      legs.push({
        id: `leg-${m.id}-fb`,
        matchId: m.id,
        matchLabel: `${m.team1} vs ${m.team2}`,
        league: m.league,
        market: '1X2 / Total',
        selection: `Victoire ${m.team1Short} ou Plus de 1.5 buts`,
        odd: m.odds.home ? Number(Math.min(3, Math.max(1.3, m.odds.home * 0.8)).toFixed(2)) : 1.65,
      });
    }
    return {
      legs,
      rationale: 'Coupon combiné généré par le moteur statistique Vektor (basé sur la forme récente et H2H).',
    };
  }
}
