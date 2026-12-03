import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../src/store.js';
import { createBot } from '../src/bot.js';
import { parseWebhook } from '../src/whatsapp.js';
import { normalizeNumber } from '../src/rules.js';
import { formatCatalog } from '../src/catalog.js';
import fs from 'node:fs';

const baseConfig = { replyDelayMs: 0, handoffMessage: '', debounceMs: 0, ownerPauseHours: 0, maxRepliesPer5Min: 8, historyMarksKnown: true };

function setup({ excluded = [], reply } = {}) {
  const store = new Store(null);
  const sent = [];
  const notified = [];
  const bot = createBot({
    config: baseConfig,
    store,
    excluded: new Set(excluded),
    whatsapp: { sendText: async (to, text) => sent.push({ to, text }) },
    respond: reply || (async () => ({ reply: 'Hola, soy Coqui', needs_coqui: false, reason: '' })),
    notify: async (i) => notified.push(i),
    log: {},
  });
  return { store, bot, sent, notified };
}

const msg = (from, text, id = Math.random().toString()) => ({
  entry: [{ changes: [{ field: 'messages', value: { contacts: [{ wa_id: from, profile: { name: 'Cliente' } }], messages: [{ from, id, type: 'text', text: { body: text } }] } }] }],
});
const echo = (to, text) => ({
  entry: [{ changes: [{ field: 'smb_message_echoes', value: { message_echoes: [{ from: '5493425117356', to, id: 'e' + Math.random(), type: 'text', text: { body: text } }] } }] }],
});
const contact = (phone, action = 'add') => ({
  entry: [{ changes: [{ field: 'smb_app_state_sync', value: { state_sync: [{ type: 'contact', contact: { full_name: 'Tía Marta', phone_number: phone }, action }] } }] }],
});
const tick = () => new Promise((r) => setTimeout(r, 20));
async function feed(bot, payload) {
  for (const ev of parseWebhook(payload)) await bot.handleEvent(ev);
  await tick();
}

test('responde a un número nuevo', async () => {
  const { bot, sent } = setup();
  await feed(bot, msg('5493421111111', 'Hola, arreglan PS5?'));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, '5493421111111');
});

test('no responde a números excluidos (cualquier formato)', async () => {
  const { bot, sent } = setup({ excluded: [normalizeNumber('+54 9 342 222-2222')] });
  await feed(bot, msg('5493422222222', 'Hola Coqui!'));
  assert.equal(sent.length, 0);
});

test('no responde a contactos sincronizados del celular de Coqui', async () => {
  const { bot, sent } = setup();
  await feed(bot, contact('+5493423333333'));
  await feed(bot, msg('5493423333333', 'Hola'));
  assert.equal(sent.length, 0);
});

test('se calla si Coqui escribe desde el celular', async () => {
  const { bot, sent, store } = setup();
  await feed(bot, msg('5493424444444', 'Hola'));
  assert.equal(sent.length, 1);
  await feed(bot, echo('5493424444444', 'Hola! te atiendo yo'));
  await feed(bot, msg('5493424444444', 'Dale gracias'));
  assert.equal(sent.length, 1);
  assert.equal(store.isPaused('5493424444444'), true);
});

test('bloquea precios y deriva a Coqui', async () => {
  const { bot, sent, notified } = setup({ reply: async () => ({ reply: 'Sale $150.000', needs_coqui: false, reason: '' }) });
  await feed(bot, msg('5493425555555', 'cuánto sale la 3060?'));
  assert.equal(sent.length, 0, 'no contesta nada: responde Coqui a mano');
  assert.equal(notified.length, 1);
});

test('bloquea plazos y deriva a Coqui', async () => {
  const { bot, sent, notified } = setup({ reply: async () => ({ reply: 'Te la tengo en 2 días', needs_coqui: false, reason: '' }) });
  await feed(bot, msg('5493426666666', 'cuánto tarda?'));
  assert.equal(sent.length, 0);
  assert.equal(notified.length, 1);
});

test('después de derivar, espera a Coqui y no sigue respondiendo', async () => {
  const { bot, sent, notified } = setup({ reply: async () => ({ reply: 'Te paso con Coqui', needs_coqui: true, reason: 'precio' }) });
  await feed(bot, msg('5493427777777', 'precio?'));
  await feed(bot, msg('5493427777777', 'hola??'));
  assert.equal(sent.length, 0, 'nunca manda el texto del modelo al derivar');
  assert.equal(notified.length, 1, 'avisa una sola vez');
});

test('ignora webhooks duplicados', async () => {
  const { bot, sent } = setup();
  await feed(bot, msg('5493428888888', 'Hola', 'dup1'));
  await feed(bot, msg('5493428888888', 'Hola', 'dup1'));
  assert.equal(sent.length, 1);
});

test('el catálogo que ve el modelo no tiene precios', () => {
  const data = JSON.parse(fs.readFileSync(new URL('./fixtures/catalogo.json', import.meta.url)));
  const text = formatCatalog(data);
  assert.match(text, /Ryzen 5 5600G \[disponible/);
  assert.match(text, /i5-12400F \[última unidad/);
  assert.match(text, /RTX 3060 12GB \[agotado/);
  assert.doesNotMatch(text, /180000|950000|precio/i);
});

test('con el tope mensual alcanzado no llama a la IA y avisa una vez', async () => {
  const store = new Store(null);
  let calls = 0;
  const notified = [];
  const bot = createBot({
    config: { ...baseConfig, monthlyBudgetUsd: 1, model: 'gpt-6-luna' },
    store,
    excluded: new Set(),
    whatsapp: { sendText: async () => {} },
    respond: async () => (calls++, { reply: 'hola', needs_coqui: false, reason: '', usage: { input: 1e7, output: 0 } }),
    notify: async (i) => notified.push(i),
    log: {},
  });
  await feed(bot, msg('5493420000001', 'hola'));
  assert.equal(calls, 1);
  assert.ok(store.monthSpend().usd >= 1);
  await feed(bot, msg('5493420000002', 'hola'));
  await feed(bot, msg('5493420000003', 'hola'));
  assert.equal(calls, 1, 'no vuelve a llamar a la IA');
  assert.equal(notified.length, 1, 'avisa una sola vez');
});

test('apagado desde el panel no responde', async () => {
  const { bot, sent, store } = setup();
  store.setEnabled(false);
  await feed(bot, msg('5493420000010', 'hola'));
  assert.equal(sent.length, 0);
  store.setEnabled(true);
  await feed(bot, msg('5493420000011', 'hola'));
  assert.equal(sent.length, 1);
});

test('excluido desde el panel no responde', async () => {
  const { bot, sent, store } = setup();
  store.addExcluded('5493420000012', 'proveedor');
  await feed(bot, msg('5493420000012', 'hola'));
  assert.equal(sent.length, 0);
});
