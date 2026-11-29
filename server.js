// Spooner Garage production server for the Home Assistant App.
//
// Why a custom server instead of `next start`:
//  1. Ingress path. HA serves the Garage under /api/hassio_ingress/<token>/. Next.js
//     bakes basePath in at build time, so the image is built with a placeholder.
//     At start-up we look up the real ingress path from the Supervisor and swap it
//     into a working copy of the build (.next-template -> .next).
//  2. Prefix. The Supervisor strips the ingress prefix before proxying, so we add
//     it back to each request URL; Next then routes it under basePath as usual.
//  3. Trust. Only the Supervisor (172.30.32.2) may send X-Remote-User-* identity
//     headers or reach the UI. Everything else gets those headers stripped and can
//     only reach the token-protected integration API under /api/ha/.
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');

const PLACEHOLDER = '/__sg_base_path_placeholder__';
const ROOT = __dirname;
const TEMPLATE_DIR = path.join(ROOT, '.next-template');
const BUILD_DIR = path.join(ROOT, '.next');
const MARKER = path.join(BUILD_DIR, '.sg-base-path');
const PORT = Number(process.env.PORT || 3000);
const SUPERVISOR_URL = (process.env.SUPERVISOR_URL || 'http://supervisor').replace(/\/$/, '');
const TRUSTED = new Set(
  (process.env.SG_TRUSTED_PROXIES || '172.30.32.2')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
const ALLOW_DIRECT = process.env.SG_ALLOW_DIRECT === '1'; // local testing only
const IDENTITY_HEADERS = ['x-remote-user-id', 'x-remote-user-name', 'x-remote-user-display-name', 'x-remote-user-groups'];
const REWRITE_EXT = new Set(['.js', '.json', '.html', '.rsc', '.body', '.meta', '.txt', '.css']);

const log = (...a) => console.log('[spooner-garage]', ...a);

function normalizeIp(ip) {
  if (!ip) return '';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

async function supervisorIngressEntry() {
  const token = process.env.SUPERVISOR_TOKEN;
  if (!token) return null;
  for (let attempt = 0; attempt < 5; attempt++) {
    for (const p of ['/apps/self/info', '/addons/self/info']) {
      try {
        const res = await fetch(SUPERVISOR_URL + p, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) continue;
        const body = await res.json();
        const entry = body && body.data && body.data.ingress_entry;
        if (entry) return String(entry).replace(/\/+$/, '');
      } catch (e) {
        /* try the next endpoint / attempt */
      }
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  return null;
}

function rewriteTree(dir, base) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'cache') continue;
      rewriteTree(p, base);
    } else if (REWRITE_EXT.has(path.extname(entry.name))) {
      const text = fs.readFileSync(p, 'utf8');
      if (text.includes(PLACEHOLDER)) fs.writeFileSync(p, text.split(PLACEHOLDER).join(base));
    }
  }
}

/** Make .next match `base`, from the pristine template build. */
function prepareBuild(base) {
  if (!fs.existsSync(TEMPLATE_DIR)) {
    // Not a placeholder build (e.g. a local `next build`): use .next as-is.
    return;
  }
  try {
    if (fs.readFileSync(MARKER, 'utf8') === base) return;
  } catch {
    /* no marker yet */
  }
  const started = Date.now();
  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
  fs.cpSync(TEMPLATE_DIR, BUILD_DIR, { recursive: true });
  rewriteTree(BUILD_DIR, base);
  fs.writeFileSync(MARKER, base);
  log(`prepared build for base path "${base || '/'}" in ${Date.now() - started} ms`);
}

let handlerPromise = null;
let activeBase = null;

function startNext(base) {
  if (handlerPromise) return handlerPromise;
  activeBase = base;
  prepareBuild(base);
  process.env.SG_BASE_PATH = base; // read by next.config.js
  const next = require('next');
  const app = next({ dev: false, dir: ROOT, hostname: '0.0.0.0', port: PORT });
  handlerPromise = app.prepare().then(() => app.getRequestHandler());
  return handlerPromise;
}

async function main() {
  let base = process.env.SG_BASE_PATH_OVERRIDE;
  if (base === undefined) {
    if (process.env.SUPERVISOR_TOKEN) {
      base = await supervisorIngressEntry();
      if (base) log(`ingress path: ${base}`);
      else log('could not read the ingress path from the Supervisor; will learn it from the first request');
    } else {
      base = '';
    }
  }
  if (base !== null && base !== undefined) startNext(base);

  const server = http.createServer(async (req, res) => {
    const remote = normalizeIp(req.socket.remoteAddress);
    const trusted = TRUSTED.has(remote);
    if (!trusted) {
      for (const h of IDENTITY_HEADERS) delete req.headers[h];
      delete req.headers['x-ingress-path'];
    }

    const url = req.url || '/';
    const isIntegrationApi = url.startsWith('/api/ha/');
    if (!trusted && !isIntegrationApi && !ALLOW_DIRECT) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Spooner Garage is only reachable through Home Assistant (open "Garage" in the sidebar).\n');
      return;
    }

    const ingressPath = trusted ? String(req.headers['x-ingress-path'] || '').replace(/\/+$/, '') : '';
    if (!handlerPromise) {
      if (!ingressPath) {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '5' });
        res.end('Spooner Garage is starting…\n');
        return;
      }
      log(`ingress path (from request): ${ingressPath}`);
      startNext(ingressPath);
    } else if (ingressPath && ingressPath !== activeBase) {
      // The ingress path changed (e.g. the App was reinstalled). Restart to rebuild for it.
      log(`ingress path changed from ${activeBase} to ${ingressPath}; restarting`);
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '10' });
      res.end('Spooner Garage is restarting…\n');
      setTimeout(() => process.exit(1), 200);
      return;
    }

    // Server Actions compare Origin with the (forwarded) host as a CSRF check. Behind
    // HA ingress the browser is already authenticated by HA's ingress session, so align them.
    if (trusted && req.headers.origin) {
      try {
        req.headers['x-forwarded-host'] = new URL(req.headers.origin).host;
      } catch {
        /* ignore a malformed Origin */
      }
    }

    try {
      const handle = await handlerPromise;
      req.url = activeBase + url;
      await handle(req, res);
    } catch (e) {
      console.error('[spooner-garage] request failed:', e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });

  server.listen(PORT, '0.0.0.0', () => log(`listening on :${PORT}`));

  const shutdown = () => {
    log('shutting down');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => {
  console.error('[spooner-garage] fatal:', e);
  process.exit(1);
});
