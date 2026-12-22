/** Glossy teal shield with a check and an orbit ring: decoration on the home hero and the profile card. */
export function ShieldBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={className}>
      <defs>
        <linearGradient id="sb-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="0.45" stopColor="#14b8a6" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
        <linearGradient id="sb-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id="sb-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      <ellipse cx="60" cy="66" rx="54" ry="17" transform="rotate(-18 60 66)" fill="none" stroke="#a3e635" strokeOpacity="0.55" strokeWidth="5" filter="url(#sb-glow)" />
      <path d="M60 8 98 22v30c0 26-16 45-38 56C38 97 22 78 22 52V22Z" fill="url(#sb-shield)" stroke="#ccfbf1" strokeWidth="3" />
      <path d="M60 8 98 22v30c0 26-16 45-38 56Z" fill="#0f766e" fillOpacity="0.25" />
      <path d="M60 14 28 26v26c0 10 3 19 8 27L60 14Z" fill="url(#sb-shine)" />
      <path d="m42 56 12 12 25-26" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      {/* Front half of the orbit passes over the shield. */}
      <path d="M8 84c20 8 70-6 104-34" fill="none" stroke="#bef264" strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="86" r="4" fill="#ecfccb" />
    </svg>
  );
}
