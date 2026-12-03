// Genera la respuesta con la IA elegida (OpenAI por defecto, o Anthropic).
// Devuelve { reply, needs_coqui, reason, usage: { input, output } }.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const ReplySchema = z.object({
  reply: z.string(),
  needs_coqui: z.boolean(),
  reason: z.string(),
});

export function loadKnowledge(dir) {
  if (!fs.existsSync(dir)) return '';
  return fs
    .readdirSync(dir)
    .filter((f) => /\.(md|txt)$/i.test(f) && f.toLowerCase() !== 'readme.md')
    .sort()
    .map((f) => `## ${f}\n${fs.readFileSync(path.join(dir, f), 'utf8').trim()}`)
    .join('\n\n');
}

export function buildSystemPrompt(config, catalogText = '') {
  let persona = fs.readFileSync(config.paths.persona, 'utf8').trim();
  const estilo = path.join(path.dirname(config.paths.persona), 'estilo-coqui.md');
  if (fs.existsSync(estilo)) persona += `\n\n${fs.readFileSync(estilo, 'utf8').trim()}`;
  const kb = loadKnowledge(config.paths.knowledgeDir) || '(vacía: derivá todo a Coqui)';
  // Contenido estable primero para que el prompt caching funcione;
  // el catálogo (cambia cada tanto) va en un bloque aparte al final.
  const blocks = [{ type: 'text', text: `${persona}\n\n=== BASE DE CONOCIMIENTO ===\n${kb}\n=== FIN BASE DE CONOCIMIENTO ===` }];
  blocks.push({
    type: 'text',
    text: catalogText
      ? `=== CATÁLOGO ACTUAL (stock de la web; los precios NO se informan) ===\n${catalogText}\n=== FIN CATÁLOGO ===`
      : '=== CATÁLOGO: no disponible en este momento. Si preguntan por productos o stock, derivá a Coqui. ===',
  });
  return blocks;
}

// Convierte el historial guardado al formato de mensajes alternados user/assistant.
export function toApiMessages(history) {
  const out = [];
  for (const m of history) {
    const role = m.role === 'customer' ? 'user' : 'assistant';
    const text = m.role === 'owner' ? `[Coqui escribió a mano] ${m.text}` : m.text;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += `\n${text}`;
    else out.push({ role, content: text });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

// Precios en USD por millón de tokens (entrada, salida) para estimar el gasto.
// Se pueden pisar con LLM_PRICE_IN / LLM_PRICE_OUT si cambian.
export const PRICES = {
  'gpt-6-luna': [0.1, 0.5],
  'gpt-5.6-luna': [0.2, 1.2],
  'gpt-6.1-terra': [1, 5],
  'gpt-6.2-sol': [2, 10],
  'gpt-5-mini': [0.25, 2],
  'gpt-5-nano': [0.05, 0.4],
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'claude-opus-5-5': [4, 20],
};

export function estimateCost(config, usage) {
  const [pin, pout] =
    config.priceIn > 0 && config.priceOut > 0 ? [config.priceIn, config.priceOut] : PRICES[config.model] || [0, 0];
  return ((usage.input || 0) * pin + (usage.output || 0) * pout) / 1e6;
}

export function createResponder(config, getCatalogText = async () => '') {
  if (config.mockLlm) return mockResponder;
  return config.llmProvider === 'anthropic'
    ? createAnthropicResponder(config, getCatalogText)
    : createOpenAIResponder(config, getCatalogText);
}

function createOpenAIResponder(config, getCatalogText) {
  // Import diferido: solo se carga el SDK del proveedor que se usa.
  const deps = Promise.all([import('openai'), import('openai/helpers/zod')]).then(([{ default: OpenAI }, { zodTextFormat }]) => ({
    client: new OpenAI(),
    format: zodTextFormat(ReplySchema, 'respuesta'),
  }));

  return async function respond(history) {
    const messages = toApiMessages(history.slice(-config.historyWindow));
    if (!messages.length || messages[messages.length - 1].role !== 'user') return null;
    const { client, format } = await deps;
    const system = buildSystemPrompt(config, await getCatalogText());

    const params = {
      model: config.model,
      instructions: system.map((b) => b.text).join('\n\n'),
      input: messages,
      text: { format },
      max_output_tokens: 2000,
      prompt_cache_key: 'tesla-bot',
      store: false,
    };
    if (config.reasoningEffort) params.reasoning = { effort: config.reasoningEffort };

    const response = await client.responses.parse(params);
    const usage = { input: response.usage?.input_tokens || 0, output: response.usage?.output_tokens || 0 };
    if (!response.output_parsed) {
      return { reply: '', needs_coqui: true, reason: `sin respuesta del modelo (${response.status})`, usage };
    }
    return { ...response.output_parsed, usage };
  };
}

function createAnthropicResponder(config, getCatalogText) {
  const deps = Promise.all([import('@anthropic-ai/sdk'), import('@anthropic-ai/sdk/helpers/beta/zod')]).then(
    ([{ default: Anthropic }, { betaZodOutputFormat }]) => ({ client: new Anthropic(), format: betaZodOutputFormat(ReplySchema) }),
  );

  return async function respond(history) {
    const messages = toApiMessages(history.slice(-config.historyWindow));
    if (!messages.length || messages[messages.length - 1].role !== 'user') return null;
    const { client, format } = await deps;

    const response = await client.beta.messages.parse({
      model: config.model,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      cache_control: { type: 'ephemeral' },
      system: buildSystemPrompt(config, await getCatalogText()),
      output_config: { effort: config.reasoningEffort || 'low', format },
      messages,
    });
    const u = response.usage || {};
    const usage = {
      input: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0),
      output: u.output_tokens || 0,
    };
    if (response.stop_reason === 'refusal' || !response.parsed_output) {
      return { reply: '', needs_coqui: true, reason: `sin respuesta del modelo (${response.stop_reason})`, usage };
    }
    return { ...response.parsed_output, usage };
  };
}

// Respuestas de prueba sin llamar a la API (MOCK_LLM=1).
async function mockResponder(history) {
  const last = [...history].reverse().find((m) => m.role === 'customer')?.text || '';
  if (/precio|cu[aá]nto (sale|cuesta|est[aá]|tarda|demora)|valor/i.test(last)) {
    return { reply: '', needs_coqui: true, reason: 'pide precio' };
  }
  return { reply: `[MOCK] Hola! Soy Coqui. Recibí: "${last.slice(0, 80)}"`, needs_coqui: false, reason: '' };
}
