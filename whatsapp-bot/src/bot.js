// Núcleo: recibe eventos del webhook y decide qué hacer con cada uno.
import { normalizeNumber, shouldRespond, containsPrice, containsTimeframe } from './rules.js';
import { estimateCost } from './llm.js';


export function createBot({ config, store, excluded, whatsapp, respond, notify, log = console }) {
  const getExcluded = typeof excluded === 'function' ? excluded : () => excluded;
  const timers = new Map(); // debounce por chat
  const busy = new Set(); // un mensaje a la vez por chat

  async function processChat(waId) {
    if (busy.has(waId)) {
      schedule(waId);
      return;
    }
    busy.add(waId);
    try {
      // Se revalida al momento de responder: Coqui pudo haber escrito durante la espera.
      const decision = shouldRespond({ waId, store, excluded: getExcluded(), config });
      if (!decision.respond) {
        log.info?.(`[${waId}] no respondo: ${decision.reason}`);
        return;
      }
      const chat = store.chat(waId);

      // Tope de gasto mensual: si se llegó, no se llama a la IA y Coqui responde a mano.
      if (config.monthlyBudgetUsd > 0 && store.monthSpend().usd >= config.monthlyBudgetUsd) {
        const m = store.monthSpend();
        log.warn?.(`[${waId}] tope mensual alcanzado (US$${m.usd.toFixed(2)}); no respondo`);
        if (!m.budgetNotified) {
          m.budgetNotified = true;
          store.save();
          await notify({ waId: '-', reason: `Se llegó al tope de US$${config.monthlyBudgetUsd} del mes: el bot no contesta hasta el mes que viene.` });
        }
        return;
      }

      let out = await respond(chat.messages);
      if (!out) return;
      if (out.usage) {
        const m = store.addSpend(estimateCost(config, out.usage), out.usage);
        log.info?.(`[${waId}] tokens ${out.usage.input}/${out.usage.output} · gasto del mes US$${m.usd.toFixed(3)}`);
      }

      // Coqui pudo haber intervenido mientras la IA pensaba.
      if (store.isPaused(waId)) {
        log.info?.(`[${waId}] Coqui intervino durante la generación; descarto respuesta`);
        return;
      }

      if (containsPrice(out.reply)) {
        log.warn?.(`[${waId}] la respuesta tenía un precio; se bloquea y se deriva`);
        out = { reply: '', needs_coqui: true, reason: `pide precio. Borrador bloqueado: ${out.reply}` };
      }
      if (containsTimeframe(out.reply)) {
        log.warn?.(`[${waId}] la respuesta tenía un plazo; se bloquea y se deriva`);
        out = { reply: '', needs_coqui: true, reason: `pide plazos. Borrador bloqueado: ${out.reply}` };
      }
      // Si hay que derivar, el bot NO contesta nada (salvo HANDOFF_MESSAGE configurado):
      // Coqui responde él mismo desde su celular, como si hubiera tardado un poco.
      if (out.needs_coqui) out.reply = config.handoffMessage || '';
      else if (config.replyDelayMs) await sleep(config.replyDelayMs * (0.5 + Math.random()));

      // Coqui pudo haber intervenido durante la demora.
      if (out.reply && store.isPaused(waId)) return;

      if (out.reply) {
        await whatsapp.sendText(waId, out.reply);
        store.addMessage(waId, 'bot', out.reply);
        chat.replies.push(Date.now());
        chat.replies = chat.replies.slice(-50);
      }
      if (out.needs_coqui) {
        chat.handoff = { reason: out.reason, at: Date.now() };
        store.save();
        await notify({ waId, name: chat.name, reason: out.reason, lastMessage: chat.messages.filter((m) => m.role === 'customer').at(-1)?.text });
      }
    } catch (err) {
      log.error?.(`[${waId}] error procesando: ${err.stack || err}`);
    } finally {
      busy.delete(waId);
    }
  }

  function schedule(waId) {
    clearTimeout(timers.get(waId));
    timers.set(
      waId,
      setTimeout(() => {
        timers.delete(waId);
        processChat(waId);
      }, config.debounceMs),
    );
  }

  async function handleEvent(ev) {
    if (ev.kind === 'status' || ev.kind === 'unknown') return;
    const waId = normalizeNumber(ev.waId);
    if (!waId) return;
    if (ev.id && store.seen(ev.id)) return;

    switch (ev.kind) {
      case 'customer_message': {
        store.addMessage(waId, 'customer', ev.text, { type: ev.type });
        if (ev.name) store.chat(waId).name = ev.name;
        // No se marca como leído: así Coqui ve el chat sin leer en su celular.
        const d = shouldRespond({ waId, store, excluded: getExcluded(), config });
        if (d.respond) schedule(waId);
        else log.info?.(`[${waId}] mensaje guardado, sin responder: ${d.reason}`);
        break;
      }
      case 'owner_message': {
        // Coqui escribió desde su celular (coexistencia): el bot se calla en ese chat.
        store.addMessage(waId, 'owner', ev.text);
        store.pause(waId, config.ownerPauseHours, 'coqui_escribio');
        clearTimeout(timers.get(waId));
        timers.delete(waId);
        log.info?.(`[${waId}] Coqui escribió: bot pausado en este chat`);
        break;
      }
      case 'contact_sync': {
        if (ev.action === 'remove') store.unmarkKnown(waId);
        else store.markKnown(waId, 'contacto_celular');
        break;
      }
      case 'history': {
        if (config.historyMarksKnown) store.markKnown(waId, 'historial_previo');
        break;
      }
    }
  }

  return { handleEvent, processChat };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createNotifier(config, log = console) {
  return async function notify(info) {
    log.warn?.(`[AVISO A COQUI] ${info.waId} (${info.name || 'sin nombre'}): ${info.reason} | último mensaje: ${info.lastMessage}`);
    if (!config.notifyWebhookUrl) return;
    try {
      await fetch(config.notifyWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'handoff', ...info }),
      });
    } catch (err) {
      log.error?.(`No se pudo avisar por NOTIFY_WEBHOOK_URL: ${err}`);
    }
  };
}
