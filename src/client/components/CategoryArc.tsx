import React from 'react';
import { motion } from 'framer-motion';

interface CategoryArcProps {
  selectedCuisine: string;
  onSelect: (cuisine: string) => void;
}

/**
 * Exact quadratic curve offsets matched to Header.tsx arch (Q720,-20 1440,72 at h-16 / 64px)
 * so every circle sits 50% on the deep forest green header and 50% on the warm cream background.
 */
const CATEGORIES = [
  { key: '', label: 'All', emoji: '✨', drop: 'sm:translate-y-[16px]' },
  { key: 'Biryani', label: 'Biryani', emoji: '🍲', drop: 'sm:translate-y-[9px]' },
  { key: 'South Indian', label: 'South', emoji: '🥞', drop: 'sm:translate-y-[4px]' },
  { key: 'North Indian', label: 'North', emoji: '🍛', drop: 'sm:translate-y-[1px]' },
  { key: 'Chinese', label: 'Chinese', emoji: '🍜', drop: 'sm:translate-y-[0px]' },
  { key: 'Street Food', label: 'Chaat', emoji: '🥟', drop: 'sm:translate-y-[1px]' },
  { key: 'Healthy', label: 'Healthy', emoji: '🥗', drop: 'sm:translate-y-[4px]' },
  { key: 'Seafood', label: 'Seafood', emoji: '🍤', drop: 'sm:translate-y-[9px]' },
  { key: 'Desserts', label: 'Sweets', emoji: '🍨', drop: 'sm:translate-y-[16px]' },
];

export const CategoryArc: React.FC<CategoryArcProps> = ({ selectedCuisine, onSelect }) => {
  return (
    <div className="relative z-20 mx-auto -mt-[62px] sm:-mt-[81px] max-w-5xl px-4">
      <div className="flex items-start justify-start sm:justify-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar pb-8 pt-2 touch-pan-x">
        {CATEGORIES.map((cat, idx) => {
          const active = selectedCuisine === cat.key;
          return (
            <div key={cat.label} className={`shrink-0 ${cat.drop}`}>
              <motion.button
                initial={{ opacity: 0, y: 12, scale: 0.85 }}
                animate={{
                  opacity: 1,
                  y: [0, -3, 0],
                  scale: 1,
                }}
                transition={{
                  opacity: { duration: 0.35, delay: idx * 0.04 },
                  scale: { type: 'spring', stiffness: 260, damping: 18, delay: idx * 0.04 },
                  y: {
                    duration: 2.9 + (idx % 3) * 0.35,
                    repeat: Infinity,
                    repeatType: 'mirror',
                    ease: 'easeInOut',
                    delay: idx * 0.2,
                  },
                }}
                whileHover={{ y: -8, scale: 1.12, rotate: idx % 2 === 0 ? -4 : 4 }}
                whileTap={{ scale: 0.88 }}
                onClick={() => onSelect(active && cat.key !== '' ? '' : cat.key)}
                className="group flex flex-col items-center gap-2"
              >
                <div
                  className={`relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full text-2xl sm:text-3xl transition-all duration-200 ${
                    active
                      ? 'bg-limezest-400 ring-4 ring-white shadow-[0_10px_24px_-4px_rgba(4,51,44,0.28)] scale-105'
                      : 'bg-cream-100 hover:bg-cream-200 ring-2 ring-white shadow-[0_8px_20px_-6px_rgba(4,51,44,0.2)] group-hover:shadow-[0_14px_26px_-6px_rgba(4,51,44,0.28)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="catPulse"
                      className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-limezest-400 animate-ping opacity-35"
                    />
                  )}
                  <motion.span
                    className="relative z-10 inline-block"
                    whileHover={{ scale: 1.18, rotate: [0, -10, 10, 0] }}
                    transition={{ duration: 0.35 }}
                  >
                    {cat.emoji}
                  </motion.span>
                </div>
                <span
                  className={`text-[11px] sm:text-xs font-bold tracking-tight transition-colors ${
                    active
                      ? 'text-[#04332C] underline decoration-limezest-500 decoration-2 underline-offset-4'
                      : 'text-[#1F2937]/85 group-hover:text-[#04332C]'
                  }`}
                >
                  {cat.label}
                </span>
              </motion.button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
