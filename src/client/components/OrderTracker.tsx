import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  History,
  MapPin,
  PackageCheck,
  RotateCcw,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type { Order, OrderStatus } from '../types';
import { api, subscribeOrderStream } from '../api';

interface OrderTrackerProps {
  open: boolean;
  onClose: () => void;
  orders: Order[];
  focusedOrderId: string | null;
  onOrderUpdated: (order: Order) => void;
  onReorder: (orderId: string) => void;
}

const STEPS: { key: OrderStatus; label: string; icon: React.ReactNode }[] = [
  { key: 'PLACED', label: 'Placed', icon: <CheckCircle2 className="h-4 w-4" /> },
  { key: 'ACCEPTED', label: 'Accepted', icon: <Clock className="h-4 w-4" /> },
  { key: 'PREPARING', label: 'Preparing', icon: <ChefHat className="h-4 w-4" /> },
  { key: 'OUT_FOR_DELIVERY', label: 'On the way', icon: <Truck className="h-4 w-4" /> },
  { key: 'DELIVERED', label: 'Delivered', icon: <PackageCheck className="h-4 w-4" /> },
];

export const OrderTracker: React.FC<OrderTrackerProps> = ({
  open,
  onClose,
  orders,
  focusedOrderId,
  onOrderUpdated,
  onReorder,
}) => {
  const activeOrders = orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');
  const historyOrders = orders.filter((o) => o.status === 'DELIVERED' || o.status === 'CANCELLED');

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [selectedId, setSelectedId] = useState<string | null>(focusedOrderId);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (open) {
      if (focusedOrderId) {
        const fo = orders.find((o) => o.id === focusedOrderId);
        if (fo && (fo.status === 'DELIVERED' || fo.status === 'CANCELLED')) {
          setTab('history');
        } else {
          setTab('active');
        }
        setSelectedId(focusedOrderId);
      } else if (activeOrders.length > 0) {
        setTab('active');
        setSelectedId(activeOrders[0].id);
      } else {
        setTab('history');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusedOrderId]);

  const activeOrder = activeOrders.find((o) => o.id === selectedId) || activeOrders[0] || null;

  // Subscribe to SSE live updates for the active order
  useEffect(() => {
    if (!open || !activeOrder) return;
    return subscribeOrderStream(activeOrder.id, (updated) => {
      onOrderUpdated(updated);
    });
  }, [open, activeOrder?.id, onOrderUpdated]);

  const handleCancel = async (orderId: string) => {
    setCancelling(true);
    try {
      const { order } = await api.cancelOrder(orderId, 'Cancelled from live tracker');
      onOrderUpdated(order);
    } catch {
      // handled gracefully
    } finally {
      setCancelling(false);
    }
  };

  const stepIndex = activeOrder ? STEPS.findIndex((s) => s.key === activeOrder.status) : -1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/55 backdrop-blur-sm p-3 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 18, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-hidden rounded-[28px] sm:rounded-[32px] bg-[#F6F8F7] shadow-2xl flex flex-col"
          >
            <div className="relative bg-forest-900 px-6 pt-5 pb-8 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold">Orders & Order History</h2>
                  <p className="text-[11px] text-limezest-300 font-semibold">
                    {activeOrders.length} active · {historyOrders.length} past order(s)
                  </p>
                </div>
                <button onClick={onClose} className="rounded-full bg-white/15 p-2 hover:bg-white/25">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <svg
                viewBox="0 0 400 22"
                className="absolute bottom-0 left-0 w-full h-5 text-[#F6F8F7]"
                preserveAspectRatio="none"
              >
                <path d="M0,22 Q200,0 400,22 Z" fill="currentColor" />
              </svg>
            </div>

            <div className="px-5 pb-3">
              <div className="grid grid-cols-2 gap-1.5 rounded-full bg-white p-1 shadow-sm">
                <button
                  onClick={() => setTab('active')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-extrabold transition ${
                    tab === 'active' ? 'bg-forest-900 text-limezest-400' : 'text-slate-600'
                  }`}
                >
                  <Truck className="h-3.5 w-3.5" />
                  Active ({activeOrders.length})
                </button>
                <button
                  onClick={() => setTab('history')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-extrabold transition ${
                    tab === 'history' ? 'bg-forest-900 text-limezest-400' : 'text-slate-600'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  Order History ({historyOrders.length})
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-6 space-y-3.5">
              {tab === 'active' ? (
                activeOrders.length === 0 ? (
                  <div className="rounded-3xl bg-white p-10 text-center shadow-card">
                    <div className="text-4xl">🛵</div>
                    <h3 className="mt-3 text-base font-extrabold text-forest-900">
                      No active deliveries right now
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Check your Order History tab to reorder a past favorite!
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Selector tabs for multi-restaurant separate deliveries */}
                    {activeOrders.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                        {activeOrders.map((o, idx) => (
                          <button
                            key={o.id}
                            onClick={() => setSelectedId(o.id)}
                            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
                              o.id === activeOrder?.id
                                ? 'bg-forest-900 text-limezest-400'
                                : 'bg-white text-forest-900 shadow-sm'
                            }`}
                          >
                            #{idx + 1} {o.items[0]?.restaurant_name || o.id} (~{o.eta_minutes}m)
                          </button>
                        ))}
                      </div>
                    )}

                    {activeOrder && (
                      <div className="rounded-3xl bg-white p-4 sm:p-5 shadow-card space-y-5">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-mono text-xs font-extrabold text-forest-700">
                              {activeOrder.id} · {activeOrder.items[0]?.restaurant_name || 'Twiggy'}
                            </span>
                            <h3 className="text-lg font-extrabold text-forest-950 mt-0.5">
                              Arriving in ~{activeOrder.eta_minutes} mins
                            </h3>
                            <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                              <MapPin className="h-3 w-3 shrink-0" />
                              {activeOrder.delivery_address}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-limezest-400/35 px-3 py-1 text-[10px] font-extrabold text-forest-900">
                            {activeOrder.status}
                          </span>
                        </div>

                        {/* Lifecycle Stepper */}
                        <div className="relative flex items-center justify-between pt-1">
                          <div className="absolute top-5 left-4 right-4 h-1 rounded-full bg-slate-100" />
                          <div
                            className="absolute top-5 left-4 h-1 rounded-full bg-limezest-500 transition-all duration-500"
                            style={{
                              width: `${Math.max(0, (stepIndex / (STEPS.length - 1)) * 90)}%`,
                            }}
                          />
                          {STEPS.map((step, idx) => {
                            const done = idx <= stepIndex;
                            const current = idx === stepIndex;
                            return (
                              <div key={step.key} className="relative z-10 flex flex-col items-center gap-1.5">
                                <div
                                  className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full transition-all ${
                                    done
                                      ? 'bg-forest-900 text-limezest-400 shadow-sm'
                                      : 'bg-slate-100 text-slate-400'
                                  } ${current ? 'ring-4 ring-limezest-400/50 scale-110' : ''}`}
                                >
                                  {step.icon}
                                </div>
                                <span
                                  className={`text-[9px] sm:text-[10px] font-bold ${
                                    done ? 'text-forest-900' : 'text-slate-400'
                                  }`}
                                >
                                  {step.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {/* History log */}
                        <div className="rounded-2xl bg-[#F6F8F7] p-3.5 space-y-2">
                          {activeOrder.status_history
                            .slice()
                            .reverse()
                            .map((h, i) => (
                              <div key={i} className="flex items-start justify-between gap-2 text-[11px]">
                                <div>
                                  <span className="font-extrabold text-forest-900">{h.status}</span>
                                  {h.note && <span className="ml-1.5 text-slate-600">{h.note}</span>}
                                </div>
                                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                                  {new Date(h.timestamp).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    second: '2-digit',
                                  })}
                                </span>
                              </div>
                            ))}
                        </div>

                        <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-slate-600">
                            {activeOrder.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                            <span className="ml-2 font-extrabold text-forest-900">
                              · ₹{activeOrder.total} ({activeOrder.payment_method})
                            </span>
                          </div>
                          {(activeOrder.status === 'PLACED' ||
                            activeOrder.status === 'ACCEPTED' ||
                            activeOrder.status === 'PREPARING') && (
                            <button
                              disabled={cancelling}
                              onClick={() => void handleCancel(activeOrder.id)}
                              className="shrink-0 rounded-full bg-rose-50 hover:bg-rose-100 px-3.5 py-1.5 text-xs font-bold text-rose-700 transition"
                            >
                              {cancelling ? 'Cancelling...' : 'Cancel'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )
              ) : historyOrders.length === 0 ? (
                <div className="rounded-3xl bg-white p-10 text-center shadow-card">
                  <div className="text-4xl">📜</div>
                  <h3 className="mt-3 text-base font-extrabold text-forest-900">
                    No past orders yet
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Once an order is delivered (or cancelled), it is saved here so you can reorder anytime!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {historyOrders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-3xl bg-white p-4 shadow-card space-y-3 border border-forest-50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-extrabold text-forest-950">
                              {order.items[0]?.restaurant_name || 'Twiggy Restaurant'}
                            </h4>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                order.status === 'DELIVERED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {order.status === 'DELIVERED' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <XCircle className="h-3 w-3" />
                              )}
                              {order.status}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {order.id} · {new Date(order.created_at).toLocaleString()} · Paid via{' '}
                            {order.payment_method}
                          </p>
                        </div>
                        <span className="text-sm font-extrabold text-forest-900">₹{order.total}</span>
                      </div>

                      <div className="rounded-2xl bg-[#F6F8F7] px-3 py-2 text-xs text-slate-700">
                        {order.items.map((it) => `${it.quantity}× ${it.name}`).join(', ')}
                      </div>

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[11px] text-slate-500">
                          Delivered to: <span className="font-semibold">{order.delivery_address}</span>
                        </span>
                        <button
                          onClick={() => onReorder(order.id)}
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-limezest-400 hover:bg-limezest-300 px-3.5 py-2 text-[11px] font-extrabold text-forest-900 shadow-sm transition active:scale-95"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Order again
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
