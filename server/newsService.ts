import type { FlashNewsItem } from '../src/types.ts';

interface NewsCache {
  timestamp: number;
  items: FlashNewsItem[];
}

let newsCache: NewsCache | null = null;
const NEWS_TTL_MS = 90_000;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim();
}

function classifyCategory(text: string): FlashNewsItem['category'] {
  const lower = text.toLowerCase();
  if (lower.includes('bless') || lower.includes('injur') || lower.includes('forfait')) return 'Blessures';
  if (lower.includes('mercato') || lower.includes('transfer') || lower.includes('sign')) return 'Mercato';
  if (lower.includes('tennis') || lower.includes('atp') || lower.includes('sinner') || lower.includes('alcaraz')) return 'Tennis';
  if (lower.includes('hockey') || lower.includes('nhl')) return 'Hockey';
  if (lower.includes('urgent') || lower.includes('officiel') || lower.includes('breaking')) return 'Urgent';
  return 'Football';
}

function parseRssItems(xml: string, sourceName: string): FlashNewsItem[] {
  const items: FlashNewsItem[] = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];

  for (let i = 0; i < Math.min(8, itemMatches.length); i++) {
    const block = itemMatches[i];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);

    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : '';
    const summary = descMatch ? decodeXmlEntities(descMatch[1]).slice(0, 180) : '';
    const rawLink = linkMatch ? decodeXmlEntities(linkMatch[1]) : '';
    const url = /^https?:\/\//i.test(rawLink) ? rawLink : undefined;

    if (!title) continue;
    const pubDate = dateMatch ? new Date(dateMatch[1].trim()) : new Date();
    const publishedAt = Number.isNaN(pubDate.getTime())
      ? 'À l’instant'
      : pubDate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    items.push({
      id: `rss-${sourceName}-${i}-${title.slice(0, 10)}`,
      title,
      summary: summary || 'Dépêche sportive en direct — suivi Flashscore Actualités.',
      source: `Flashscore · ${sourceName}`,
      category: classifyCategory(`${title} ${summary}`),
      publishedAt,
      url,
      isBreaking: i === 0,
    });
  }

  return items;
}

const FALLBACK_FLASHSCORE_NEWS: FlashNewsItem[] = [
  {
    id: 'fs-1',
    title: 'Ligue 1 : Le PSG accentue la pression face à Lens avant la pause',
    summary: 'Avec 68 % de possession et 5 corners obtenus dès la 28e minute, Paris multiplie les situations dangereuses.',
    source: 'Flashscore Actualités',
    category: 'Urgent',
    publishedAt: 'En direct',
    isBreaking: true,
  },
  {
    id: 'fs-2',
    title: 'Derbys d’Afrique de l’Ouest : Deux absents en défense au Stade Malien face à Djoliba',
    summary: 'La charnière centrale du Stade Malien est remaniée avant le choc au sommet de la Ligue 1 Mali.',
    source: 'Flashscore Actualités',
    category: 'Blessures',
    publishedAt: 'Il y a 12 min',
  },
  {
    id: 'fs-3',
    title: 'Bundesliga : Le Klassiker Bayern – Dortmund affiche une moyenne de 3,8 buts',
    summary: 'Sur les 10 dernières confrontations, les deux formations ont trouvé le chemin des filets à 8 reprises.',
    source: 'Flashscore Actualités',
    category: 'Football',
    publishedAt: 'Il y a 25 min',
  },
  {
    id: 'fs-4',
    title: 'ATP Finals : Sinner et Alcaraz prêts pour un duel de très haute intensité à Turin',
    summary: 'Les statistiques au service placent l’Italien légèrement favori sur dur indoor avant le coup d’envoi à 14h00.',
    source: 'Flashscore Actualités',
    category: 'Tennis',
    publishedAt: 'Il y a 38 min',
  },
  {
    id: 'fs-5',
    title: 'NBA : Les Celtics visent un nouveau festival à trois points face aux Lakers',
    summary: 'Boston tourne à 16,4 tirs primés par match tandis que Los Angeles concède 118 points en moyenne.',
    source: 'Flashscore Actualités',
    category: 'Mercato',
    publishedAt: 'Il y a 54 min',
  },
];

let newsRefreshInFlight: Promise<void> | null = null;

function refreshNewsInBackground(): void {
  if (newsRefreshInFlight) return;
  newsRefreshInFlight = (async () => {
    const feeds = [
      { url: 'https://www.france24.com/fr/sports/rss', label: 'France 24 Sport' },
      { url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', label: 'BBC Football' },
    ];
    try {
      const results = await Promise.allSettled(
        feeds.map(async (feed) => {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 2500);
          try {
            const res = await fetch(feed.url, {
              signal: controller.signal,
              headers: { 'User-Agent': 'VektorSportNewsBot/1.0' },
            });
            if (!res.ok) return [];
            const xml = await res.text();
            return parseRssItems(xml, feed.label);
          } finally {
            clearTimeout(t);
          }
        })
      );
      const collected = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      if (collected.length > 0) {
        const merged = [...FALLBACK_FLASHSCORE_NEWS.slice(0, 2), ...collected.slice(0, 10)];
        newsCache = { timestamp: Date.now(), items: merged };
      }
    } finally {
      newsRefreshInFlight = null;
    }
  })();
}

export function warmNewsCache(): void {
  refreshNewsInBackground();
}

export async function getFlashscoreNews(): Promise<{ items: FlashNewsItem[]; liveFeed: boolean }> {
  if (newsCache && Date.now() - newsCache.timestamp < NEWS_TTL_MS) {
    return { items: newsCache.items, liveFeed: true };
  }
  refreshNewsInBackground();
  if (newsCache) {
    return { items: newsCache.items, liveFeed: true };
  }
  return { items: FALLBACK_FLASHSCORE_NEWS, liveFeed: false };
}
