// Platewise işareti: tabağı gösteren açık halka ve halkanın boşluğundan çıkan onay çizgisi.
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="pw-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b6bff" />
          <stop offset="1" stopColor="#1534c9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#pw-tile)" />
      <path d="M46.4 29.6A17 17 0 1 1 34.4 17.6" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" />
      <path d="M22.5 34.5l7 7L50 16.5" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={className} style={{ fontWeight: 800, letterSpacing: "-0.03em" }}>
      Plate<span style={{ fontWeight: 500 }}>wise</span>
    </span>
  );
}
