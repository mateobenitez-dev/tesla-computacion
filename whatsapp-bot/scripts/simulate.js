// Simula webhooks de Meta contra el servidor local, sin cuentas reales.
// Uso: npm run simulate -- msg 5493421234567 "Hola, arreglan PS5?"
//      npm run simulate -- coqui 5493421234567 "Hola! te atiendo yo"   (Coqui escribe desde el celular)
//      npm run simulate -- contacto 5493421234567                        (contacto sincronizado)
import crypto from 'node:crypto';

const [kind, number, ...rest] = process.argv.slice(2);
const text = rest.join(' ');
const port = process.env.PORT || 3000;
const id = 'wamid.SIM' + Date.now();

const change = {
  msg: { field: 'messages', value: { contacts: [{ wa_id: number, profile: { name: 'Cliente de prueba' } }], messages: [{ from: number, id, timestamp: String(Date.now() / 1000 | 0), type: 'text', text: { body: text } }] } },
  coqui: { field: 'smb_message_echoes', value: { message_echoes: [{ from: 'NEGOCIO', to: number, id, type: 'text', text: { body: text } }] } },
  contacto: { field: 'smb_app_state_sync', value: { state_sync: [{ type: 'contact', contact: { full_name: 'Contacto', phone_number: number }, action: 'add' }] } },
}[kind];
if (!change || !number) {
  console.log('Uso: npm run simulate -- <msg|coqui|contacto> <numero> [texto]');
  process.exit(1);
}
const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: 'WABA', changes: [change] }] });
const headers = { 'Content-Type': 'application/json' };
if (process.env.WA_APP_SECRET) {
  headers['X-Hub-Signature-256'] = 'sha256=' + crypto.createHmac('sha256', process.env.WA_APP_SECRET).update(body).digest('hex');
}
const res = await fetch(`http://localhost:${port}/webhook`, { method: 'POST', headers, body });
console.log(res.status, await res.text());
