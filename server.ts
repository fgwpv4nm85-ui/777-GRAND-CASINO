import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getMemberProfileByUid,
  getOrCreateUser,
  getPolicyAcceptancesForUid,
  getPublishedLegalPolicies,
  getSpinRecordsForUid,
  insertPolicyAcceptanceForUid,
  insertSpinRecordForUid,
  updateMemberProfileByUid,
} from './src/db/users.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_BALANCE_CENTS = 1_000_000_000_000;
const MAX_WINS_CENTS = 10_000_000_000_000;
const MAX_SPINS = 100_000_000;
const MAX_TICKETS = 100_000;
const MAX_CLOCK_SKEW_MS = 300_000;

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_VERSION_REGEX = /^[a-zA-Z0-9._-]{1,32}$/;

function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function isValidTier(value: unknown): value is 'none' | 'small' | 'big' | 'mega' | 'jackpot' {
  return (
    value === 'none' ||
    value === 'small' ||
    value === 'big' ||
    value === 'mega' ||
    value === 'jackpot'
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/legal/policies', async (_req, res) => {
    try {
      const policies = await getPublishedLegalPolicies();
      res.json({ policies });
    } catch (error: unknown) {
      console.error('Failed to fetch legal policies:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch legal policies';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/member/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      await getOrCreateUser(uid, email, displayName);
      const profile = await getMemberProfileByUid(uid);
      res.json({ profile });
    } catch (error: unknown) {
      console.error('Failed to load member profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to load member profile';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/member/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const body = (req.body ?? {}) as Record<string, unknown>;
      const nowMax = Date.now() + MAX_CLOCK_SKEW_MS;

      const profile = await updateMemberProfileByUid(uid, email, {
        displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
        cashBalanceCents: clampInt(body.cashBalanceCents, 0, MAX_BALANCE_CENTS, 100_000),
        fictiveCoins: clampInt(body.fictiveCoins, 0, MAX_BALANCE_CENTS, 10_000),
        totalSpins: clampInt(body.totalSpins, 0, MAX_SPINS, 0),
        totalWinsCents: clampInt(body.totalWinsCents, 0, MAX_WINS_CENTS, 0),
        biggestWinCents: clampInt(body.biggestWinCents, 0, MAX_BALANCE_CENTS, 0),
        bonusTickets: clampInt(body.bonusTickets, 0, MAX_TICKETS, 2),
        freeSpinsRemaining: clampInt(body.freeSpinsRemaining, 0, MAX_TICKETS, 0),
        lastHourlyClaimMs: clampInt(body.lastHourlyClaimMs, 0, nowMax, 0),
        theme: body.theme === 'light' ? 'light' : 'dark',
      });

      res.json({ profile });
    } catch (error: unknown) {
      console.error('Failed to update member profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to update member profile';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/member/spins', requireAuth, async (req: AuthRequest, res) => {
    try {
      const spins = await getSpinRecordsForUid(req.user!.uid);
      res.json({ spins });
    } catch (error: unknown) {
      console.error('Failed to load spin history:', error);
      const message = error instanceof Error ? error.message : 'Failed to load spin history';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/member/spins', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const body = (req.body ?? {}) as Record<string, unknown>;

      if (typeof body.id !== 'string' || !VALID_ID_REGEX.test(body.id)) {
        res.status(400).json({ error: 'Invalid spin record ID' });
        return;
      }
      if (!isValidTier(body.tier)) {
        res.status(400).json({ error: 'Invalid win tier' });
        return;
      }

      const nowMax = Date.now() + MAX_CLOCK_SKEW_MS;
      const saved = await insertSpinRecordForUid(uid, email, {
        id: body.id,
        timestampMs: clampInt(body.timestampMs, 0, nowMax, Date.now()),
        walletMode: body.walletMode === 'coins' ? 'coins' : 'cash',
        activeLines: clampInt(body.activeLines, 1, 100, 100),
        betLevel: clampInt(body.betLevel, 1, 25, 1),
        totalBetCents: clampInt(body.totalBetCents, 0, 100_000, 0),
        totalWinCents: clampInt(body.totalWinCents, 0, MAX_BALANCE_CENTS, 0),
        tier: body.tier,
        isFreeSpin: Boolean(body.isFreeSpin),
        lineWinCount: clampInt(body.lineWinCount, 0, 100, 0),
        freeSpinsAwarded: clampInt(body.freeSpinsAwarded, 0, 100, 0),
        bonusTicketsAwarded: clampInt(body.bonusTicketsAwarded, 0, 10, 0),
      });

      res.status(saved ? 201 : 200).json({ spin: saved });
    } catch (error: unknown) {
      console.error('Failed to save spin record:', error);
      const message = error instanceof Error ? error.message : 'Failed to save spin record';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/member/policy-acceptances', requireAuth, async (req: AuthRequest, res) => {
    try {
      const acceptances = await getPolicyAcceptancesForUid(req.user!.uid);
      res.json({ acceptances });
    } catch (error: unknown) {
      console.error('Failed to load policy acceptances:', error);
      const message = error instanceof Error ? error.message : 'Failed to load policy acceptances';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/member/policy-acceptances', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const body = (req.body ?? {}) as Record<string, unknown>;

      if (
        body.acceptedTerms !== true ||
        body.acceptedPrivacy !== true ||
        body.acceptedVirtualOnly !== true
      ) {
        res.status(400).json({ error: 'All policy acknowledgments are required' });
        return;
      }

      const policyVersion =
        typeof body.policyVersion === 'string' && VALID_VERSION_REGEX.test(body.policyVersion)
          ? body.policyVersion
          : null;
      if (!policyVersion) {
        res.status(400).json({ error: 'Invalid policy version' });
        return;
      }

      const safeId =
        typeof body.id === 'string' && VALID_ID_REGEX.test(body.id)
          ? body.id
          : `pa_${policyVersion.replace(/\./g, '_')}_${Date.now()}`;

      const saved = await insertPolicyAcceptanceForUid(uid, email, safeId, policyVersion);
      res.status(saved ? 201 : 200).json({ acceptance: saved });
    } catch (error: unknown) {
      console.error('Failed to record policy acceptance:', error);
      const message = error instanceof Error ? error.message : 'Failed to record policy acceptance';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
