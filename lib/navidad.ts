/**
 * Skin navideña ("Tesla Navidad").
 *
 * Para sacarla después de las fiestas alcanza con poner `activa: false`
 * (o la variable de entorno NEXT_PUBLIC_NAVIDAD=off en Vercel, sin tocar código).
 * Igual se apaga sola en el navegador cuando pasa la fecha `hasta`.
 *
 * Las fechas van con el huso de Argentina (-03:00).
 */
export const NAVIDAD = {
  activa: process.env.NEXT_PUBLIC_NAVIDAD !== "off",
  /** Hasta cuándo dura la cuenta regresiva del banner. */
  objetivo: "2026-12-25T00:00:00-03:00",
  /** Texto del banner mientras corre la cuenta. */
  texto: "¡Aprovechá Tesla Navidad!",
  /** Texto del banner cuando la cuenta llegó a cero. */
  textoFinal: "¡Feliz Navidad! Gracias por elegirnos 🎄",
  /** Después de esta fecha la skin desaparece sola (Reyes). */
  hasta: "2027-01-07T00:00:00-03:00",
} as const;

export function navidadVigente(ahora = Date.now()) {
  return NAVIDAD.activa && ahora < new Date(NAVIDAD.hasta).getTime();
}
