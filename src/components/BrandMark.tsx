export function BrandMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" className="fill-navy-900 dark:fill-navy-700" />
      <path
        d="M18 8v19M11.5 12h13M13 27h10"
        stroke="#D1AD5B"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M11.5 12l-3 7.5a3.2 3.2 0 006 0l-3-7.5zm13 0l-3 7.5a3.2 3.2 0 006 0l-3-7.5z"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
