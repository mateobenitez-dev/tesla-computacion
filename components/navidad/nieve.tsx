"use client";

import { useEffect, useRef } from "react";
import { useNavidad, useReducirMovimiento } from "@/components/navidad/use-navidad";

/**
 * Nieve suave sobre todo el sitio (canvas fijo, no bloquea clicks).
 * Pocos copos, lentos y semitransparentes para no tapar el contenido.
 * Se apaga si el usuario pidió reducir el movimiento.
 */
export function Nieve() {
  const ref = useRef<HTMLCanvasElement>(null);
  const navidad = useNavidad();
  const reducir = useReducirMovimiento();
  const activa = navidad && !reducir;

  useEffect(() => {
    if (!activa) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    type Copo = { x: number; y: number; r: number; vy: number; fase: number; a: number };
    let copos: Copo[] = [];

    const nuevo = (y?: number): Copo => ({
      x: Math.random() * w,
      y: y ?? Math.random() * h,
      r: 0.8 + Math.random() * 2.2,
      vy: 0.25 + Math.random() * 0.6,
      fase: Math.random() * Math.PI * 2,
      a: 0.35 + Math.random() * 0.45,
    });

    const medir = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cantidad = Math.round(Math.min(90, (w * h) / 16000));
      copos = Array.from({ length: cantidad }, () => nuevo());
    };
    medir();
    window.addEventListener("resize", medir);

    let raf = 0;
    let t = 0;
    const dibujar = () => {
      t += 0.01;
      ctx.clearRect(0, 0, w, h);
      for (const c of copos) {
        c.y += c.vy;
        c.x += Math.sin(t + c.fase) * 0.3;
        if (c.y > h + 5) Object.assign(c, nuevo(-5));
        ctx.globalAlpha = c.a;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
      raf = requestAnimationFrame(dibujar);
    };
    // No gastar batería con la pestaña oculta.
    const visibilidad = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(dibujar);
    };
    document.addEventListener("visibilitychange", visibilidad);
    raf = requestAnimationFrame(dibujar);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", medir);
      document.removeEventListener("visibilitychange", visibilidad);
    };
  }, [activa]);

  if (!activa) return null;
  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-40"
    />
  );
}
