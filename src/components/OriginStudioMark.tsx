interface OriginStudioMarkProps {
  className?: string;
  variant?: 'light' | 'dark';
}

export function OriginStudioMark({
  className = 'h-6 w-6',
  variant = 'light',
}: OriginStudioMarkProps) {
  const strokeMain = variant === 'light' ? '#FFFFFF' : '#090D16';
  const accentFill = variant === 'light' ? '#60A5FA' : '#254EDB';

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="16"
        cy="16"
        r="12"
        stroke={strokeMain}
        strokeWidth="2.4"
        strokeDasharray="56 19.4"
        strokeLinecap="round"
        transform="rotate(-35 16 16)"
      />
      <circle cx="16" cy="16" r="4.25" fill={accentFill} />
      <circle cx="25.2" cy="8.2" r="2" fill={strokeMain} />
    </svg>
  );
}

interface OriginStudioBadgeProps {
  theme?: 'dark' | 'light';
  className?: string;
}

export function OriginStudioBadge({
  theme = 'light',
  className = '',
}: OriginStudioBadgeProps) {
  const isDark = theme === 'dark';

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <OriginStudioMark
        variant={isDark ? 'light' : 'dark'}
        className="h-4 w-4 shrink-0"
      />
      <span
        className={`text-xs tracking-tight ${
          isDark ? 'text-slate-400' : 'text-slate-500'
        }`}
      >
        Produzido por{' '}
        <strong
          className={`font-semibold ${
            isDark ? 'text-white' : 'text-[#090D16]'
          }`}
        >
          Origin Studio
        </strong>
      </span>
    </div>
  );
}
