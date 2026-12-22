import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, 'public');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers (kept iframe-friendly for preview environment)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
  next();
});

// Check whether real external Jobber integration secrets are configured server-side
function isJobberConfigured() {
  return Boolean(
    process.env.JOBBER_CLIENT_ID &&
    process.env.JOBBER_CLIENT_SECRET &&
    process.env.JOBBER_API_URL
  );
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'pocketoffline', timestamp: new Date().toISOString() });
});

app.get('/api/sync/status', (req, res) => {
  const configured = isJobberConfigured();
  res.json({
    configured,
    mode: configured ? 'remote-api' : 'local-outbox',
    provider: configured ? 'Jobber API (Configured)' : 'Local Outbox Adapter (Jobber credentials not set)'
  });
});

// Explicit integration endpoint — never fakes external sync when unconfigured
app.post('/api/sync/push', (req, res) => {
  if (!isJobberConfigured()) {
    return res.status(501).json({
      ok: false,
      error: 'External Jobber sync is not configured. Set JOBBER_CLIENT_ID, JOBBER_CLIENT_SECRET, and JOBBER_API_URL on the server.'
    });
  }
  const op = req.body;
  const idempotencyKey = req.header('Idempotency-Key');
  if (!op || typeof op !== 'object' || !op.opId || !op.type || !idempotencyKey) {
    return res.status(400).json({ ok: false, error: 'Invalid sync payload or missing Idempotency-Key header.' });
  }
  // Placeholder for verified OAuth token + GraphQL mutation forwarding to JOBBER_API_URL
  return res.status(501).json({
    ok: false,
    error: 'Jobber OAuth token exchange and GraphQL mutation mapping must be connected before live remote sync.'
  });
});

app.use(express.static(publicDir, {
  dotfiles: 'ignore',
  etag: true
}));

// Express 5 safe GET fallback for SPA/app shell navigation + JSON 404 for unknown API routes
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ ok: false, error: 'API route not found.' });
  }
  if (req.method === 'GET') {
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  return res.status(405).json({ ok: false, error: 'Method not allowed.' });
});

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isMainModule && !process.env.VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`PocketOffline listening on http://${HOST}:${PORT}`);
  });
}

export default app;
