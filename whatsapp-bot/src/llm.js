// Genera la respuesta con Claude. Devuelve { reply, needs_coqui, reason }.
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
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

export function createResponder(config, getCatalogText = async () => '') {
  if (config.mockLlm) return mockResponder;
  const client = new Anthropic();

  return async function respond(history) {
    const messages = toApiMessages(history.slice(-config.historyWindow));
    if (!messages.length || messages[messages.length - 1].role !== 'user') return null;

    const response = await client.beta.messages.parse({
      model: config.anthropicModel,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      cache_control: { type: 'ephemeral' },
      system: buildSystemPrompt(config, await getCatalogText()),
      output_config: { effort: config.anthropicEffort, format: betaZodOutputFormat(ReplySchema) },
      messages,
    });

    if (response.stop_reason === 'refusal' || !response.parsed_output) {
      return { reply: '', needs_coqui: true, reason: `sin respuesta del modelo (${response.stop_reason})` };
    }
    return response.parsed_output;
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
