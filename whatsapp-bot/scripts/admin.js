// Herramientas para Coqui/Mate.
//   npm run admin -- pendientes          chats derivados esperando respuesta de Coqui
//   npm run admin -- pausados            chats donde el bot está callado
//   npm run admin -- reactivar <numero>  el bot vuelve a responder en ese chat
//   npm run admin -- conocidos           números que el bot ignora (contactos/historial)
//   npm run admin -- olvidar <numero>    sacar un número de conocidos
// Conviene correrlo con el bot detenido (comparten el archivo data/store.json).
import { config } from '../src/config.js';
import { Store } from '../src/store.js';
import { normalizeNumber } from '../src/rules.js';

const [cmd, arg] = process.argv.slice(2);
const store = new Store(config.paths.store);
const fmt = (t) => new Date(t).toLocaleString('es-AR');

switch (cmd) {
  case 'pendientes':
    for (const [n, c] of Object.entries(store.data.chats)) if (c.handoff) console.log(`${n} (${c.name || '-'}) ${fmt(c.handoff.at)}: ${c.handoff.reason}`);
    break;
  case 'pausados':
    for (const [n, c] of Object.entries(store.data.chats)) if (c.paused) console.log(`${n} (${c.name || '-'}) desde ${fmt(c.paused.at)}: ${c.paused.reason}`);
    break;
  case 'reactivar':
    store.resume(normalizeNumber(arg));
    store.flush();
    console.log('Reactivado', normalizeNumber(arg));
    break;
  case 'conocidos':
    for (const [n, k] of Object.entries(store.data.knownNumbers)) console.log(n, k.source);
    break;
  case 'olvidar':
    store.unmarkKnown(normalizeNumber(arg));
    store.flush();
    console.log('Olvidado', normalizeNumber(arg));
    break;
  default:
    console.log('Comandos: pendientes | pausados | reactivar <n> | conocidos | olvidar <n>');
}
