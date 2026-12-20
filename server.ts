import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import type { LeaMessage, MatchItem, PaymentSubmission, TvbetRound, VipTier } from './src/types.ts';
import {
  getOrCreateUser,
  issuePhoneOtp,
  readStore,
  registerOrConnectPhoneAccount,
  updateUser,
  upgradeUserVip,
  verifyPhoneOtp,
  writeStore,
} from './server/store.ts';
import { buildLiveSignals, getMatches, warmMatchesCache } from './server/matchesService.ts';
import { getFlashscoreNews, warmNewsCache } from './server/newsService.ts';
import {
  analyzeMatchWithGemini,
  chatWithLea,
  generateTargetCouponWithGemini,
  verifyPaymentScreenshotWithGemini,
} from './server/geminiService.ts';

const PORT = Number(process.env.PORT) || 3000;
const VIP_CODE_DIGEST = '28644d49312e15ddff756b4ad88852aeabad92c3a128fc452b8c1c36d2adfdea';

function getClientId(req: express.Request): string {
  const headerId = req.header('x-vektor-client');
  const queryId = typeof req.query.clientId === 'string' ? req.query.clientId : '';
  const bodyId =
    req.body && typeof req.body.clientId === 'string' ? req.body.clientId : '';
  return (headerId || queryId || bodyId || 'guest-default').slice(0, 80);
}

function isVipActive(tier: VipTier): boolean {
  return tier !== 'free';
}

