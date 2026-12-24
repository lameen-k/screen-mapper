export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <rect x="6.5" y="7" width="8" height="14" rx="2.2" fill="#fff" />
      <rect x="17.5" y="11" width="8" height="14" rx="2.2" fill="#fff" fillOpacity=".55" />
    </svg>
  );
}
