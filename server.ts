import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.resolve(__dirname, 'dist');
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.argv.includes('--prod') && fs.existsSync(DIST_DIR));

// Ephemeral in-memory HMAC key (or configured SESSION_SECRET) for bearer tokens
const TOKEN_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

// Rate limiter per IP for /api/vault/verify
const attemptTracker = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 5 * 60 * 1000;

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function signSessionToken(): string {
  const payload = JSON.stringify({
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
    nonce: crypto.randomBytes(12).toString('hex'),
  });
  const b64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(b64)
    .digest('base64url');
  return `${b64}.${sig}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/vault/status', (_req: Request, res: Response) => {
    const envPasscode = (process.env.VAULT_PASSCODE || '').trim();
    res.json({
      envPasscodeConfigured: envPasscode.length > 0,
    });
  });

  app.post('/api/vault/verify', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = attemptTracker.get(ip);

    if (record && record.resetAt > now && record.count >= MAX_ATTEMPTS) {
      res.status(429).json({
        ok: false,
        error: 'Too many passcode attempts. Please wait a few minutes and try again.',
      });
      return;
    }

    const passcode =
      typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';

    if (
      !passcode ||
      passcode.length < 6 ||
      passcode.length > 32 ||
      /\s/.test(passcode)
    ) {
      res.status(400).json({
        ok: false,
        error: 'Passkey must be 6 to 32 characters without spaces.',
      });
      return;
    }

    const envPasscode = (process.env.VAULT_PASSCODE || '').trim();
    if (!envPasscode) {
      res.json({
        ok: true,
        mode: 'client_vault',
        token: signSessionToken(),
      });
      return;
    }

    const a = sha256Buffer(passcode);
    const b = sha256Buffer(envPasscode);
    const match = crypto.timingSafeEqual(a, b);

    if (!match) {
      if (!record || record.resetAt <= now) {
        attemptTracker.set(ip, { count: 1, resetAt: now + WINDOW_MS });
      } else {
        record.count += 1;
      }
      res.status(401).json({
        ok: false,
        error: 'Incorrect vault passkey.',
      });
      return;
    }

    attemptTracker.delete(ip);
    res.json({
      ok: true,
      mode: 'server_and_client',
      token: signSessionToken(),
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Family Finance Manager server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
