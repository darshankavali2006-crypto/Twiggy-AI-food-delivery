import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Flame, Minus, Plus, ShieldAlert, ShieldCheck, Star, X } from 'lucide-react';
import type { Dish } from '../types';
import { FoodArtwork, PriceDisplay, VegBadge } from './FoodArtwork';

interface DishModalProps {
  dish: Dish | null;
  onClose: () => void;
  onAdd: (dish: Dish, quantity: number) => void;
}

export const DishModal: React.FC<DishModalProps> = ({ dish, onClose, onAdd }) => {
  const [qty, setQty] = useState(1);

  return (
    <AnimatePresence>
      {dish && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/55 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 20 }}
            className="relative w-full max-w-md overflow-hidden rounded-[32px] bg-white shadow-[0_32px_70px_-14px_rgba(4,51,44,0.38),0_14px_30px_-10px_rgba(29,78,216,0.22)] ring-1 ring-black/5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Curved Plum/Teal Header matching reference frame 00:00 */}
            <div className="relative bg-plum-800 px-6 pt-5 pb-14 text-white">
              <div className="flex items-center justify-between">
                <button
                  onClick={onClose}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
                <span className="text-sm font-bold tracking-tight">Dish Details</span>
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold">
                  {dish.id}
                </span>
              </div>
              <svg
                viewBox="0 0 400 32"
                className="absolute bottom-0 left-0 w-full h-8 text-white"
                preserveAspectRatio="none"
              >
                <path d="M0,32 Q200,0 400,32 Z" fill="currentColor" />
              </svg>
            </div>

            <div className="px-6 pb-6 -mt-12 relative z-10">
              <div className="flex justify-center">
                <FoodArtwork
                  name={dish.name}
                  cuisine={dish.restaurant_cuisine}
                  vegType={dish.veg_type}
                  size="lg"
                />
              </div>

              <div className="mt-5 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <VegBadge vegType={dish.veg_type} jain={dish.jain_friendly} />
                    <span className="text-[11px] font-semibold text-slate-500">
                      {dish.restaurant_name}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-extrabold text-forest-950">{dish.name}</h2>
                </div>
                <PriceDisplay amount={dish.price} size="lg" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {dish.rating.toFixed(1)} Rating
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-2.5 py-1 text-forest-800">
                  <Clock className="h-3.5 w-3.5" />
                  ETA ~{dish.eta_minutes} min (prep {dish.prep_minutes}m)
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-orange-800">
                  <Flame className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
                  Spice {dish.spice_level}/5
                </span>
              </div>

              {/* Allergens & Safety Guardrail Status */}
              <div className="mt-4 rounded-2xl bg-[#F6F8F7] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-forest-900">Allergens</span>
                  {dish.allergen_safe && dish.diet_compatible && dish.restaurant_is_open ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Safe for your profile
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Guardrail Blocked
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {dish.allergens.length === 0 ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      No declared common allergens
                    </span>
                  ) : (
                    dish.allergens.map((a) => (
                      <span
                        key={a}
                        className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                      >
                        {a}
                      </span>
                    ))
                  )}
                </div>
                {dish.blocked_reason && (
                  <p className="mt-2 text-xs font-semibold text-rose-700">{dish.blocked_reason}</p>
                )}
              </div>

              {/* Qty Stepper + Full-width Lime Add to Cart CTA */}
              <div className="mt-5 flex items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-2 py-1.5">
                  <button
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 transition"
                  >
                    <Minus className="h-4 w-4 text-forest-900" />
                  </button>
                  <span className="w-6 text-center text-sm font-extrabold text-forest-900">{qty}</span>
                  <button
                    onClick={() => setQty((q) => Math.min(20, q + 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-50 hover:bg-limezest-400 transition"
                  >
                    <Plus className="h-4 w-4 text-forest-900" />
                  </button>
                </div>

                <button
                  disabled={Boolean(dish.blocked_reason)}
                  onClick={() => {
                    onAdd(dish, qty);
                    setQty(1);
                    onClose();
                  }}
                  className="flex-1 rounded-full bg-limezest-400 hover:bg-limezest-300 disabled:bg-slate-200 disabled:text-slate-500 py-3.5 text-sm font-extrabold text-forest-900 shadow-lime disabled:shadow-none transition active:scale-95"
                >
                  {dish.blocked_reason ? 'Blocked by Guardrail' : `Add to cart · ₹${dish.price * qty}`}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
