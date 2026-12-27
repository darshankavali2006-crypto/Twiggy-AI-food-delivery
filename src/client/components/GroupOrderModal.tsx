import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Copy, Check, Users, X, Plus } from 'lucide-react';
import { api } from '../api';
import type { CartView } from '../types';

interface GroupOrderModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (cart: CartView, blocked: string[]) => void;
}

export const GroupOrderModal: React.FC<GroupOrderModalProps> = ({ open, onClose, onImported }) => {
  const [group, setGroup] = useState<{
    code: string;
    title: string;
    city: string;
    items: { added_by: string; dish_id: string; dish_name: string; restaurant_name: string; price: number; quantity: number }[];
  } | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [friendName, setFriendName] = useState('Riya');
  const [dishId, setDishId] = useState('D0001');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setError(null);
    try {
      const res = await api.createGroupOrder('Office Lunch Group Cart');
      setGroup({ code: res.code, title: res.title, city: res.city, items: [] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in first to create a group cart.');
    }
  };

  const handleLoad = async () => {
    setError(null);
    try {
      const res = await api.getGroupOrder(joinCode.trim());
      setGroup(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Group not found.');
    }
  };

  const handleAddFriendItem = async () => {
    if (!group) return;
    setError(null);
    try {
      await api.addGroupItem(group.code, { added_by: friendName || 'Friend', dish_id: dishId.trim(), quantity: 1 });
      const refreshed = await api.getGroupOrder(group.code);
      setGroup(refreshed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add dish.');
    }
  };

  const handleImport = async () => {
    if (!group) return;
    setError(null);
    try {
      const res = await api.importGroupOrder(group.code);
      onImported(res.cart, res.blocked);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in to import items into your cart.');
    }
  };

  const shareUrl = group ? `${window.location.origin}/?group=${group.code}` : '';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/55 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, y: 18 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[32px] bg-white shadow-2xl"
          >
            <div className="bg-plum-800 px-6 py-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-plum-100" />
                <div>
                  <h2 className="text-base font-extrabold">Twiggy Shared Cart</h2>
                  <p className="text-[11px] text-plum-100/80">Friends add dishes via link · guardrails apply on import</p>
                </div>
              </div>
              <button onClick={onClose} className="rounded-full bg-white/15 p-1.5 hover:bg-white/25">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {!group ? (
                <>
                  <button
                    onClick={() => void handleCreate()}
                    className="w-full rounded-full bg-plum-800 hover:bg-plum-700 py-3 text-sm font-extrabold text-white transition"
                  >
                    Create new shared cart link
                  </button>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span>or join with code</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      placeholder="e.g. TWG-A1B2C3"
                      className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold outline-none focus:border-plum-700"
                    />
                    <button
                      onClick={() => void handleLoad()}
                      className="rounded-full bg-forest-900 px-4 py-2 text-xs font-bold text-limezest-400"
                    >
                      Join
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-2xl bg-plum-50 border border-plum-100 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-plum-900">{group.title}</span>
                      <span className="font-mono text-xs font-black text-plum-800">{group.code}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        readOnly
                        value={shareUrl}
                        className="flex-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-mono text-slate-600 border border-plum-100"
                      />
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(shareUrl);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1800);
                        }}
                        className="rounded-lg bg-plum-800 px-2.5 py-1.5 text-white"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Simulate friend adding a dish */}
                  <div className="rounded-2xl bg-[#F6F8F7] p-3 space-y-2">
                    <p className="text-[11px] font-bold text-forest-900">Add a dish as a friend</p>
                    <div className="flex gap-2">
                      <input
                        value={friendName}
                        onChange={(e) => setFriendName(e.target.value)}
                        placeholder="Friend name"
                        className="w-24 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={dishId}
                        onChange={(e) => setDishId(e.target.value)}
                        placeholder="Dish ID (D0001)"
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <button
                        onClick={() => void handleAddFriendItem()}
                        className="rounded-xl bg-forest-900 px-3 py-1.5 text-limezest-400"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Items list */}
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {group.items.length === 0 ? (
                      <p className="text-center text-xs text-slate-400 py-3">
                        No items added yet. Try adding D0001!
                      </p>
                    ) : (
                      group.items.map((it, i) => (
                        <div key={i} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs">
                          <div>
                            <span className="font-bold text-forest-950">{it.dish_name}</span>
                            <span className="ml-1.5 text-[10px] text-slate-500">by {it.added_by}</span>
                          </div>
                          <span className="font-extrabold text-forest-900">₹{it.price * it.quantity}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <button
                    disabled={group.items.length === 0}
                    onClick={() => void handleImport()}
                    className="w-full rounded-full bg-limezest-400 hover:bg-limezest-300 disabled:bg-slate-200 py-3 text-sm font-extrabold text-forest-900 shadow-lime transition"
                  >
                    Import safe items to my cart
                  </button>
                </>
              )}

              {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
