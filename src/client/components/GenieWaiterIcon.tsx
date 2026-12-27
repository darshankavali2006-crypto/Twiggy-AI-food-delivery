import React from 'react';
import { motion } from 'framer-motion';

interface GenieWaiterIconProps {
  size?: number;
  className?: string;
}

/**
 * Custom animated Genie Waiter emblem:
 * A friendly sky-blue genie with a gold headband & crimson jewel, emerging from a swirling lamp tail,
 * happily balancing a golden serving platter/cloche with animated rising steam!
 */
export const GenieWaiterIcon: React.FC<GenieWaiterIconProps> = ({ size = 24, className = '' }) => {
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={`shrink-0 overflow-visible ${className}`}
      aria-hidden="true"
      animate={{ y: [0, -1.8, 0] }}
      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      {/* Swirling golden magic smoke tail */}
      <path
        d="M21 31C21 36 16 37 15 40C14 42.5 18 44 23 42.5C27 41.2 29 38.5 26 36.5"
        stroke="#FCD34D"
        strokeWidth="2.8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M21 31C20 35 16.5 36.5 16 39.5"
        stroke="#38BDF8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Genie torso (sky blue + royal crimson sash) */}
      <path
        d="M14 23C14 19 17.5 18 21.5 18C25.5 18 28.5 19.5 28.5 23L26 32H16.5L14 23Z"
        fill="#38BDF8"
        stroke="#0F256E"
        strokeWidth="1.4"
      />
      {/* Crimson waist sash */}
      <path
        d="M15.8 29.2H26.7L26 32H16.5L15.8 29.2Z"
        fill="#DC2626"
      />
      <rect x="19.8" y="29.4" width="3" height="2.4" rx="0.8" fill="#FCD34D" />

      {/* Genie head */}
      <circle cx="21" cy="13.5" r="5.5" fill="#7DD3FC" stroke="#0F256E" strokeWidth="1.4" />
      {/* Topknot puff */}
      <path
        d="M19.5 8.5C19 5.5 22.5 4.5 24 6.5C22.8 7.5 22 8.2 21.5 8.8"
        fill="#0F256E"
      />
      {/* Gold turban headband + crimson jewel */}
      <path d="M15.8 11.4Q21 9.6 26.2 11.4" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="21" cy="10.7" r="1.4" fill="#DC2626" />
      {/* Happy eyes + smile */}
      <circle cx="19.2" cy="13.8" r="0.85" fill="#0F256E" />
      <circle cx="22.8" cy="13.8" r="0.85" fill="#0F256E" />
      <path d="M19.2 16Q21 17.4 22.8 16" stroke="#0F256E" strokeWidth="1.2" strokeLinecap="round" />

      {/* Left arm on hip */}
      <path
        d="M14.5 21.5C11.5 23 11.5 26 15.2 27"
        stroke="#38BDF8"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Raised right waiter arm holding tray */}
      <motion.g
        animate={{ rotate: [-2.5, 2.5, -2.5] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ originX: '27px', originY: '21px' }}
      >
        <path
          d="M27.5 21.5L33.5 18.2L35.2 14.5"
          stroke="#38BDF8"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Golden serving tray */}
        <rect x="27" y="13.2" width="17" height="2.4" rx="1.2" fill="#FBBF24" stroke="#92400E" strokeWidth="0.9" />
        {/* Shiny golden cloche dome */}
        <path
          d="M29.2 13.2C29.2 9.4 32.1 7.2 35.5 7.2C38.9 7.2 41.8 9.4 41.8 13.2H29.2Z"
          fill="#FDE68A"
          stroke="#B45309"
          strokeWidth="1"
        />
        <circle cx="35.5" cy="6.2" r="1.3" fill="#DC2626" />
        {/* Tiny rising steam sparkles */}
        <motion.path
          d="M33 4.5C32.5 3.2 33.5 2.4 33 1.2"
          stroke="#FDE68A"
          strokeWidth="1.2"
          strokeLinecap="round"
          animate={{ opacity: [0.2, 1, 0.2], y: [0, -1.5, 0] }}
          transition={{ duration: 1.6, repeat: Infinity }}
        />
        <motion.path
          d="M38 4.2C38.5 3 37.6 2.2 38.1 1"
          stroke="#FDE68A"
          strokeWidth="1.2"
          strokeLinecap="round"
          animate={{ opacity: [0.2, 1, 0.2], y: [0, -1.5, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, delay: 0.6 }}
        />
      </motion.g>
    </motion.svg>
  );
};
