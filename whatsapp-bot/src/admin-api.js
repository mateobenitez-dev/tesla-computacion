// API privada para el panel de administración (pestaña "Bot" del admin de la web).
// Se activa solo si BOT_ADMIN_TOKEN está definido, y cada pedido debe traer
// "Authorization: Bearer <BOT_ADMIN_TOKEN>". La web la llama desde el servidor, nunca desde el navegador.
import crypto from 'node:crypto';
import { normalizeNumber } from './rules.js';

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function authorized(req, token) {
  if (!token) return false;
  const header = String(req.headers.authorization || '');
  const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
  const expected = Buffer.from(token);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 64 * 1024) throw new Error('body too large');
    chunks.push(c);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function chatSummary(waId, c, now) {
  const last = c.messages.at(-1);
  return {
    waId,
    name: c.name || null,
    firstSeen: c.firstSeen,
    lastAt: last?.ts || c.firstSeen,
    lastText: last ? last.text.slice(0, 140) : '',
    lastRole: last?.role || null,
    messages: c.messages.length,
    handoff: c.handoff || null,
    paused: c.paused && (!c.paused.until || c.paused.until > now) ? c.paused : null,
  };
}

/**
 * Devuelve true si atendió el pedido (ruta /admin/...), false si no corresponde.
 */
export async function handleAdmin(req, res, url, { config, store, getFileExcluded }) {
  if (!url.pathname.startsWith('/admin/')) return false;
  if (!config.adminToken) {
    send(res, 404, { error: 'API de admin desactivada (falta BOT_ADMIN_TOKEN)' });
    return true;
  }
  if (!authorized(req, config.adminToken)) {
    send(res, 401, { error: 'No autorizado' });
    return true;
  }

  const parts = url.pathname.split('/').filter(Boolean).slice(1); // sin "admin"
  const now = Date.now();

  try {
    // GET /admin/state
    if (req.method === 'GET' && parts[0] === 'state' && parts.length === 1) {
      const chats = Object.entries(store.data.chats).map(([n, c]) => chatSummary(n, c, now));
      chats.sort((a, b) => b.lastAt - a.lastAt);
      const spend = store.monthSpend();
      send(res, 200, {
        enabled: store.isEnabled(),
        dryRun: config.dryRun,
        provider: config.llmProvider,
        model: config.model,
        month: store.monthKey(),
        spend: { usd: spend.usd, calls: spend.calls },
        monthlyBudgetUsd: config.monthlyBudgetUsd,
        excluded: [
          ...[...getFileExcluded()].map((n) => ({ number: n, note: 'archivo excluded-numbers.txt', source: 'archivo', removable: false })),
          ...Object.entries(store.data.excluded || {}).map(([n, e]) => ({ number: n, note: e.note || '', source: 'panel', at: e.at, removable: true })),
        ],
        knownCount: Object.keys(store.data.knownNumbers || {}).length,
        pending: chats.filter((c) => c.handoff),
        paused: chats.filter((c) => c.paused),
        recent: chats.slice(0, 50),
      });
      return true;
    }

    // GET /admin/chats/:waId
    if (req.method === 'GET' && parts[0] === 'chats' && parts.length === 2) {
      const id = normalizeNumber(parts[1]);
      const c = store.data.chats[id];
      if (!c) return send(res, 404, { error: 'Chat no encontrado' }), true;
      send(res, 200, { ...chatSummary(id, c, now), history: c.messages.slice(-100) });
      return true;
    }

    // POST /admin/chats/:waId/resume | /pause
    if (req.method === 'POST' && parts[0] === 'chats' && parts.length === 3 && ['resume', 'pause'].includes(parts[2])) {
      const id = normalizeNumber(parts[1]);
      if (!store.hasChat(id)) return send(res, 404, { error: 'Chat no encontrado' }), true;
      if (parts[2] === 'resume') store.resume(id);
      else store.pause(id, 0, 'pausado_desde_panel');
      store.flush();
      send(res, 200, { success: true });
      return true;
    }

    // POST /admin/enabled  { enabled: boolean }
    if (req.method === 'POST' && parts[0] === 'enabled' && parts.length === 1) {
      const body = await readJson(req);
      if (typeof body.enabled !== 'boolean') return send(res, 400, { error: 'enabled debe ser true o false' }), true;
      store.setEnabled(body.enabled);
      store.flush();
      send(res, 200, { success: true, enabled: store.isEnabled() });
      return true;
    }

    // POST /admin/excluded  { number, note? }
    if (req.method === 'POST' && parts[0] === 'excluded' && parts.length === 1) {
      const body = await readJson(req);
      const n = normalizeNumber(body.number);
      if (n.length < 8 || n.length > 15) return send(res, 400, { error: 'Número inválido' }), true;
      store.addExcluded(n, String(body.note || '').slice(0, 80));
      store.flush();
      send(res, 200, { success: true, number: n });
      return true;
    }

    // DELETE /admin/excluded/:number
    if (req.method === 'DELETE' && parts[0] === 'excluded' && parts.length === 2) {
      store.removeExcluded(normalizeNumber(parts[1]));
      store.flush();
      send(res, 200, { success: true });
      return true;
    }

    send(res, 404, { error: 'Ruta no encontrada' });
  } catch (err) {
    send(res, 400, { error: err.message || 'Error' });
  }
  return true;
}
