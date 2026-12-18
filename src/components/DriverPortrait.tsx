import React from 'react';

interface DriverPortraitProps {
  name: string;
  number: number;
  teamColor: string;
  accentColor?: string;
  helmetColor: string;
  visorColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const DriverPortrait: React.FC<DriverPortraitProps> = ({
  name,
  number,
  teamColor,
  accentColor = '#FACC15',
  helmetColor,
  visorColor = '#0F172A',
  size = 'md',
}) => {
  const dims =
    size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'h-20 w-20' : 'h-14 w-14';

  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0B0D12] ${dims}`}
      title={`${name} #${number}`}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full">
        <defs>
          <linearGradient id={`bg-${number}-${initials}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={teamColor} stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0B0D12" stopOpacity="1" />
          </linearGradient>
        </defs>
        <rect width="80" height="80" fill={`url(#bg-${number}-${initials})`} />
        {/* Racing Suit Shoulders */}
        <path
          d="M12 80 C14 58, 26 52, 40 52 C54 52, 66 58, 68 80 Z"
          fill={teamColor}
        />
        <path d="M31 54 L40 66 L49 54" fill="none" stroke={accentColor} strokeWidth="2.5" />
        {/* Helmet Shell */}
        <circle cx="40" cy="34" r="18" fill={helmetColor} />
        <path
          d="M24 31 Q40 20 56 31 L55 39 Q40 43 25 39 Z"
          fill={visorColor}
          stroke="#CBD5E1"
          strokeWidth="1.2"
        />
        {/* Helmet Crown Stripe */}
        <path d="M36 16 L44 16 L43 25 L37 25 Z" fill={accentColor} />
      </svg>
      <span className="absolute bottom-0.5 right-1 font-mono-tabular text-[10px] font-extrabold text-white drop-shadow">
        #{number}
      </span>
    </div>
  );
};
