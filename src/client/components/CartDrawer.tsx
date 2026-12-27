import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type { CartView } from '../types';
import { FoodArtwork, PriceDisplay } from './FoodArtwork';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartView | null;
  fulfillmentMode: 'delivery' | 'pickup';
  onFulfillmentChange: (mode: 'delivery' | 'pickup') => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onCheckout: () => void;
  onOpenGroupOrder: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  onClose,
  cart,
  fulfillmentMode,
  onFulfillmentChange,
  onUpdateQty,
  onClearCart,
  onCheckout,
  onOpenGroupOrder,
}) => {
  const deliveryFee = cart && cart.items.length > 0 && fulfillmentMode === 'delivery' ? cart.delivery_fee : 0;
  const total = cart ? cart.subtotal + cart.taxes + deliveryFee : 0;
  const budgetPct = cart && cart.budget > 0 ? Math.min(100, Math.round((total / cart.budget) * 100)) : 0;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-forest-950/45 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col bg-[#F6F8F7] shadow-2xl"
          >
            {/* Dark Forest Curved Top Bar */}
            <div className="relative bg-forest-900 px-5 pt-5 pb-8 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
                    <ShoppingBag className="h-4.5 w-4.5 text-limezest-400" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold">Your Cart</h2>
                    <p className="text-[11px] text-forest-100/80">
                      {cart?.item_count || 0} item(s)
                      {cart && cart.estimated_eta_minutes > 0 ? ` · ETA ~${cart.estimated_eta_minutes}m` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {cart && cart.items.length > 0 && (
                    <button
                      onClick={onClearCart}
                      className="rounded-full bg-white/10 hover:bg-rose-500/80 p-2 transition"
                      title="Clear cart"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    onClick={onClose}
                    className="rounded-full bg-white/10 hover:bg-white/20 p-2 transition"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>
              <svg
                viewBox="0 0 400 26"
                className="absolute bottom-0 left-0 w-full h-6 text-[#F6F8F7]"
                preserveAspectRatio="none"
              >
                <path d="M0,26 Q200,0 400,26 Z" fill="currentColor" />
              </svg>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3">
              {/* Signature Gromuse Blush-Pink + Plum Shared Cart / Group Order Banner */}
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-plum-50 border border-plum-100 px-4 py-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-plum-800">
                    <Users className="h-3.5 w-3.5" />
                    <span>Twiggy Group Cart</span>
                  </div>
                  <p className="text-[11px] text-plum-900/75">Friends add items from one link</p>
                </div>
                <button
                  onClick={onOpenGroupOrder}
                  className="shrink-0 rounded-full bg-plum-800 hover:bg-plum-700 px-3.5 py-2 text-[11px] font-bold text-white transition active:scale-95"
                >
                  Share cart
                </button>
              </div>

              {/* Delivery / Pickup Toggle (matches reference frame 00:12) */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1.5 shadow-card">
                <button
                  onClick={() => onFulfillmentChange('delivery')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                    fulfillmentMode === 'delivery'
                      ? 'bg-forest-900 text-limezest-400 shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Truck className="h-3.5 w-3.5" />
                  Delivery
                </button>
                <button
                  onClick={() => onFulfillmentChange('pickup')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold transition ${
                    fulfillmentMode === 'pickup'
                      ? 'bg-forest-900 text-limezest-400 shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Store className="h-3.5 w-3.5" />
                  Pickup (Free)
                </button>
              </div>

              {/* Multi-restaurant split delivery notice */}
              {cart && cart.groups.length > 1 && (
                <div className="flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] font-semibold text-amber-900">
                  <Truck className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                  <span>
                    Items from <strong>{cart.groups.length} restaurants</strong> will arrive as{' '}
                    <strong>separate deliveries</strong> with different ETAs.
                  </span>
                </div>
              )}

              {/* Cart Groups by Restaurant */}
              {!cart || cart.items.length === 0 ? (
                <div className="rounded-3xl bg-white p-10 text-center shadow-card">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-cream-100 text-3xl">
                    🛒
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-forest-900">Your cart is empty</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Add a safe dish from the menu or ask Genie to build your meal!
                  </p>
                </div>
              ) : (
                cart.groups.map((group) => (
                  <div key={group.restaurant_id} className="rounded-3xl bg-white p-4 shadow-card space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div>
                        <h3 className="text-sm font-extrabold text-forest-950">{group.restaurant_name}</h3>
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                          <Clock className="h-3 w-3" />
                          Delivery in ~{group.eta_minutes} min
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {group.is_open ? 'OPEN' : 'CLOSED'}
                      </span>
                    </div>

                    {group.items.map((item) => (
                      <div key={item.dish_id} className="flex items-center gap-3">
                        <FoodArtwork
                          name={item.name}
                          cuisine="North Indian"
                          vegType={item.veg_type}
                          size="sm"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-extrabold text-forest-950 truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-500">
                            ₹{item.unit_price} each · Spice {item.spice_level}/5
                          </p>
                          <PriceDisplay amount={item.line_total} size="sm" className="mt-0.5" />
                        </div>
                        <div className="inline-flex items-center gap-1 rounded-full bg-forest-50 p-1">
                          <button
                            onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-forest-900 shadow-sm"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[18px] text-center text-xs font-extrabold text-forest-900">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-limezest-400 text-forest-900"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))
              )}

              {/* Budget Meter + High-value Alert */}
              {cart && cart.items.length > 0 && (
                <div className="rounded-3xl bg-white p-4 shadow-card space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-600">Default budget</span>
                    <span
                      className={`font-extrabold ${
                        total > cart.budget ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      ₹{total} / ₹{cart.budget}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        total > 2000
                          ? 'bg-rose-500'
                          : total > cart.budget
                          ? 'bg-amber-500'
                          : 'bg-limezest-500'
                      }`}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  {total > 2000 && (
                    <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-2.5 text-[11px] font-semibold text-rose-800 border border-rose-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                      <span>
                        Order exceeds <strong>₹2,000</strong>. Extra confirmation will be required before placing.
                      </span>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span className="font-bold text-forest-900">₹{cart.subtotal}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Delivery Fee</span>
                      <span className="font-bold text-forest-900">
                        {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Taxes (5%)</span>
                      <span className="font-bold text-forest-900">₹{cart.taxes}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-100 text-sm font-extrabold text-forest-950">
                      <span>Total</span>
                      <span>₹{total}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Lime CTA Bar (exact Gromuse style!) */}
            {cart && cart.items.length > 0 && (
              <div className="border-t border-slate-200/70 bg-white px-5 py-4">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={onCheckout}
                  className="w-full rounded-full bg-limezest-400 hover:bg-limezest-300 py-3.5 text-sm font-extrabold text-forest-900 shadow-lime transition"
                >
                  Preview & Checkout · ₹{total}
                </motion.button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
