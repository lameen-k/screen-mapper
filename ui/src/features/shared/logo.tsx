/** The app icon, drawn simpler so that it stays clear when small. The same as `public/favicon.svg`. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path
        d="M11 16H16M21 10H18.5A2.5 2.5 0 0 0 16 12.5V19.5A2.5 2.5 0 0 0 18.5 22H21"
        fill="none"
        stroke="#fff"
        strokeWidth="1.6"
        strokeOpacity=".75"
      />
      <rect x="4.5" y="10" width="7" height="12" rx="2" fill="#fff" />
      <rect x="21" y="5.5" width="6.5" height="9" rx="1.9" fill="#fff" />
      <rect x="21" y="17.5" width="6.5" height="9" rx="1.9" fill="#fff" />
    </svg>
  );
}
