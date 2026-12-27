import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Banknote,
  Check,
  CreditCard,
  MapPin,
  ShieldCheck,
  Smartphone,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import type { Order, OrderPreview } from '../types';

interface CheckoutModalProps {
  preview: OrderPreview | null;
  confirmedOrders: Order[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onConfirmPlace: (paymentMethod: string, confirmHighValue: boolean) => void;
  onTrackOrder: (orderId: string) => void;
}

const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI', sub: 'GPay / PhonePe', icon: <Smartphone className="h-3.5 w-3.5 mx-auto mb-0.5" /> },
  { id: 'Card', label: 'Card', sub: 'Visa / Master', icon: <CreditCard className="h-3.5 w-3.5 mx-auto mb-0.5" /> },
  { id: 'Wallet', label: 'Wallet', sub: 'Twiggy Pay', icon: <Wallet className="h-3.5 w-3.5 mx-auto mb-0.5" /> },
  { id: 'COD', label: 'Cash', sub: 'On delivery', icon: <Banknote className="h-3.5 w-3.5 mx-auto mb-0.5" /> },
];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  preview,
  confirmedOrders,
  loading,
  error,
  onClose,
  onConfirmPlace,
  onTrackOrder,
}) => {
  const [payment, setPayment] = useState('UPI');
  const [upiId, setUpiId] = useState('aarav@okhdfcbank');
  const [cardNumber, setCardNumber] = useState('4532 •••• •••• 1234');
  const [cardExpiry, setCardExpiry] = useState('08/29');
  const [cardCvv, setCardCvv] = useState('•••');
  const [highValueAck, setHighValueAck] = useState(false);

  const open = Boolean(preview || confirmedOrders.length > 0);
  const primaryOrder = confirmedOrders[0] || null;
  const groups = preview?.cart.groups || [];
  const isSplitDelivery = groups.length > 1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/60 backdrop-blur-sm p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.92, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 20, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-[28px] sm:rounded-[32px] bg-white shadow-2xl"
          >
            {/* Confirmed Success Screen (matches frame 00:26 of reference video!) */}
            {primaryOrder ? (
              <div className="p-6 sm:p-8 text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-limezest-400 text-forest-900 shadow-lime"
                >
                  <Check className="h-10 w-10 stroke-[3]" />
                </motion.div>
                <h2 className="mt-5 text-2xl font-extrabold text-forest-950">
                  {confirmedOrders.length > 1 ? 'Deliveries Confirmed!' : 'Order Confirmed'}
                </h2>
                <p className="mt-2 text-xs text-slate-600">
                  {confirmedOrders.length > 1
                    ? `Your order was split into ${confirmedOrders.length} separate restaurant deliveries (${primaryOrder.payment_method}). Each arrives on its own ETA!`
                    : `Paid via ${primaryOrder.payment_method}. Live status updates are streaming now.`}
                </p>

                <div className="mt-5 space-y-2 text-left text-xs">
                  {confirmedOrders.map((o, idx) => (
                    <div key={o.id} className="rounded-2xl bg-[#F6F8F7] p-3.5 space-y-1">
                      <div className="flex justify-between">
                        <span className="font-bold text-forest-900">
                          {confirmedOrders.length > 1 ? `Delivery ${idx + 1} · ` : ''}
                          {o.items[0]?.restaurant_name || 'Restaurant'}
                        </span>
                        <span className="font-mono font-bold text-forest-700">{o.id}</span>
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Paid: ₹{o.total} ({o.payment_method})</span>
                        <span className="font-bold text-emerald-700">ETA ~{o.eta_minutes}m</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 space-y-2.5">
                  <button
                    onClick={() => {
                      onTrackOrder(primaryOrder.id);
                      onClose();
                    }}
                    className="w-full rounded-full border-2 border-forest-900 py-3 text-sm font-extrabold text-forest-900 hover:bg-forest-50 transition"
                  >
                    View order details & live track
                  </button>
                  <button
                    onClick={onClose}
                    className="w-full rounded-full bg-limezest-400 hover:bg-limezest-300 py-3.5 text-sm font-extrabold text-forest-900 shadow-lime transition"
                  >
                    Continue shopping
                  </button>
                </div>
              </div>
            ) : preview ? (
              <>
                <div className="relative bg-forest-900 px-6 pt-5 pb-8 text-white">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold">Confirm Payment & Place Order</h2>
                    <button
                      onClick={onClose}
                      className="rounded-full bg-white/15 p-1.5 hover:bg-white/25 transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <svg
                    viewBox="0 0 400 24"
                    className="absolute bottom-0 left-0 w-full h-6 text-white"
                    preserveAspectRatio="none"
                  >
                    <path d="M0,24 Q200,0 400,24 Z" fill="currentColor" />
                  </svg>
                </div>

                <div className="px-5 sm:px-6 pb-6 space-y-3.5">
                  {/* Binding Confirmation ID Badge */}
                  <div className="flex items-center justify-between rounded-2xl bg-forest-50 border border-forest-100 px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-forest-900">
                      <ShieldCheck className="h-4 w-4 text-emerald-700" />
                      Confirmation ID
                    </span>
                    <span className="font-mono font-extrabold text-forest-900">
                      {preview.confirmation_id}
                    </span>
                  </div>

                  {/* Delivery Address */}
                  <div className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-[#F9FBFA] p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-limezest-400/30 text-forest-900">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-forest-950">
                        {preview.fulfillment_mode === 'pickup' ? 'Store Pickup' : 'Delivery Address'}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">{preview.delivery_address}</p>
                    </div>
                  </div>

                  {/* Multi-Restaurant Split Delivery Notice */}
                  {isSplitDelivery && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 space-y-1">
                      <p className="font-extrabold inline-flex items-center gap-1.5">
                        <Truck className="h-3.5 w-3.5" />
                        {groups.length} Separate Restaurant Deliveries
                      </p>
                      {groups.map((g, i) => (
                        <div key={g.restaurant_id} className="flex justify-between">
                          <span>
                            Delivery {i + 1}: <strong>{g.restaurant_name}</strong>
                          </span>
                          <span className="font-bold">~{g.eta_minutes + i * 3} min</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Payment Method Selector (ALL 4 methods working!) */}
                  <div>
                    <p className="text-xs font-bold text-slate-600 mb-2">Choose payment method</p>
                    <div className="grid grid-cols-4 gap-2">
                      {PAYMENT_METHODS.map((pm) => {
                        const active = payment === pm.id;
                        return (
                          <button
                            type="button"
                            key={pm.id}
                            onClick={() => setPayment(pm.id)}
                            className={`rounded-2xl border p-2 text-center transition ${
                              active
                                ? 'border-forest-900 bg-forest-900 text-limezest-400 shadow-sm'
                                : 'border-slate-200 bg-white text-forest-900 hover:border-forest-200'
                            }`}
                          >
                            {pm.icon}
                            <p className="text-[11px] font-extrabold">{pm.label}</p>
                            <p
                              className={`text-[9px] mt-0.5 ${
                                active ? 'text-forest-100/80' : 'text-slate-400'
                              }`}
                            >
                              {pm.sub}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Interactive Payment Details per method */}
                    <div className="mt-2.5 rounded-2xl bg-[#F6F8F7] p-3 text-xs">
                      {payment === 'UPI' && (
                        <div>
                          <label className="text-[10px] font-bold text-slate-500">UPI ID (Demo)</label>
                          <input
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold outline-none focus:border-forest-700"
                          />
                        </div>
                      )}
                      {payment === 'Card' && (
                        <div className="space-y-2">
                          <div>
                            <label className="text-[10px] font-bold text-slate-500">Card Number (Demo)</label>
                            <input
                              value={cardNumber}
                              onChange={(e) => setCardNumber(e.target.value)}
                              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono font-semibold outline-none focus:border-forest-700"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              value={cardExpiry}
                              onChange={(e) => setCardExpiry(e.target.value)}
                              placeholder="MM/YY"
                              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono font-semibold"
                            />
                            <input
                              value={cardCvv}
                              onChange={(e) => setCardCvv(e.target.value)}
                              placeholder="CVV"
                              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono font-semibold"
                            />
                          </div>
                        </div>
                      )}
                      {payment === 'Wallet' && (
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-forest-900">Twiggy Pay Wallet</span>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                            Balance ₹5,000.00
                          </span>
                        </div>
                      )}
                      {payment === 'COD' && (
                        <p className="text-[11px] font-semibold text-slate-600">
                          Pay <strong>₹{preview.cart.total}</strong> in cash or UPI scan directly to your delivery partner upon arrival.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Order Summary */}
                  <div className="rounded-2xl bg-[#F6F8F7] p-3.5 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Items ({preview.cart.item_count})</span>
                      <span className="font-bold">₹{preview.cart.subtotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Delivery + Taxes</span>
                      <span className="font-bold">
                        ₹{preview.cart.delivery_fee + preview.cart.taxes}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-200/70 text-sm font-extrabold text-forest-950">
                      <span>Payable Total</span>
                      <span>₹{preview.cart.total}</span>
                    </div>
                  </div>

                  {/* High-value > ₹2,000 Double-Confirmation Gate */}
                  {preview.requires_high_value_confirm && (
                    <label className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={highValueAck}
                        onChange={(e) => setHighValueAck(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-rose-600"
                      />
                      <span className="text-[11px] font-semibold text-rose-800">
                        <AlertTriangle className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />
                        This order is <strong>₹{preview.cart.total}</strong> (above ₹2,000). I explicitly confirm placing this high-value order.
                      </span>
                    </label>
                  )}

                  {error && (
                    <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {error}
                    </p>
                  )}

                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    disabled={loading || (preview.requires_high_value_confirm && !highValueAck)}
                    onClick={() => onConfirmPlace(payment, highValueAck)}
                    className="w-full rounded-full bg-limezest-400 hover:bg-limezest-300 disabled:bg-slate-200 disabled:text-slate-500 py-3.5 text-sm font-extrabold text-forest-900 shadow-lime disabled:shadow-none transition"
                  >
                    {loading
                      ? 'Confirming payment...'
                      : payment === 'COD'
                      ? `Confirm Cash Order · ₹${preview.cart.total}`
                      : `Pay via ${payment} & Confirm · ₹${preview.cart.total}`}
                  </motion.button>
                </div>
              </>
            ) : null}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