function isProActive(tier: VipTier): boolean {
  return tier === 'pro' || tier === 'elite' || tier === 'vip_30';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vektor-sport-api', timestamp: new Date().toISOString() });
  });

  app.get('/api/bootstrap', async (req, res) => {
    try {
      const clientId = getClientId(req);
      const user = getOrCreateUser(clientId);
      const store = readStore();
      const [{ matches, feedStatus }, news] = await Promise.all([
        getMatches('all', 'all'),
        getFlashscoreNews(),
      ]);
      const signals = buildLiveSignals(
        matches,
        isVipActive(user.vipTier),
        isProActive(user.vipTier)
      );
      res.json({
        user,
        payments: store.payments.slice(0, 10),
        matches,
        feedStatus,
        signals,
        newsItems: news.items,
        newsLive: news.liveFeed,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors du chargement initial.',
      });
    }
  });

  app.get('/api/matches', async (req, res) => {
    try {
      const sport = typeof req.query.sport === 'string' ? req.query.sport : 'all';
      const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all';
      const result = await getMatches(sport, mode);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors du chargement des matchs.',
      });
    }
  });

  app.get('/api/signals', async (req, res) => {
    try {
      const clientId = getClientId(req);
      const user = getOrCreateUser(clientId);
      const { matches, feedStatus } = await getMatches('all', 'all');
      const signals = buildLiveSignals(
        matches,
        isVipActive(user.vipTier),
        isProActive(user.vipTier)
      );
      res.json({
        signals,
        vipTier: user.vipTier,
        feedStatus,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la détection des signaux.',
      });
    }
  });

  app.get('/api/history', (req, res) => {
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const store = readStore();
    const all = store.history;
    const wins = all.filter((h) => h.status === 'gagne').length;
    const losses = all.filter((h) => h.status === 'perdu').length;
    const refunded = all.filter((h) => h.status === 'rembourse').length;
    const decisive = wins + losses;
    const successRate = decisive > 0 ? Math.round((wins / decisive) * 100) : 68;

    const items =
      filter === 'all' ? all : all.filter((h) => h.status === filter);

    res.json({
      items,
      stats: {
        total: all.length,
        wins,
        losses,
        refunded,
        successRate,
      },
    });
  });

  app.get('/api/news/flashscore', async (_req, res) => {
    try {
      const news = await getFlashscoreNews();
      res.json(news);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Impossible de récupérer Flashscore Actualités.',
      });
    }
  });

  app.get('/api/tvbet', (_req, res) => {
    const store = readStore();
    const history = store.tvbetHistory;
    const pokerCount = history.filter((r) => r.game === 'Poker').length;
    const wheelCount = history.filter((r) => r.game === 'Wheel').length;
    res.json({
      history,
      analysis: {
        pokerHotSeat: 'Joueur 4 / Couleur haute (34% sur les 12 derniers tours)',
        wheelHotSector: 'Secteurs 1-14 Rouge / Pair (cote moyenne 2.45)',
        totalLogged: history.length,
        pokerCount,
        wheelCount,
      },
    });
  });

  app.post('/api/tvbet/log', (req, res) => {
    const { game, resultLabel, winningOdd } = req.body ?? {};
    if (game !== 'Poker' && game !== 'Wheel') {
      return res.status(400).json({ error: 'Jeu TVbet invalide.' });
    }
    const store = readStore();
    const num = Math.floor(10000 + Math.random() * 89999);
    const prefix = game === 'Poker' ? 'PK' : 'WH';
    const entry: TvbetRound = {
      id: `tv-${Date.now()}`,
      game,
      roundNumber: `#${prefix}-${num}`,
      resultLabel: String(resultLabel || (game === 'Poker' ? 'Main Joueur 4 · Paire' : 'Secteur 12 · Rouge')).slice(0, 80),
      winningOdd: Number(Math.max(1.1, Math.min(40, Number(winningOdd) || 2.35)).toFixed(2)),
      codeSignature: `TVB-${prefix}-${num}`,
      timestamp: 'À l’instant',
    };
    store.tvbetHistory = [entry, ...store.tvbetHistory].slice(0, 24);
    writeStore(store);
    res.json({ entry, history: store.tvbetHistory });
  });

  app.get('/api/profile', (req, res) => {
    const clientId = getClientId(req);
    const user = getOrCreateUser(clientId);
    const store = readStore();
    res.json({
      user,
      payments: store.payments.slice(0, 10),
    });
  });

  app.post('/api/profile', (req, res) => {
    const clientId = getClientId(req);
    const { phone, countryCode, authChannel, connectedWithPhone, name, preferences } = req.body ?? {};
    const updated = updateUser(clientId, (user) => ({
      ...user,
      phone: phone === null ? null : typeof phone === 'string' ? phone.trim().slice(0, 30) || null : user.phone,
      countryCode: typeof countryCode === 'string' ? countryCode.trim().slice(0, 8) || user.countryCode : user.countryCode,
      authChannel: authChannel === 'sms' || authChannel === 'whatsapp' ? authChannel : user.authChannel,
      connectedWithPhone:
        typeof connectedWithPhone === 'boolean'
          ? connectedWithPhone
          : user.connectedWithPhone,
      name: typeof name === 'string' ? name.trim().slice(0, 60) || user.name : user.name,
      preferences: preferences ? { ...user.preferences, ...preferences } : user.preferences,
    }));
    res.json({ user: updated });
  });

  app.post('/api/auth/phone/send-code', (req, res) => {
    const clientId = getClientId(req);
    const { countryCode, phone, channel } = req.body ?? {};
    const authChannel = channel === 'sms' ? 'sms' : 'whatsapp';
    const result = issuePhoneOtp({
      clientId,
      countryCode: typeof countryCode === 'string' ? countryCode : '+223',
      rawPhone: typeof phone === 'string' ? phone : '',
      channel: authChannel,
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({
      success: true,
      normalizedPhone: result.normalizedPhone,
      channel: result.channel,
      expiresInSeconds: result.expiresInSeconds,
      deliveryCode: result.deliveryCode,
      message: `Code à 6 chiffres envoyé à ${result.normalizedPhone} via ${result.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}.`,
    });
  });

  app.post('/api/auth/phone/verify-code', (req, res) => {
    const clientId = getClientId(req);
    const { countryCode, phone, code } = req.body ?? {};
    const result = verifyPhoneOtp({
      clientId,
      countryCode: typeof countryCode === 'string' ? countryCode : '+223',
      rawPhone: typeof phone === 'string' ? phone : '',
      code: typeof code === 'string' ? code : '',
    });
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({
      verified: true,
      normalizedPhone: result.normalizedPhone,
      channel: result.channel,
      message: `Numéro ${result.normalizedPhone} vérifié. Finalisez l’étape 5 pour débloquer l’analyse.`,
    });
  });

  app.post('/api/auth/phone', (req, res) => {
    const clientId = getClientId(req);
    const { mode, countryCode, phone, pin, channel } = req.body ?? {};
    if (mode !== 'register' && mode !== 'login') {
      return res.status(400).json({ error: 'Mode invalide (register ou login requis).' });
    }
    const authChannel = channel === 'sms' ? 'sms' : 'whatsapp';
    const result = registerOrConnectPhoneAccount({
      clientId,
      mode,
      countryCode: typeof countryCode === 'string' ? countryCode : '+223',
      rawPhone: typeof phone === 'string' ? phone : '',
      pin: typeof pin === 'string' ? pin : '',
      channel: authChannel,
    });

    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json({ user: result.user, message: result.message });
  });

  app.post('/api/auth/phone/logout', (req, res) => {
    const clientId = getClientId(req);
    const updated = updateUser(clientId, (user) => ({
      ...user,
      phone: null,
      connectedWithPhone: false,
      phoneVerified: false,
      analysisUnlocked: false,
      name: 'Parieur Vektor',
      vipTier: 'free',
      vipExpiresAt: null,
    }));
    res.json({ user: updated });
  });

  app.post('/api/vip/activate', (req, res) => {
    const clientId = getClientId(req);
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const requestedPlan = typeof req.body?.plan === 'string' ? req.body.plan : 'vip_30';

    if (!rawCode || rawCode.length < 4) {
      return res.status(400).json({ error: 'Veuillez saisir un code d’activation valide.' });
    }

    const digest = crypto.createHash('sha256').update(rawCode).digest('hex');
    const envCodes = (process.env.VIP_ACCESS_CODE || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    const matchesEnv = envCodes.includes(rawCode);
    const matchesMaster = digest === VIP_CODE_DIGEST;

    if (!matchesEnv && !matchesMaster) {
      return res.status(403).json({
        error: 'Code VIP invalide ou expiré. Vérifiez votre code auprès de @djinvektor ou @DjinPCS.',
      });
    }

    let tier: VipTier = 'vip_30';
    let days = 30;
    if (requestedPlan === 'vip_14') {
      tier = 'vip_14';
      days = 14;
    } else if (requestedPlan === 'pro') {
      tier = 'pro';
      days = 30;
    } else if (requestedPlan === 'elite') {
      tier = 'elite';
      days = 30;
    } else if (matchesMaster) {
      tier = 'pro';
      days = 30;
    }

    const user = upgradeUserVip(clientId, tier, days);
    res.json({
      success: true,
      message: `Formule ${tier.toUpperCase()} activée côté serveur pour ${days} jours.`,
      user,
    });
  });

  app.post('/api/vip/verify-payment', async (req, res) => {
    try {
      const clientId = getClientId(req);
      const {
        operator,
        planId,
        reference,
        amountFcfa,
        screenshotBase64,
        screenshotMimeType,
      } = req.body ?? {};

      if (operator !== 'wave' && operator !== 'moov') {
        return res.status(400).json({ error: 'Opérateur invalide (Wave ou Moov Money requis).' });
      }
      const cleanRef = String(reference || '').trim().toUpperCase();
      if (cleanRef.length < 5) {
        return res.status(400).json({ error: 'Référence de transaction Wave/Moov trop courte.' });
      }

      const amount = Number(amountFcfa) || 5000;
      const store = readStore();

      if (store.usedReferences.includes(cleanRef)) {
        return res.status(409).json({
          error: 'Cette référence de transaction a déjà été soumise. Utilisez une référence unique.',
        });
      }

      let status: 'valide' | 'en_attente' = 'en_attente';
      let aiNotes =
        'Référence unique enregistrée. Statut en attente de vérification de capture vers le 223 96158059.';

      if (typeof screenshotBase64 === 'string' && screenshotBase64.length > 100) {
        try {
          const inspection = await verifyPaymentScreenshotWithGemini(
            screenshotBase64,
            String(screenshotMimeType || 'image/jpeg'),
            operator,
            amount,
            cleanRef
          );
          status = inspection.status;
          aiNotes = inspection.notes;
        } catch (aiErr) {
          status = 'en_attente';
          aiNotes =
            aiErr instanceof Error
              ? `Référence unique enregistrée — scan IA indisponible (${aiErr.message}). Dossier placé en attente.`
              : 'Dossier placé en attente de contrôle.';
        }
      }

      const submission: PaymentSubmission = {
        id: `pay-${Date.now()}`,
        operator,
        reference: cleanRef,
        amountFcfa: amount,
        planId: String(planId || 'vip_14'),
        status,
        aiNotes,
        createdAt: new Date().toISOString(),
      };

      store.usedReferences.push(cleanRef);
      store.payments = [submission, ...store.payments].slice(0, 30);
      writeStore(store);

      let updatedUser = getOrCreateUser(clientId);
      if (status === 'valide') {
        const tierMap: Record<string, { tier: VipTier; days: number }> = {
          vip_14: { tier: 'vip_14', days: 14 },
          vip_30: { tier: 'vip_30', days: 30 },
          pro: { tier: 'pro', days: 30 },
          elite: { tier: 'elite', days: 30 },
        };
        const chosen = tierMap[submission.planId] ?? { tier: 'vip_14', days: 14 };
        updatedUser = upgradeUserVip(clientId, chosen.tier, chosen.days);
      }

      res.json({
        submission,
        user: updatedUser,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la vérification du paiement.',
      });
    }
  });

  app.post('/api/ai/analyze-match', async (req, res) => {
    try {
      const clientId = getClientId(req);
      const user = getOrCreateUser(clientId);
      if (!user.analysisUnlocked) {
        return res.status(403).json({
          error: 'Complétez les 5 étapes obligatoires (code WhatsApp/SMS + PIN) pour débloquer l’analyse.',
        });
      }
      const match = req.body?.match as MatchItem | undefined;
      if (!match || !match.team1 || !match.team2) {
        return res.status(400).json({ error: 'Données du match manquantes.' });
      }
      const result = await analyzeMatchWithGemini(match, isVipActive(user.vipTier));
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de l’analyse IA.',
      });
    }
  });

  app.post('/api/ai/lea-chat', async (req, res) => {
    try {
      const clientId = getClientId(req);
      const user = getOrCreateUser(clientId);
      if (!user.analysisUnlocked) {
        return res.status(403).json({
          error: 'Complétez les 5 étapes obligatoires pour accéder à Léa.',
        });
      }
      const match = (req.body?.match as MatchItem | null) ?? null;
      const history = Array.isArray(req.body?.history)
        ? (req.body.history as LeaMessage[])
        : [];
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!message) {
        return res.status(400).json({ error: 'Veuillez écrire une question pour Léa.' });
      }
      const reply = await chatWithLea(match, history, message, isVipActive(user.vipTier));
      res.json({ reply, timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Léa est temporairement indisponible.',
      });
    }
  });

  app.post('/api/ai/coupon-generate', async (req, res) => {
    try {
      const count = Number(req.body?.count) || 3;
      const targetOdd = Number(req.body?.targetOdd) || 10;
      const { matches } = await getMatches('all', 'all');
      const generated = await generateTargetCouponWithGemini(matches, count, targetOdd);
      res.json(generated);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la génération du coupon.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API introuvable.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur interne du serveur API.',
      });
    }
    next(err);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Vektor Sport server listening on http://0.0.0.0:${PORT}`);
    warmMatchesCache();
    warmNewsCache();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
