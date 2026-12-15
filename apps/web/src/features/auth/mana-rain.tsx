/** Gotas caindo no painel do login (decorativo, igual ao postomolas). */
const DROPS = Array.from({ length: 30 }, (_, i) => ({
  left: `${3 + ((i * 3.2) % 94)}%`,
  size: 5 + (i % 5) * 1.8,
  opacity: 0.08 + (i % 6) * 0.04,
  duration: 4 + (i % 7) * 0.85,
  delay: -((i * 0.41) % 9),
}))

export function ManaRain() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] overflow-hidden motion-reduce:hidden">
      <style>{`
        @keyframes mana-fall {
          0%   { transform: translateY(-50px); opacity: 0; }
          8%   { opacity: 1; }
          88%  { opacity: 1; }
          100% { transform: translateY(110vh); opacity: 0; }
        }
      `}</style>
      {DROPS.map((d, i) => (
        <svg
          key={i}
          viewBox="0 0 10 14"
          fill="white"
          style={{
            position: 'absolute',
            left: d.left,
            top: 0,
            width: d.size,
            height: d.size * 1.5,
            opacity: d.opacity,
            animation: `mana-fall ${d.duration}s ${d.delay}s linear infinite`,
          }}
        >
          <path d="M5 0.5 C7.5 4, 9 7, 9 9.5 a4 4 0 1 1 -8 0 C1 7, 2.5 4, 5 0.5 Z" />
        </svg>
      ))}
    </div>
  )
}
