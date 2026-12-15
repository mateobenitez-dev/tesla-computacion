/** Gorrito de Papá Noel que se apoya sobre la "A" del logo en la barra. */
export function GorroNavidad({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      data-intro-target
      viewBox="0 0 64 56"
      className={`pointer-events-none ${className}`}
    >
      {/* Cuerpo rojo */}
      <path d="M8 44 C14 22 30 6 46 8 C54 9 58 16 58 26 C52 20 46 20 42 26 C38 32 40 40 40 44 Z" fill="#d62839" />
      <path d="M8 44 C14 22 30 6 46 8 C40 12 30 22 24 44 Z" fill="#ff4d5e" opacity="0.45" />
      {/* Pompón */}
      <circle cx="56" cy="30" r="6.5" fill="#ffffff" />
      {/* Borde de piel */}
      <rect x="3" y="40" width="42" height="12" rx="6" fill="#ffffff" />
      <rect x="3" y="46" width="42" height="6" rx="3" fill="#dfe6f0" />
    </svg>
  );
}
