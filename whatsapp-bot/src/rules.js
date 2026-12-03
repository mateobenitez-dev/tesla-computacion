// Reglas de negocio: a quién responde el bot y cuándo se calla.
import fs from 'node:fs';

// Normaliza un número al formato wa_id de WhatsApp (solo dígitos, con código de país).
// Para Argentina los celulares van como 549 + característica + número (sin 0 ni 15).
export function normalizeNumber(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  // Número local argentino escrito sin código de país: 0342 555-1234 / 342 555 1234 -> 5493425551234
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  if (d.length === 10 && !d.startsWith('54')) d = '549' + d;
  if (d.startsWith('54') && !d.startsWith('549') && d.length === 12) d = '549' + d.slice(2);
  return d;
}

export function loadExcluded(file) {
  if (!fs.existsSync(file)) return new Set();
  const set = new Set();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const clean = line.replace(/#.*/, '').trim();
    if (!clean) continue;
    const n = normalizeNumber(clean);
    if (n) set.add(n);
  }
  return set;
}

/**
 * Decide si el bot debe responder a un mensaje entrante.
 * Orden: excluidos > contactos conocidos > chat pausado (Coqui intervino) > handoff pendiente > rate limit.
 */
export function shouldRespond({ waId, store, excluded, config, now = Date.now() }) {
  const id = normalizeNumber(waId);
  if (store.isEnabled && !store.isEnabled()) return { respond: false, reason: 'bot_apagado' };
  if (excluded.has(id) || store.isExcluded?.(id)) return { respond: false, reason: 'numero_excluido' };
  if (store.isKnown(id)) return { respond: false, reason: 'contacto_conocido' };
  if (store.isPaused(id)) return { respond: false, reason: 'coqui_intervino' };
  const chat = store.data.chats[id];
  if (chat?.handoff) return { respond: false, reason: 'esperando_a_coqui' };
  if (chat) {
    const recent = chat.replies.filter((t) => now - t < 5 * 60_000);
    if (recent.length >= config.maxRepliesPer5Min) return { respond: false, reason: 'rate_limit' };
  }
  return { respond: true, reason: 'ok' };
}

// Red de seguridad para la regla "por ahora no damos precios": si la respuesta
// del modelo trae montos, no se envía y se deriva a Coqui.
const PRICE_RE = /(\$\s?\d)|(\d[\d.,]*\s?(pesos|ars|usd|u\$s|dólares|dolares|lucas|mil\b))|(\bus\$|\bu\$s)/i;
export function containsPrice(text) {
  return PRICE_RE.test(text || '');
}

// Red de seguridad para "nunca dar tiempos": plazos en días/semanas o promesas de inmediatez.
const TIME_RE = /(\b\d+\s*(a|-|o)?\s*\d*\s*(d[ií]as?|semanas?)\b)|(\ben el (d[ií]a|momento|acto)\b)|(\b(para|hasta) (hoy|mañana|pasado)\b)|(\ben (24|48|72)\s*(h|hs|horas)\b)/i;
export function containsTimeframe(text) {
  return TIME_RE.test(text || '');
}
