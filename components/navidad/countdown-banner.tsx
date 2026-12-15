"use client";

import { NAVIDAD } from "@/lib/navidad";
import { useNavidad, useSegundoActual } from "@/components/navidad/use-navidad";

type Restante = { dias: number; horas: number; minutos: number; segundos: number };

function calcular(objetivo: number, ahoraSeg: number): Restante {
  const s = Math.max(0, Math.floor(objetivo / 1000) - ahoraSeg);
  return {
    dias: Math.floor(s / 86400),
    horas: Math.floor((s % 86400) / 3600),
    minutos: Math.floor((s % 3600) / 60),
    segundos: s % 60,
  };
}

/** Una cajita de dígito. Al cambiar el valor se vuelve a montar y corre la animación "flip". */
function Digito({ valor }: { valor: string }) {
  return (
    <span className="navidad-digito relative inline-flex h-7 w-5 items-center justify-center overflow-hidden rounded-[4px] bg-[#1f2329] font-heading text-base font-bold text-white tabular-nums shadow-[inset_0_-2px_0_rgba(0,0,0,0.35)] md:h-8 md:w-6 md:text-lg">
      <span key={valor} className="navidad-flip block">
        {valor}
      </span>
      {/* Línea del medio, como un reloj de paletas */}
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-black/45" />
    </span>
  );
}

function Bloque({ valor, etiqueta }: { valor: number | null; etiqueta: string }) {
  const texto = valor === null ? "--" : String(valor).padStart(2, "0");
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex gap-[3px]">
        {texto.split("").map((c, i) => (
          <Digito key={i} valor={c} />
        ))}
      </div>
      <span className="text-[9px] font-semibold tracking-wide text-white/90 uppercase md:text-[10px]">
        {etiqueta}
      </span>
    </div>
  );
}

/** Banner rojo superior con la cuenta regresiva de "Tesla Navidad". */
export function NavidadCountdownBanner() {
  const objetivo = new Date(NAVIDAD.objetivo).getTime();
  const visible = useNavidad();
  // null en el servidor (muestra "--"), así no hay diferencias al hidratar.
  const ahora = useSegundoActual();
  const restante = ahora === null ? null : calcular(objetivo, ahora);

  if (!visible) return null;

  const termino = restante !== null && restante.dias + restante.horas + restante.minutos + restante.segundos === 0;

  return (
    <div
      role="region"
      aria-label="Promoción Tesla Navidad"
      className="relative z-[51] overflow-hidden bg-[#c41e3a] px-4 py-2 text-center text-white"
    >
      <p className="font-heading text-sm font-semibold md:text-base">
        {termino ? NAVIDAD.textoFinal : NAVIDAD.texto}
      </p>
      {!termino && (
        <div
          className="mt-1.5 flex items-start justify-center gap-4 md:gap-6"
          aria-live="off"
        >
          <Bloque valor={restante?.dias ?? null} etiqueta="Días" />
          <Bloque valor={restante?.horas ?? null} etiqueta="Horas" />
          <Bloque valor={restante?.minutos ?? null} etiqueta="Minutos" />
          <Bloque valor={restante?.segundos ?? null} etiqueta="Segundos" />
        </div>
      )}
    </div>
  );
}
