/**
 * Tira de lucecitas navideñas que cuelga del borde inferior de la barra.
 * Puro CSS: titilan alternando colores (rojo, verde, dorado y el azul de marca).
 */
const COLORES = ["#ff3b4a", "#2ecc71", "#ffd166", "#1c62ff"];
const CANTIDAD = 36;

export function Guirnalda() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-full h-4 overflow-hidden"
    >
      {/* El cable */}
      <svg className="absolute inset-x-0 top-0 h-3 w-full" preserveAspectRatio="none" viewBox={`0 0 ${CANTIDAD * 10} 12`}>
        <path
          d={
            "M0,0 " +
            Array.from({ length: CANTIDAD }, (_, i) => `Q${i * 10 + 5},8 ${i * 10 + 10},0`).join(" ")
          }
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="0.8"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="absolute inset-x-0 top-0 flex justify-around">
        {Array.from({ length: CANTIDAD }, (_, i) => {
          const color = COLORES[i % COLORES.length];
          return (
            <span
              key={i}
              className="navidad-luz mt-[3px] block h-[7px] w-[5px] rounded-full"
              style={{
                background: color,
                color,
                animationDelay: `${(i % 4) * 0.45}s`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
