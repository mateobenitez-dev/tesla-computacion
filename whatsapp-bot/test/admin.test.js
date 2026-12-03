import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { Store } from '../src/store.js';

async function start(token = 'secreto-de-prueba') {
  const store = new Store(null);
  const app = createApp({
    store,
    config: { adminToken: token, debounceMs: 0, replyDelayMs: 0, paths: { ...((await import('../src/config.js')).config.paths), excluded: '/nonexistent' } },
    whatsapp: { sendText: async () => {} },
    respond: async () => ({ reply: 'hola', needs_coqui: false, reason: '' }),
    notify: async () => {},
  });
  await new Promise((r) => app.server.listen(0, r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = (path, opts = {}) =>
    fetch(base + path, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  return { app, store, base, call, stop: () => app.server.close() };
}

test('la API de admin exige la clave', async () => {
  const s = await start();
  const r = await fetch(s.base + '/admin/state');
  assert.equal(r.status, 401);
  const r2 = await fetch(s.base + '/admin/state', { headers: { Authorization: 'Bearer otra-clave-de-prueba' } });
  assert.equal(r2.status, 401);
  s.stop();
});

test('sin BOT_ADMIN_TOKEN la API de admin está desactivada', async () => {
  const s = await start('');
  const r = await fetch(s.base + '/admin/state', { headers: { Authorization: 'Bearer ' } });
  assert.equal(r.status, 404);
  s.stop();
});

test('estado, prender/apagar, excluidos y reactivar chat', async () => {
  const s = await start();
  let st = await (await s.call('/admin/state')).json();
  assert.equal(st.enabled, true);

  await s.call('/admin/enabled', { method: 'POST', body: JSON.stringify({ enabled: false }) });
  st = await (await s.call('/admin/state')).json();
  assert.equal(st.enabled, false);

  const add = await (await s.call('/admin/excluded', { method: 'POST', body: JSON.stringify({ number: '+54 9 342 555-1234', note: 'Tía' }) })).json();
  assert.equal(add.number, '5493425551234');
  st = await (await s.call('/admin/state')).json();
  assert.ok(st.excluded.some((e) => e.number === '5493425551234' && e.note === 'Tía'));
  await s.call('/admin/excluded/5493425551234', { method: 'DELETE' });
  st = await (await s.call('/admin/state')).json();
  assert.ok(!st.excluded.some((e) => e.number === '5493425551234'));

  s.store.addMessage('5493426660000', 'customer', 'hola');
  s.store.pause('5493426660000', 0, 'coqui_escribio');
  st = await (await s.call('/admin/state')).json();
  assert.equal(st.paused.length, 1);
  await s.call('/admin/chats/5493426660000/resume', { method: 'POST' });
  st = await (await s.call('/admin/state')).json();
  assert.equal(st.paused.length, 0);

  const chat = await (await s.call('/admin/chats/5493426660000')).json();
  assert.equal(chat.history[0].text, 'hola');
  s.stop();
});
