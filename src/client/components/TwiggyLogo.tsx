import React from 'react';

interface TwiggyLogoProps {
  compact?: boolean;
}

/**
 * Custom, unique Twiggy brand mark:
 * Fresh lime cloche/bowl sprouting twin curved leaves that form a stylized "t" stem & smile.
 */
export const TwiggyLogo: React.FC<TwiggyLogoProps> = ({ compact = false }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-[#C8FA72] via-[#B6F25C] to-[#8CE02C] shadow-[0_6px_18px_-4px_rgba(182,242,92,0.65)] ring-2 ring-white/25">
        <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none" aria-hidden="true">
          {/* Twin sprout leaves forming the "twig" of Twiggy */}
          <path
            d="M20 15C20 9 14.5 6 10 8C10 13.5 14 16 20 15Z"
            fill="#04332C"
          />
          <path
            d="M20 15C20 8.5 25.5 5.5 30 7.5C30 13 26 16 20 15Z"
            fill="#0B5C4E"
          />
          {/* Stylized serving cloche / happy food bowl */}
          <path
            d="M9 22.5C9 17.8 13.9 14.5 20 14.5C26.1 14.5 31 17.8 31 22.5H9Z"
            fill="#04332C"
          />
          {/* Tray base & gentle smile accent */}
          <rect x="7" y="24.5" width="26" height="3.2" rx="1.6" fill="#04332C" />
          <path
            d="M14.5 30.2C16.2 32.1 23.8 32.1 25.5 30.2"
            stroke="#04332C"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Tiny shine arc on dome */}
          <path
            d="M13.5 20C14.3 18.2 16 17.1 18.1 16.8"
            stroke="#C8FA72"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="leading-none">
          <div className="flex items-center gap-1.5">
            <span className="text-[21px] sm:text-2xl font-black tracking-tight text-white">
              Twig<span className="text-limezest-400">gy</span>
            </span>
            <span className="hidden xs:inline-flex rounded-full bg-gradient-to-r from-blue-600 to-sky-500 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-sm">
              + Genie
            </span>
          </div>
          <span className="hidden sm:block text-[9px] font-semibold tracking-wider text-forest-200/80 uppercase mt-0.5">
            Fresh · Safe · MCP
          </span>
        </div>
      )}
    </div>
  );
};
