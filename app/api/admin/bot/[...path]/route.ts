import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";

// Proxy del panel de admin hacia la API privada del bot de WhatsApp.
// La clave del bot (BOT_ADMIN_TOKEN) queda solo en el servidor; el navegador
// usa la sesión de admin de siempre.

const ALLOWED: { method: string; pattern: RegExp }[] = [
  { method: "GET", pattern: /^state$/ },
  { method: "GET", pattern: /^chats\/\d{8,15}$/ },
  { method: "POST", pattern: /^chats\/\d{8,15}\/(resume|pause)$/ },
  { method: "POST", pattern: /^enabled$/ },
  { method: "POST", pattern: /^excluded$/ },
  { method: "DELETE", pattern: /^excluded\/\d{8,15}$/ },
];

async function proxy(req: NextRequest, params: Promise<{ path: string[] }>) {
  const unauthorized = await requireAdmin();
  if (unauthorized) return unauthorized;

  const base = process.env.BOT_API_URL;
  const token = process.env.BOT_ADMIN_TOKEN;
  if (!base || !token) {
    return NextResponse.json(
      { error: "El bot no está configurado (faltan BOT_API_URL y BOT_ADMIN_TOKEN)." },
      { status: 503 }
    );
  }

  const { path } = await params;
  const subpath = path.join("/");
  if (!ALLOWED.some((r) => r.method === req.method && r.pattern.test(subpath))) {
    return NextResponse.json({ error: "Ruta no permitida" }, { status: 404 });
  }

  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/admin/${subpath}`, {
      method: req.method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: req.method === "POST" ? await req.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const data = await res.json().catch(() => ({ error: "Respuesta inválida del bot" }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "No se pudo conectar con el bot." }, { status: 502 });
  }
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  return proxy(req, params);
}
export async function POST(req: NextRequest, { params }: Ctx) {
  return proxy(req, params);
}
export async function DELETE(req: NextRequest, { params }: Ctx) {
  return proxy(req, params);
}
