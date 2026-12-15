"use client";

import { useSyncExternalStore } from "react";
import { NAVIDAD, navidadVigente } from "@/lib/navidad";

const sinSuscripcion = () => () => {};

/**
 * true mientras la skin navideña esté activa. En el servidor depende solo del flag;
 * en el navegador además se corta sola después de `NAVIDAD.hasta`.
 */
export function useNavidad() {
  return useSyncExternalStore(
    sinSuscripcion,
    () => navidadVigente(),
    () => NAVIDAD.activa
  );
}

function suscribirReducirMovimiento(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** true si el usuario pidió reducir animaciones (en el servidor se asume que sí). */
export function useReducirMovimiento() {
  return useSyncExternalStore(
    suscribirReducirMovimiento,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true
  );
}

function suscribirSegundos(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}

/** Segundo actual (epoch), actualizado cada segundo. null en el servidor. */
export function useSegundoActual() {
  return useSyncExternalStore<number | null>(
    suscribirSegundos,
    () => Math.floor(Date.now() / 1000),
    () => null
  );
}
