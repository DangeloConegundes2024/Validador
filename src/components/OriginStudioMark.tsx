interface BrandMarkProps {
  className?: string;
  variant?: 'light' | 'dark';
}

export function ValidadorMark({
  className = 'h-6 w-6',
  variant = 'light',
}: BrandMarkProps) {
  const shieldFill = '#C62828';
  const shieldStroke = '#D4AF37';

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M16 2.8L5.2 7.1V15.3C5.2 22.1 9.8 27.6 16 29.6C22.2 27.6 26.8 22.1 26.8 15.3V7.1L16 2.8Z"
        fill={shieldFill}
        stroke={shieldStroke}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M11.1 16.3L14.5 19.7L21.3 12.6"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface OriginStudioMarkProps {
  className?: string;
  variant?: 'light' | 'dark';
}

export function OriginStudioMark({
  className = 'h-6 w-6',
  variant: _variant = 'light',
}: OriginStudioMarkProps) {
  // Cor oficial do manual Origin Studio (#00C2A8) com recorte central transparente.
  const fillColor = '#00C2A8';

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M50 4.5C53.2 4.5 57.6 10.6 62.6 20.6C68.6 32.6 72.1 45.4 72.7 56.1C79.5 63.3 85.4 74.2 87.3 85.1C87.9 88.6 84.4 91.2 81.3 89.4C75.7 86.2 70.6 81.9 66.2 77.7C65.2 76.7 63.6 77.1 63 78.3C60.1 84.1 55.6 89.8 52.3 91.8C50.9 92.7 49.1 92.7 47.7 91.8C44.4 89.8 39.9 84.1 37 78.3C36.4 77.1 34.8 76.7 33.8 77.7C29.4 81.9 24.3 86.2 18.7 89.4C15.6 91.2 12.1 88.6 12.7 85.1C14.6 74.2 20.5 63.3 27.3 56.1C27.9 45.4 31.4 32.6 37.4 20.6C42.4 10.6 46.8 4.5 50 4.5ZM50 32.8C44.1 32.8 39.3 37.6 39.3 43.5C39.3 49.4 44.1 54.2 50 54.2C55.9 54.2 60.7 49.4 60.7 43.5C60.7 37.6 55.9 32.8 50 32.8Z"
        fill={fillColor}
      />
    </svg>
  );
}

interface OriginStudioBadgeProps {
  theme?: 'dark' | 'light';
  showTagline?: boolean;
  className?: string;
}

export function OriginStudioBadge({
  theme = 'light',
  showTagline = false,
  className = '',
}: OriginStudioBadgeProps) {
  const isDark = theme === 'dark';

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <OriginStudioMark
        variant={isDark ? 'light' : 'dark'}
        className="h-5 w-5 shrink-0"
      />
      <div className="leading-tight">
        <span
          className={`block text-[11px] tracking-tight ${
            isDark ? 'text-slate-300' : 'text-[#64748B]'
          }`}
        >
          Produzido por{' '}
          <strong
            className={`font-bold tracking-[0.04em] ${
              isDark ? 'text-white' : 'text-[#001117]'
            }`}
          >
            ORIGIN
          </strong>{' '}
          <span className="font-semibold tracking-[0.08em] text-[#00C2A8]">
            STUDIO
          </span>
        </span>
        {showTagline && (
          <span
            className={`mt-0.5 block text-[10px] tracking-[0.1em] uppercase ${
              isDark ? 'text-slate-400' : 'text-[#64748B]'
            }`}
          >
            Criamos o futuro digital
          </span>
        )}
      </div>
    </div>
  );
}
