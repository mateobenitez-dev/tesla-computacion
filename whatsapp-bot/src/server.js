// Servidor HTTP del webhook de WhatsApp Cloud API.
import http from 'node:http';
import { config, missingCredentials } from './config.js';
import { Store } from './store.js';
import { loadExcluded } from './rules.js';
import { createWhatsApp, verifySignature, parseWebhook } from './whatsapp.js';
import { createResponder } from './llm.js';
import { createBot, createNotifier } from './bot.js';
import { createCatalog } from './catalog.js';
import { handleAdmin } from './admin-api.js';

const log = {
  info: (...a) => console.log(new Date().toISOString(), ...a),
  warn: (...a) => console.warn(new Date().toISOString(), ...a),
  error: (...a) => console.error(new Date().toISOString(), ...a),
};

export function createApp(overrides = {}) {
  const cfg = { ...config, ...overrides.config };
  const store = overrides.store || new Store(cfg.paths.store);
  let excluded = loadExcluded(cfg.paths.excluded);
  const whatsapp = overrides.whatsapp || createWhatsApp(cfg, log);
  const respond = overrides.respond || createResponder(cfg, createCatalog(cfg, log));
  const notify = overrides.notify || createNotifier(cfg, log);
  const bot = createBot({ config: cfg, store, excluded: () => excluded, whatsapp, respond, notify, log });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (await handleAdmin(req, res, url, { config: cfg, store, getFileExcluded: () => excluded })) return;

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, dryRun: cfg.dryRun, mockLlm: cfg.mockLlm, missing: missingCredentials() }));
    }

    // Verificación del webhook que hace Meta al configurarlo.
    if (req.method === 'GET' && url.pathname === '/webhook') {
      const ok = url.searchParams.get('hub.mode') === 'subscribe' && cfg.waVerifyToken && url.searchParams.get('hub.verify_token') === cfg.waVerifyToken;
      res.writeHead(ok ? 200 : 403);
      return res.end(ok ? url.searchParams.get('hub.challenge') : 'forbidden');
    }

    if (req.method === 'POST' && url.pathname === '/webhook') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks);
      const allowUnsigned = cfg.dryRun && !cfg.waAppSecret; // solo para pruebas locales
      if (!allowUnsigned && !verifySignature(raw, req.headers['x-hub-signature-256'], cfg.waAppSecret)) {
        res.writeHead(401);
        return res.end('bad signature');
      }
      res.writeHead(200);
      res.end('ok'); // Meta espera 200 rápido; procesamos después.
      let payload;
      try {
        payload = JSON.parse(raw.toString('utf8'));
      } catch {
        return;
      }
      for (const ev of parseWebhook(payload)) await bot.handleEvent(ev);
      return;
    }

    res.writeHead(404);
    res.end();
  });

  return { server, store, bot, reloadExcluded: () => (excluded = loadExcluded(cfg.paths.excluded)) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = createApp();
  const missing = missingCredentials();
  app.server.listen(config.port, () => {
    log.info(`Bot escuchando en http://localhost:${config.port}  (DRY_RUN=${config.dryRun}, MOCK_LLM=${config.mockLlm})`);
    if (missing.length) log.warn(`Faltan credenciales: ${missing.join(', ')}. Modo prueba: no se conecta a cuentas reales.`);
  });
  // Recarga la lista de excluidos cada minuto (editar el archivo no requiere reiniciar).
  setInterval(app.reloadExcluded, 60_000).unref();
  const stop = () => {
    app.store.flush();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
