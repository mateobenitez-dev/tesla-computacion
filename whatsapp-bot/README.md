# Bot de WhatsApp — Tesla Computación

Responde las consultas que llegan por WhatsApp (sobre todo desde los anuncios de Meta) **como si fuera Coqui**,
usando la **WhatsApp Cloud API oficial de Meta** (sin QR ni dispositivo vinculado) y **OpenAI** (modelo `gpt-6.1-terra` por defecto; también puede usar Claude cambiando `LLM_PROVIDER`).

Es un proceso Node aparte de la web: la web sigue en Vercel y el bot corre en un servidor que esté siempre prendido
(VPS, Railway, Render, Fly.io, etc.). Lee el catálogo de la web por sus APIs públicas.

## Qué hace

| Regla | Cómo está resuelta |
|---|---|
| Habla en primera persona como Coqui, tono natural | `config/persona.md` (prompt) |
| No inventa: solo usa la base de conocimiento | `knowledge/*.md` + catálogo en vivo de la web. Si no sabe, no contesta y avisa a Coqui |
| No da precios | Los precios **se borran antes de llegar al modelo** (`src/catalog.js`) y además hay un filtro que bloquea cualquier respuesta con montos |
| No da tiempos/plazos | Regla en el prompt + filtro que bloquea respuestas con plazos |
| Solo consultas: no vende, no reserva, no agenda | Regla en el prompt; esos pedidos se derivan a Coqui |
| Nunca dice "te paso con Coqui" | Al derivar, el bot **no contesta nada**: el chat queda sin leer y Coqui responde a mano un rato después |
| Solo responde a números nuevos | Ignora `config/excluded-numbers.txt`, los contactos del celular de Coqui (sincronizados por la coexistencia) y los chats que ya existían antes de conectar el bot |
| Si Coqui escribe en un chat desde su celular, el bot se calla | Con coexistencia, Meta manda un webhook `smb_message_echoes` por cada mensaje que Coqui envía desde la app; el bot pausa ese chat (para siempre por defecto, configurable) |
| Demora natural | `REPLY_DELAY_SEC` (20 s por defecto, variable) + espera a que el cliente termine de escribir |

Otras cosas: estimación del gasto mensual de la IA (con tope opcional `MONTHLY_BUDGET_USD`), verificación de firma de Meta, deduplicación de webhooks, límite de respuestas por chat,
historial por conversación, recarga automática de la lista de excluidos.

## Probarlo sin cuentas reales

```bash
npm install
npm test                                   # 10 tests de las reglas
cp .env.example .env                       # dejar DRY_RUN=true
MOCK_LLM=true CATALOG_FIXTURE=test/fixtures/catalogo.json npm start
# en otra terminal:
npm run simulate -- msg 5493421234567 "Hola, arreglan PS5?"
npm run simulate -- coqui 5493421234567 "Hola! te atiendo yo"   # el bot se calla en ese chat
```

Con `OPENAI_API_KEY` cargada y `MOCK_LLM=false` responde la IA de verdad (sigue sin mandar nada a WhatsApp mientras `DRY_RUN=true`).

## Ponerlo en marcha (cuando estén las credenciales)

1. **Meta**: crear una App en developers.facebook.com con el producto WhatsApp, y sumar el número de Coqui
   **en modo coexistencia** (Embedded Signup "WhatsApp Business app", así sigue usando la app en el celular).
2. Completar `.env` (ver `.env.example`): `WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_VERIFY_TOKEN`, `WA_APP_SECRET`, `OPENAI_API_KEY`.
3. Deployar el bot con HTTPS público y configurar el webhook en Meta: URL `https://TU-DOMINIO/webhook` y el mismo `WA_VERIFY_TOKEN`.
4. Suscribir los campos del webhook: `messages`, `smb_message_echoes`, `smb_app_state_sync`, `history`.
   Ojo: `history` y `smb_app_state_sync` hay que recibirlos dentro de los 7 días del onboarding.
5. Cargar `config/excluded-numbers.txt`, probar con `DRY_RUN=true` y recién después pasar a `DRY_RUN=false`.

## Herramientas

```bash
npm run admin -- pendientes          # chats que esperan respuesta de Coqui
npm run admin -- pausados            # chats donde el bot está callado
npm run admin -- reactivar 549342... # el bot vuelve a responder ahí
npm run admin -- conocidos           # números que el bot ignora
```

## Datos que salen a terceros

- **Meta** (WhatsApp Cloud API): los mensajes, como cualquier chat de WhatsApp Business.
- **OpenAI** (o Anthropic si se cambia el proveedor): el historial reciente del chat (hasta `HISTORY_WINDOW` mensajes), el prompt y el catálogo sin precios.
- Nada más. El historial se guarda localmente en `data/store.json` (no se sube al repo).

## Por qué no wa-agent

[wa-agent](https://github.com/ibrahimhajjaj/wa-agent) se conecta solo vía Baileys (WhatsApp Web no oficial, escaneando QR),
no soporta la Cloud API, y como dispositivo vinculado no recibe los avisos de coexistencia. Además arriesga un bloqueo del número.
Este bot toma sus mejores ideas (memoria por chat, cola por chat, rate limit, handoff) sobre la API oficial.

## Panel de administración

En el admin de la web hay una pestaña **Bot WhatsApp** para Coqui: prender/apagar el bot, ver los chats que esperan
su respuesta, reactivar o callar al bot en un chat, cargar números excluidos, leer las conversaciones y ver el gasto del mes.

Para activarla:
1. En el bot: `BOT_ADMIN_TOKEN=<clave larga>` (generar con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
2. En la web (Vercel > Settings > Environment Variables): `BOT_API_URL=https://url-del-bot` y la misma `BOT_ADMIN_TOKEN`.

La clave nunca llega al navegador: la web la usa desde el servidor, detrás del login de admin.
