import React, { useState } from 'react';

interface FoodArtworkProps {
  name: string;
  cuisine: string;
  vegType?: 'veg' | 'egg' | 'nonveg';
  size?: 'sm' | 'md' | 'lg';
}

function getDishPhotoUrl(name: string, cuisine: string): string {
  const n = name.toLowerCase();

  // Exact dish matches to our 38 locally bundled real food photos (/images/dishes/*.jpg)
  if (n.includes('aloo paratha') || n.includes('paratha')) return '/images/dishes/aloo-paratha.jpg';
  if (n.includes('bhel')) return '/images/dishes/bhel-puri.jpg';
  if (n.includes('butter chicken')) return '/images/dishes/butter-chicken.jpg';
  if (n.includes('chettinad')) return '/images/dishes/chettinad-chicken.jpg';
  if (n.includes('kathi roll') || n.includes('roll')) return '/images/dishes/kathi-roll.jpg';
  if (n.includes('chilli paneer') || n.includes('manchurian')) return '/images/dishes/manchurian.jpg';
  if (n.includes('brownie') || n.includes('chocolate')) return '/images/dishes/brownie.jpg';
  if (n.includes('chole')) return '/images/dishes/chole-bhature.jpg';
  if (n.includes('crab')) return '/images/dishes/crab-masala.jpg';
  if (n.includes('dabeli')) return '/images/dishes/dabeli.jpg';
  if (n.includes('dal makhani') || n.includes('dal')) return '/images/dishes/dal-makhani.jpg';
  if (n.includes('egg fried rice') || n.includes('egg biryani') || n.includes('egg')) return '/images/dishes/egg-fried-rice.jpg';
  if (n.includes('fish')) return '/images/dishes/fish-fry.jpg';
  if (n.includes('custard')) return '/images/dishes/custard.jpg';
  if (n.includes('gulab jamun') || n.includes('jamun')) return '/images/dishes/gulab-jamun.jpg';
  if (n.includes('idli')) return '/images/dishes/idli-sambar.jpg';
  if (n.includes('jeera rice')) return '/images/dishes/jeera-rice.jpg';
  if (n.includes('kadai paneer') || n.includes('kadhai')) return '/images/dishes/kadai-paneer.jpg';
  if (n.includes('kung pao')) return '/images/dishes/chettinad-chicken.jpg';
  if (n.includes('lemon rice')) return '/images/dishes/lemon-rice.jpg';
  if (n.includes('dosa')) return '/images/dishes/masala-dosa.jpg';
  if (n.includes('vada pav')) return '/images/dishes/vada-pav.jpg';
  if (n.includes('medu vada') || n.includes('vada')) return '/images/dishes/medu-vada.jpg';
  if (n.includes('khichdi')) return '/images/dishes/khichdi.jpg';
  if (n.includes('mutton') || n.includes('rogan josh')) return '/images/dishes/mutton-curry.jpg';
  if (n.includes('paneer biryani')) return '/images/dishes/paneer-biryani.jpg';
  if (n.includes('paneer butter') || n.includes('paneer')) return '/images/dishes/paneer-curry.jpg';
  if (n.includes('pani puri')) return '/images/dishes/pani-puri.jpg';
  if (n.includes('pav bhaji')) return '/images/dishes/pav-bhaji.jpg';
  if (n.includes('chikki') || n.includes('peanut')) return '/images/dishes/peanut-chikki.jpg';
  if (n.includes('prawn') || n.includes('shrimp')) return '/images/dishes/prawn-curry.jpg';
  if (n.includes('quinoa') || n.includes('salad') || n.includes('bowl')) return '/images/dishes/salad.jpg';
  if (n.includes('rasmalai')) return '/images/dishes/rasmalai.jpg';
  if (n.includes('upma')) return '/images/dishes/upma.jpg';
  if (n.includes('schezwan') || n.includes('fried rice')) return '/images/dishes/fried-rice.jpg';
  if (n.includes('sprouts') || n.includes('chaat')) return '/images/dishes/sprouts-chaat.jpg';
  if (n.includes('noodle') || n.includes('hakka')) return '/images/dishes/hakka-noodles.jpg';
  if (n.includes('thali')) return '/images/dishes/veg-thali.jpg';
  if (n.includes('biryani')) return '/images/dishes/biryani.jpg';

  // Cuisine fallbacks
  const byCuisine: Record<string, string> = {
    Biryani: '/images/dishes/biryani.jpg',
    'South Indian': '/images/dishes/masala-dosa.jpg',
    'North Indian': '/images/dishes/paneer-curry.jpg',
    Chinese: '/images/dishes/hakka-noodles.jpg',
    Desserts: '/images/dishes/gulab-jamun.jpg',
    'Street Food': '/images/dishes/pani-puri.jpg',
    Healthy: '/images/dishes/salad.jpg',
    Seafood: '/images/dishes/prawn-curry.jpg',
  };
  return byCuisine[cuisine] || '/images/dishes/veg-thali.jpg';
}

export const FoodArtwork: React.FC<FoodArtworkProps> = ({ name, cuisine, size = 'md' }) => {
  const [failed, setFailed] = useState(false);
  const src = getDishPhotoUrl(name, cuisine);

  const dims =
    size === 'sm'
      ? 'h-12 w-12 rounded-2xl shrink-0'
      : size === 'lg'
      ? 'h-52 w-full max-w-[340px] rounded-[28px]'
      : 'h-24 sm:h-28 w-full rounded-[15px]';

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#EEF4F1] to-[#E2ECE7] ${dims} flex items-center justify-center select-none`}
    >
      {!failed ? (
        <img
          src={src}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-110"
        />
      ) : (
        <span className="text-3xl" aria-hidden="true">
          🍽️
        </span>
      )}
      {/* Subtle bottom vignette for crisp badge legibility */}
      {size !== 'sm' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-black/20 to-transparent" />
      )}
    </div>
  );
};

export const VegBadge: React.FC<{ vegType: 'veg' | 'egg' | 'nonveg'; jain?: boolean }> = ({
  vegType,
  jain,
}) => {
  const color =
    vegType === 'veg'
      ? 'border-emerald-600 text-emerald-600'
      : vegType === 'egg'
      ? 'border-amber-600 text-amber-600'
      : 'border-rose-600 text-rose-600';
  const dot =
    vegType === 'veg' ? 'bg-emerald-600' : vegType === 'egg' ? 'bg-amber-600' : 'bg-rose-600';

  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] bg-white ${color}`}
        title={vegType}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      </span>
      {jain && (
        <span className="rounded-full bg-cream-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-forest-800 border border-cream-200">
          Jain
        </span>
      )}
    </span>
  );
};

export const PriceDisplay: React.FC<{ amount: number; size?: 'sm' | 'md' | 'lg'; className?: string }> = ({
  amount,
  size = 'md',
  className = '',
}) => {
  const whole = Math.floor(amount);
  const textSize = size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-base' : 'text-xl';
  const supSize = size === 'lg' ? 'text-sm' : 'text-[10px]';
  return (
    <span className={`inline-flex items-start font-extrabold tracking-tight text-forest-900 ${className}`}>
      <span className={`${supSize} mr-0.5 mt-1 font-bold`}>₹</span>
      <span className={`${textSize} leading-none`}>{whole}</span>
      <span className={`${supSize} ml-0.5 mt-0.5 font-bold opacity-65`}>.00</span>
    </span>
  );
};
