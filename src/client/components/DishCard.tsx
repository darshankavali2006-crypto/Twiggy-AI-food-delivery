import React from 'react';
import { motion } from 'framer-motion';
import { Clock, Flame, Minus, Plus, ShieldAlert, Star } from 'lucide-react';
import type { Dish } from '../types';
import { FoodArtwork, PriceDisplay, VegBadge } from './FoodArtwork';

interface DishCardProps {
  dish: Dish;
  cartQuantity: number;
  onAdd: (dish: Dish) => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onInspect: (dish: Dish) => void;
  showRestaurant?: boolean;
}

export const DishCard: React.FC<DishCardProps> = ({
  dish,
  cartQuantity,
  onAdd,
  onUpdateQty,
  onInspect,
  showRestaurant = true,
}) => {
  const blocked = !dish.restaurant_is_open || !dish.diet_compatible || !dish.allergen_safe;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`group relative flex flex-col justify-between rounded-[20px] bg-white p-2.5 sm:p-3 shadow-[0_6px_18px_-5px_rgba(4,51,44,0.12),0_2px_5px_rgba(4,51,44,0.04)] hover:shadow-[0_14px_28px_-7px_rgba(4,51,44,0.20),0_4px_12px_rgba(29,78,216,0.08)] hover:-translate-y-0.5 transition-all duration-200 border ${
        blocked ? 'border-rose-100 opacity-90' : 'border-forest-50'
      }`}
    >
      {/* Top clickable area for Product Details modal */}
      <button onClick={() => onInspect(dish)} className="text-left focus:outline-none">
        <div className="relative">
          <FoodArtwork name={dish.name} cuisine={dish.restaurant_cuisine} vegType={dish.veg_type} />
          {/* Floating ETA pill */}
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur-sm px-2 py-0.5 text-[10px] font-bold text-forest-900 shadow-sm">
            <Clock className="h-2.5 w-2.5 text-forest-700" />
            {dish.eta_minutes}m
          </span>
          {/* Rating pill */}
          <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-full bg-white/95 backdrop-blur-sm px-2 py-0.5 text-[10px] font-bold text-forest-900 shadow-sm">
            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
            {dish.rating.toFixed(1)}
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between gap-1.5">
          <VegBadge vegType={dish.veg_type} jain={dish.jain_friendly} />
          <div className="flex items-center gap-0.5" title={`Spice level ${dish.spice_level}/5`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Flame
                key={i}
                className={`h-2.5 w-2.5 ${
                  i < dish.spice_level ? 'fill-orange-500 text-orange-500' : 'text-slate-200'
                }`}
              />
            ))}
          </div>
        </div>

        <h3 className="mt-1.5 text-[13px] font-extrabold leading-snug text-forest-950 line-clamp-1">
          {dish.name}
        </h3>
        {showRestaurant && (
          <p className="mt-0.5 text-[10px] font-medium text-slate-500 line-clamp-1">
            {dish.restaurant_name} · {dish.restaurant_cuisine}
          </p>
        )}

        {/* Allergen chips */}
        {dish.allergens.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {dish.allergens.slice(0, 2).map((a) => (
              <span
                key={a}
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                  !dish.allergen_safe
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-slate-50 text-slate-500 border border-slate-100'
                }`}
              >
                {a}
              </span>
            ))}
          </div>
        )}
      </button>

      {/* Bottom Price + Tactile Add / Quantity control */}
      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
        <PriceDisplay amount={dish.price} size="sm" />

        {blocked ? (
          <span
            title={dish.blocked_reason || 'Blocked by safety guardrail'}
            className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1.5 text-[10px] font-bold text-rose-700 border border-rose-200"
          >
            <ShieldAlert className="h-3 w-3" />
            {!dish.restaurant_is_open ? 'Closed' : !dish.diet_compatible ? 'Diet' : 'Allergen'}
          </span>
        ) : cartQuantity > 0 ? (
          <div className="inline-flex items-center gap-1 rounded-full bg-forest-900 p-1 text-white shadow-sm">
            <motion.button
              whileTap={{ scale: 0.85 }}
              onClick={() => onUpdateQty(dish.id, cartQuantity - 1)}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition"
              aria-label="Decrease quantity"
            >
              <Minus className="h-3 w-3" />
            </motion.button>
            <span className="min-w-[18px] text-center text-xs font-extrabold">{cartQuantity}</span>
            <motion.button
              whileTap={{ scale: 0.85 }}
              onClick={() => onUpdateQty(dish.id, cartQuantity + 1)}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-limezest-400 text-forest-900 hover:bg-limezest-300 transition"
              aria-label="Increase quantity"
            >
              <Plus className="h-3 w-3" />
            </motion.button>
          </div>
        ) : (
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={() => onAdd(dish)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-50 hover:bg-limezest-400 text-forest-900 transition-colors shadow-sm"
            aria-label={`Add ${dish.name} to cart`}
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
          </motion.button>
        )}
      </div>
    </motion.div>
  );
};
