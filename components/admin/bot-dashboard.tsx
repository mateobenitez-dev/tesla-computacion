"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MessageCircle, Pause, Play, Plus, Power, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type ChatSummary = {
  waId: string;
  name: string | null;
  lastAt: number;
  lastText: string;
  lastRole: "customer" | "bot" | "owner" | null;
  messages: number;
  handoff: { reason: string; at: number } | null;
  paused: { reason: string; at: number } | null;
};

type Excluded = { number: string; note: string; source: "archivo" | "panel"; removable: boolean };

type BotState = {
  enabled: boolean;
  dryRun: boolean;
  provider: string;
  model: string;
  month: string;
  spend: { usd: number; calls: number };
  monthlyBudgetUsd: number;
  excluded: Excluded[];
  knownCount: number;
  pending: ChatSummary[];
  paused: ChatSummary[];
  recent: ChatSummary[];
};

type HistoryMsg = { role: "customer" | "bot" | "owner"; text: string; ts: number };

const ROLE_LABEL = { customer: "Cliente", bot: "Bot", owner: "Coqui" } as const;

const REASON_LABEL: Record<string, string> = {
  coqui_escribio: "Coqui respondió desde el celular",
  pausado_desde_panel: "Pausado desde el panel",
};

function fmt(ts: number) {
  return new Date(ts).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function phone(n: string) {
  return n.startsWith("549") ? `+54 9 ${n.slice(3, 6)} ${n.slice(6)}` : `+${n}`;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin/bot/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Error al hablar con el bot");
  return data as T;
}

function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="glass-panel min-w-0 rounded-2xl p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold tracking-wide uppercase">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function ChatRow({
  chat,
  detail,
  onOpen,
  actions,
}: {
  chat: ChatSummary;
  detail?: string;
  onOpen: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-white/8 py-3 last:border-0">
      <button onClick={onOpen} className="min-w-0 flex-1 text-left" title="Ver conversación">
        <p className="truncate text-sm font-semibold">
          {chat.name || phone(chat.waId)}{" "}
          <span className="font-normal text-[#8b9bb4]">· {fmt(chat.lastAt)}</span>
        </p>
        {detail && <p className="truncate text-xs text-[#1c62ff]">{detail}</p>}
        <p className="truncate text-xs text-[#8b9bb4]">
          {chat.lastRole ? `${ROLE_LABEL[chat.lastRole]}: ` : ""}
          {chat.lastText}
        </p>
      </button>
      {actions}
    </div>
  );
}

export function BotDashboard() {
  const [state, setState] = useState<BotState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newNumber, setNewNumber] = useState("");
  const [newNote, setNewNote] = useState("");
  const [openChat, setOpenChat] = useState<{ waId: string; name: string | null; history: HistoryMsg[] } | null>(null);

  const load = useCallback(
    () =>
      api<BotState>("state")
        .then((s) => {
          setState(s);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Error"))
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    const tick = () => void load();
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try {
      await fn();
      if (ok) toast.success(ok);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  async function open(chat: ChatSummary) {
    try {
      const data = await api<{ history: HistoryMsg[] }>(`chats/${chat.waId}`);
      setOpenChat({ waId: chat.waId, name: chat.name, history: data.history });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  }

  function toggleEnabled() {
    if (!state) return;
    const next = !state.enabled;
    run(
      () => api("enabled", { method: "POST", body: JSON.stringify({ enabled: next }) }),
      next ? "Bot prendido" : "Bot apagado: no va a contestar a nadie"
    );
  }

  function addExcluded(e: React.FormEvent) {
    e.preventDefault();
    if (!newNumber.trim()) return toast.error("Escribí el número");
    run(async () => {
      await api("excluded", { method: "POST", body: JSON.stringify({ number: newNumber, note: newNote }) });
      setNewNumber("");
      setNewNote("");
    }, "Número agregado: el bot no le va a contestar");
  }

  if (loading) return <p className="py-10 text-center text-sm text-[#8b9bb4]">Cargando el bot…</p>;

  if (error || !state) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <p className="mb-2 font-semibold">No se pudo conectar con el bot</p>
        <p className="mb-5 text-sm text-[#8b9bb4]">{error}</p>
        <Button variant="outline" onClick={load}>
          <RefreshCw /> Reintentar
        </Button>
      </div>
    );
  }

  const budget = state.monthlyBudgetUsd > 0 ? ` de US$${state.monthlyBudgetUsd}` : "";

  return (
    <div className="space-y-5 pb-16">
      {/* Estado general */}
      <section className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "h-3 w-3 rounded-full",
              state.enabled ? "bg-emerald-400 shadow-[0_0_10px] shadow-emerald-400/60" : "bg-red-500"
            )}
          />
          <div>
            <p className="font-bold">{state.enabled ? "Bot prendido" : "Bot apagado"}</p>
            <p className="text-xs text-[#8b9bb4]">
              {state.dryRun ? "Modo prueba: no envía mensajes reales · " : ""}
              {state.model} · Gasto de {state.month}: US${state.spend.usd.toFixed(2)}
              {budget} ({state.spend.calls} respuestas)
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" onClick={load} disabled={busy} title="Actualizar">
            <RefreshCw />
          </Button>
          <Button variant={state.enabled ? "outline" : "default"} onClick={toggleEnabled} disabled={busy}>
            <Power /> {state.enabled ? "Apagar bot" : "Prender bot"}
          </Button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Pendientes */}
        <Panel title={`Esperando a Coqui (${state.pending.length})`}>
          {state.pending.length === 0 ? (
            <p className="text-sm text-[#8b9bb4]">Nada pendiente.</p>
          ) : (
            state.pending.map((c) => (
              <ChatRow
                key={c.waId}
                chat={c}
                detail={c.handoff?.reason}
                onOpen={() => open(c)}
                actions={
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => run(() => api(`chats/${c.waId}/resume`, { method: "POST" }), "El bot vuelve a responder en ese chat")}
                    title="Que el bot siga respondiendo"
                  >
                    <Play /> Reactivar
                  </Button>
                }
              />
            ))
          )}
        </Panel>

        {/* Pausados */}
        <Panel title={`Chats donde el bot está callado (${state.paused.length})`}>
          {state.paused.length === 0 ? (
            <p className="text-sm text-[#8b9bb4]">Ninguno.</p>
          ) : (
            state.paused.map((c) => (
              <ChatRow
                key={c.waId}
                chat={c}
                detail={REASON_LABEL[c.paused?.reason || ""] || c.paused?.reason}
                onOpen={() => open(c)}
                actions={
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => run(() => api(`chats/${c.waId}/resume`, { method: "POST" }), "El bot vuelve a responder en ese chat")}
                  >
                    <Play /> Reactivar
                  </Button>
                }
              />
            ))
          )}
        </Panel>
      </div>

      {/* Excluidos */}
      <Panel title={`Números a los que el bot no contesta (${state.excluded.length})`}>
        <p className="mb-4 text-xs text-[#8b9bb4]">
          Además de estos, el bot ignora automáticamente los {state.knownCount} contactos y chats previos del celular de Coqui.
        </p>
        <form onSubmit={addExcluded} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input placeholder="Número (ej: 342 555-1234 o +54 9 342 5551234)" value={newNumber} onChange={(e) => setNewNumber(e.target.value)} />
          <Input placeholder="Nota (ej: proveedor)" value={newNote} onChange={(e) => setNewNote(e.target.value)} className="sm:max-w-48" />
          <Button type="submit" disabled={busy}>
            <Plus /> Agregar
          </Button>
        </form>
        {state.excluded.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {state.excluded.map((e) => (
              <span key={e.number} className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pr-1 pl-3 text-xs">
                {phone(e.number)}
                {e.note && <span className="text-[#8b9bb4]">· {e.note}</span>}
                {e.removable ? (
                  <button
                    onClick={() => run(() => api(`excluded/${e.number}`, { method: "DELETE" }), "Número quitado")}
                    className="rounded-full p-1 text-[#8b9bb4] hover:bg-white/10 hover:text-white"
                    title="Quitar"
                  >
                    <X size={12} />
                  </button>
                ) : (
                  <span className="pr-2" />
                )}
              </span>
            ))}
          </div>
        )}
      </Panel>

      {/* Recientes */}
      <Panel title="Últimas conversaciones">
        {state.recent.length === 0 ? (
          <p className="text-sm text-[#8b9bb4]">Todavía no hay conversaciones.</p>
        ) : (
          state.recent.map((c) => (
            <ChatRow
              key={c.waId}
              chat={c}
              onOpen={() => open(c)}
              actions={
                c.paused ? (
                  <span className="text-xs text-[#8b9bb4]">callado</span>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => run(() => api(`chats/${c.waId}/pause`, { method: "POST" }), "El bot no va a responder más en ese chat")}
                    title="Que el bot no responda más en este chat"
                  >
                    <Pause /> Callar
                  </Button>
                )
              }
            />
          ))
        )}
      </Panel>

      {/* Conversación abierta */}
      {openChat && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={() => setOpenChat(null)}>
          <div className="glass-panel flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <p className="flex items-center gap-2 font-semibold">
                <MessageCircle size={16} /> {openChat.name || phone(openChat.waId)}
              </p>
              <button onClick={() => setOpenChat(null)} className="rounded-full p-1 hover:bg-white/10" title="Cerrar">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2 overflow-y-auto p-4">
              {openChat.history.map((m, i) => (
                <div key={i} className={cn("flex", m.role === "customer" ? "justify-start" : "justify-end")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap",
                      m.role === "customer" && "bg-white/10",
                      m.role === "bot" && "bg-[#1c62ff]/80",
                      m.role === "owner" && "bg-emerald-600/80"
                    )}
                  >
                    <p className="mb-0.5 text-[10px] opacity-70">
                      {ROLE_LABEL[m.role]} · {fmt(m.ts)}
                    </p>
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
