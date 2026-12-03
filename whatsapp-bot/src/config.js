// Carga y valida la configuración desde variables de entorno (.env).
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function bool(v, def = false) {
  if (v === undefined || v === '') return def;
  return ['1', 'true', 'yes', 'si', 'sí'].includes(String(v).toLowerCase());
}

const PROVIDER = (process.env.LLM_PROVIDER || 'openai').toLowerCase();

export const config = {
  root: ROOT,
  port: Number(process.env.PORT || 3000),

  // Meta / WhatsApp Cloud API
  waToken: process.env.WA_ACCESS_TOKEN || '',
  waPhoneNumberId: process.env.WA_PHONE_NUMBER_ID || '',
  waVerifyToken: process.env.WA_VERIFY_TOKEN || '',
  waAppSecret: process.env.WA_APP_SECRET || '',
  graphVersion: process.env.WA_GRAPH_VERSION || 'v23.0',

  // IA: openai (por defecto) o anthropic
  llmProvider: PROVIDER,
  model: process.env.LLM_MODEL || (PROVIDER === 'anthropic' ? 'claude-sonnet-5-5' : 'gpt-6.1-terra'),
  reasoningEffort: process.env.LLM_REASONING_EFFORT || '', // vacío = el default del modelo
  priceIn: Number(process.env.LLM_PRICE_IN || 0), // USD por millón de tokens (opcional)
  priceOut: Number(process.env.LLM_PRICE_OUT || 0),
  // Tope de gasto mensual en USD. Al llegar, el bot deja de contestar y Coqui responde a mano. 0 = sin tope.
  monthlyBudgetUsd: Number(process.env.MONTHLY_BUDGET_USD ?? 0),

  // Catálogo en vivo (web de Tesla Computación). Sin precios: se descartan antes del modelo.
  catalogApiBase: process.env.CATALOG_API_BASE ?? 'https://tesla-computacion.vercel.app',
  catalogFixture: process.env.CATALOG_FIXTURE || '', // JSON local para pruebas sin red
  catalogTtlMs: Number(process.env.CATALOG_TTL_MIN ?? 10) * 60_000,

  // Clave de la API privada del panel (/admin/...). Vacía = panel desactivado.
  adminToken: process.env.BOT_ADMIN_TOKEN || '',

  // Comportamiento
  dryRun: bool(process.env.DRY_RUN, true), // por defecto NO envía nada a WhatsApp
  mockLlm: bool(process.env.MOCK_LLM, false), // respuestas falsas, sin llamar a Claude
  // Demora "humana" antes de responder (se randomiza entre 50% y 150%).
  replyDelayMs: Number(process.env.REPLY_DELAY_SEC ?? 20) * 1000,
  // Mensaje al derivar a Coqui. Vacío (por defecto) = el bot no contesta nada y Coqui responde después.
  handoffMessage: process.env.HANDOFF_MESSAGE || '',
  debounceMs: Number(process.env.DEBOUNCE_MS ?? 4000),
  ownerPauseHours: Number(process.env.OWNER_PAUSE_HOURS ?? 0), // 0 = pausa indefinida
  historyWindow: Number(process.env.HISTORY_WINDOW ?? 20),
  maxRepliesPer5Min: Number(process.env.MAX_REPLIES_PER_5MIN ?? 8),
  notifyWebhookUrl: process.env.NOTIFY_WEBHOOK_URL || '',
  // Si true, los números que aparecen en la sincronización de historial
  // (chats previos del celular de Coqui) se tratan como conocidos.
  historyMarksKnown: bool(process.env.HISTORY_MARKS_KNOWN, true),

  paths: {
    persona: path.join(ROOT, 'config', 'persona.md'),
    excluded: path.join(ROOT, 'config', 'excluded-numbers.txt'),
    knowledgeDir: path.join(ROOT, 'knowledge'),
    store: process.env.STORE_PATH || path.join(ROOT, 'data', 'store.json'),
  },
};

export function missingCredentials() {
  const missing = [];
  if (!config.waToken) missing.push('WA_ACCESS_TOKEN');
  if (!config.waPhoneNumberId) missing.push('WA_PHONE_NUMBER_ID');
  if (!config.waVerifyToken) missing.push('WA_VERIFY_TOKEN');
  if (!config.waAppSecret) missing.push('WA_APP_SECRET');
  if (!config.mockLlm) {
    const key = config.llmProvider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'OPENAI_API_KEY';
    if (!process.env[key]) missing.push(key);
  }
  return missing;
}
