export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="1.25" y="1.25" width="21.5" height="21.5" stroke="currentColor" strokeWidth="2.5" />
      <path d="M6.5 7.5 12 17l5.5-9.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="12" cy="5" r="1.5" fill="currentColor" />
    </svg>
  );
}
