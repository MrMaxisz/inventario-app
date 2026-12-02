export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="12" fill="#1c2631" />
      <rect x="13" y="19" width="38" height="33" rx="3" fill="none" stroke="#e3e9ef" strokeWidth="3" />
      <path d="M13 28h38" stroke="#e3e9ef" strokeWidth="3" />
      <path d="M36 9 23 36h9l-5 21 15-28h-9l5-20z" fill="#e5a019" />
    </svg>
  );
}
