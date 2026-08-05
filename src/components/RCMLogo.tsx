import React from 'react';
import { ThemeType } from '../types';

interface RCMLogoProps {
  className?: string;
  theme?: ThemeType;
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const RotaryWheelSVG: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Official Rotary Gold (#F7A81B) 24-Tooth Gear Wheel Emblem matching official Mark of Excellence */}
      <g fill="#F7A81B">
        {Array.from({ length: 24 }).map((_, i) => {
          const angle = (i * 360) / 24;
          return (
            <rect
              key={i}
              x="45.5"
              y="1"
              width="9"
              height="11"
              rx="1.5"
              transform={`rotate(${angle} 50 50)`}
            />
          );
        })}
        {/* Main Solid Gold Outer Rim */}
        <circle cx="50" cy="50" r="44" fill="#F7A81B" />
      </g>

      {/* White / Transparent Circular Band for 'ROTARY INTERNATIONAL' lettering */}
      <circle cx="50" cy="50" r="37.5" fill="#FFFFFF" />

      {/* Inner Gold Wheel Ring */}
      <circle cx="50" cy="50" r="26.5" fill="#F7A81B" />

      {/* Inner White / Transparent Background between 6 Spokes */}
      <circle cx="50" cy="50" r="23" fill="#FFFFFF" />

      {/* 6 Gold Spokes */}
      <g stroke="#F7A81B" strokeWidth="5.5" strokeLinecap="round">
        {Array.from({ length: 6 }).map((_, i) => {
          const angle = i * 60;
          const rad = (angle * Math.PI) / 180;
          const x1 = 50 + 7 * Math.cos(rad);
          const y1 = 50 + 7 * Math.sin(rad);
          const x2 = 50 + 24 * Math.cos(rad);
          const y2 = 50 + 24 * Math.sin(rad);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>

      {/* Center Gold Axle Hub */}
      <circle cx="50" cy="50" r="10" fill="#F7A81B" />

      {/* Center Keyway Hole (White / Transparent cutout) */}
      <circle cx="50" cy="50" r="4.8" fill="#FFFFFF" />
      <rect x="48.3" y="41.5" width="3.4" height="4.5" fill="#FFFFFF" />

      {/* Text 'ROTARY' and 'INTERNATIONAL' in Gold inside White Circular Band */}
      <path
        id="rotaryTopArc"
        d="M 18,50 A 32,32 0 0,1 82,50"
        fill="none"
      />
      <path
        id="rotaryBottomArc"
        d="M 82,50 A 32,32 0 0,1 18,50"
        fill="none"
      />

      <text fill="#F7A81B" fontSize="8.5" fontWeight="900" fontFamily="sans-serif" letterSpacing="1.8">
        <textPath href="#rotaryTopArc" startOffset="50%" textAnchor="middle">
          ROTARY
        </textPath>
      </text>

      <text fill="#F7A81B" fontSize="6.2" fontWeight="800" fontFamily="sans-serif" letterSpacing="1.1">
        <textPath href="#rotaryBottomArc" startOffset="50%" textAnchor="middle">
          INTERNATIONAL
        </textPath>
      </text>

      {/* Trademark Symbol ® */}
      <text x="88" y="82" fill="#F7A81B" fontSize="7" fontWeight="bold" fontFamily="sans-serif">
        ®
      </text>
    </svg>
  );
};

export const RCMLogo: React.FC<RCMLogoProps> = ({
  className = '',
  theme = 'light',
  showTagline = true,
  size = 'md',
}) => {
  const isDark = theme === 'dark';

  // Dimension scaling
  const textRotarySize =
    size === 'sm' ? 'text-lg sm:text-xl' : size === 'lg' ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl';
  const textClubSize =
    size === 'sm' ? 'text-[11px] sm:text-xs' : size === 'lg' ? 'text-xs sm:text-sm' : 'text-xs sm:text-sm';
  const wheelSize =
    size === 'sm' ? 'w-8 h-8 sm:w-9 sm:h-9' : size === 'lg' ? 'w-11 h-11 sm:w-13 sm:h-13' : 'w-10 h-10 sm:w-11 sm:h-11';

  return (
    <div
      className={`inline-flex items-center gap-2.5 sm:gap-3 select-none transition-transform duration-200 group hover:opacity-95 shrink-0 whitespace-nowrap ${className}`}
    >
      {/* Left Side: Official Rotary Gold Wheel Emblem */}
      <div className="shrink-0 flex items-center justify-center">
        <RotaryWheelSVG className={`${wheelSize} drop-shadow-md group-hover:scale-105 transition-transform duration-300`} />
      </div>

      {/* Right Side: Typography for "Rotary" and "Club of Makati" */}
      <div className="flex flex-col text-left justify-center whitespace-nowrap shrink-0">
        <span
          className={`font-serif font-bold tracking-tight leading-none ${textRotarySize} ${
            isDark ? 'text-white' : 'text-[#243447]'
          }`}
        >
          Rotary
        </span>
        <span
          className={`font-sans font-semibold tracking-wide mt-0.5 leading-snug ${textClubSize} ${
            isDark ? 'text-slate-200' : 'text-[#243447]/90'
          }`}
        >
          Club of Makati
        </span>

        {showTagline && (
          <span
            className="text-[9px] sm:text-[10px] font-montserrat font-extrabold uppercase tracking-wider mt-0.5 leading-none text-[#F7A81B]"
          >
            The Mother Club • Est. 1966
          </span>
        )}
      </div>
    </div>
  );
};
