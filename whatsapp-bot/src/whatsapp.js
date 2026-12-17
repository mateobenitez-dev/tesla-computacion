// Cliente mínimo de la WhatsApp Cloud API (Graph API de Meta) + parseo de webhooks.
import crypto from 'node:crypto';

export function createWhatsApp(config, log = console) {
  async function graph(pathname, body) {
    if (config.dryRun) {
      log.info?.(`[DRY_RUN] POST ${pathname} ${JSON.stringify(body)}`);
      return { dryRun: true };
    }
    const res = await fetch(`https://graph.facebook.com/${config.graphVersion}/${pathname}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.waToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Graph API ${res.status}: ${JSON.stringify(json)}`);
    return json;
  }

  return {
    sendText(to, text) {
      return graph(`${config.waPhoneNumberId}/messages`, {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'text',
        text: { body: text, preview_url: false },
      });
    },
    markRead(messageId) {
      return graph(`${config.waPhoneNumberId}/messages`, {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      });
    },
  };
}

// Verifica la firma X-Hub-Signature-256 que Meta agrega a cada webhook.
export function verifySignature(rawBody, header, appSecret) {
  if (!appSecret) return false;
  if (!header || !header.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(header.slice(7), 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function textOf(m) {
  switch (m.type) {
    case 'text':
      return m.text?.body || '';
    case 'button':
      return m.button?.text || '';
    case 'interactive':
      return m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '';
    case 'image':
    case 'video':
    case 'document':
      return m[m.type]?.caption ? `[${m.type}] ${m[m.type].caption}` : `[${m.type} sin texto]`;
    case 'audio':
      return '[audio]';
    case 'sticker':
      return '[sticker]';
    case 'location':
      return '[ubicación]';
    default:
      return `[${m.type}]`;
  }
}

/**
 * Convierte el payload del webhook en eventos simples:
 *  - { kind: 'customer_message', waId, id, text, type, name }
 *  - { kind: 'owner_message', waId, id, text }   (Coqui escribió desde la app; coexistencia)
 *  - { kind: 'contact_sync', waId, action, name } (contactos del celular de Coqui)
 *  - { kind: 'history', waId }                   (chats previos sincronizados)
 *  - { kind: 'status', ... }                     (entregado/leído; se ignora)
 */
export function parseWebhook(payload) {
  const events = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      switch (change.field) {
        case 'messages': {
          const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name]));
          for (const m of v.messages || []) {
            events.push({ kind: 'customer_message', waId: m.from, id: m.id, text: textOf(m), type: m.type, name: names[m.from] });
          }
          for (const s of v.statuses || []) events.push({ kind: 'status', id: s.id, status: s.status });
          break;
        }
        case 'smb_message_echoes': {
          for (const m of v.message_echoes || []) {
            events.push({ kind: 'owner_message', waId: m.to, id: m.id, text: textOf(m) });
          }
          break;
        }
        case 'smb_app_state_sync': {
          for (const s of v.state_sync || []) {
            const c = s.contact || {};
            if (c.phone_number) events.push({ kind: 'contact_sync', waId: c.phone_number, action: s.action, name: c.full_name || c.first_name });
          }
          break;
        }
        case 'history': {
          for (const h of v.history || []) {
            for (const t of h.threads || []) if (t.id) events.push({ kind: 'history', waId: t.id });
          }
          break;
        }
        default:
          events.push({ kind: 'unknown', field: change.field });
      }
    }
  }
  return events;
}
