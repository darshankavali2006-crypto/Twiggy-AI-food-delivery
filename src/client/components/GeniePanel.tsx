import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type { CartView, ChatMessage, Order, OrderPreview, OrderStatus, ToolTrace, User } from '../types';
import { api, streamGenieChat, subscribeOrderStream } from '../api';
import { GenieWaiterIcon } from './GenieWaiterIcon';

interface GeniePanelProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  usualSuggestion?: { id: string; name: string; restaurant_id: string; restaurant_name: string; price: number };
  activeOrder?: Order | null;
  onRequireLogin: () => void;
  onCartUpdated: (cart: CartView) => void;
  onOrderPlaced: (orders: Order[]) => void;
  onOrderStatusUpdated?: (order: Order) => void;
  onOpenOrderTracker: (orderId: string) => void;
  initialPrompt?: string | null;
  onConsumedPrompt?: () => void;
}

const QUICK_PROMPTS = [
  'Order something spicy under 300 in 30 mins',
  'I want prawn curry',
  'Light jain lunch',
  'Order 10 paneer biryanis for the office',
  'Something nice',
  'Kuch spicy veg dikhao 300 ke andar',
  'Order from Spice House 7, whatever they recommend',
  'Make it two',
];

const PAYMENT_OPTIONS = [
  { id: 'UPI', label: 'UPI' },
  { id: 'Card', label: 'Card' },
  { id: 'Wallet', label: 'Wallet' },
  { id: 'COD', label: 'Cash' },
];

const STATUS_MESSAGES: Record<OrderStatus, string> = {
  PLACED: 'Order placed and sent to the restaurant.',
  ACCEPTED: 'Restaurant accepted your order and queued preparation.',
  PREPARING: 'Chef is freshly cooking your dishes right now.',
  OUT_FOR_DELIVERY: 'Delivery partner picked up your order and is on the way!',
  DELIVERED: 'Order delivered hot & fresh and saved to Order History!',
  CANCELLED: 'Order has been cancelled.',
};

function renderSimpleMarkdown(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const isQuote = line.startsWith('> ');
    const isBullet = line.startsWith('- ');
    const clean = isQuote ? line.slice(2) : isBullet ? line.slice(2) : line;

    const parts = clean.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).map((seg, j) => {
      if (seg.startsWith('**') && seg.endsWith('**')) {
        return <strong key={j} className="font-extrabold text-slate-900">{seg.slice(2, -2)}</strong>;
      }
      if (seg.startsWith('`') && seg.endsWith('`')) {
        return (
          <code key={j} className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-mono font-bold text-blue-800">
            {seg.slice(1, -1)}
          </code>
        );
      }
      if (seg.startsWith('*') && seg.endsWith('*')) {
        return <em key={j} className="italic">{seg.slice(1, -1)}</em>;
      }
      return <React.Fragment key={j}>{seg}</React.Fragment>;
    });

    if (isQuote) {
      return (
        <div key={i} className="my-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
          {parts}
        </div>
      );
    }
    if (isBullet) {
      return (
        <div key={i} className="flex items-start gap-1.5 pl-1 my-0.5">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
          <span>{parts}</span>
        </div>
      );
    }
    return (
      <p key={i} className={clean.trim() === '' ? 'h-2' : 'my-0.5'}>
        {parts}
      </p>
    );
  });
}

export const GeniePanel: React.FC<GeniePanelProps> = ({
  open,
  onClose,
  user,
  usualSuggestion,
  activeOrder,
  onRequireLogin,
  onCartUpdated,
  onOrderPlaced,
  onOrderStatusUpdated,
  onOpenOrderTracker,
  initialPrompt,
  onConsumedPrompt,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi! I\'m **Genie**, your Twiggy AI ordering assistant. Every action runs through Twiggy\'s remote **MCP server** (`/mcp`) with code-enforced allergen, diet, budget, and prompt-injection guardrails.\n\nType **or tap the mic** to order with your voice in English or Hinglish!',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState(() => `web_${Math.random().toString(36).slice(2, 9)}`);
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [selectedPayment, setSelectedPayment] = useState('UPI');
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);
  const seenStatusesRef = useRef<Set<string>>(new Set());
  const usualGreetedRef = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  // G2: Proactively greet returning users with preference memory
  useEffect(() => {
    if (open && usualSuggestion && usualGreetedRef.current !== usualSuggestion.id) {
      usualGreetedRef.current = usualSuggestion.id;
      setMessages((prev) => [
        ...prev,
        {
          id: `mem_${Date.now()}`,
          role: 'assistant',
          content: `Welcome back! Want your usual **${usualSuggestion.name}** from **${usualSuggestion.restaurant_name}** (₹${usualSuggestion.price})? Just say or type **"order my usual"**.`,
        },
      ]);
    }
  }, [open, usualSuggestion]);

  useEffect(() => {
    if (activeOrder && activeOrder.status !== 'DELIVERED' && activeOrder.status !== 'CANCELLED') {
      setTrackedOrderId(activeOrder.id);
    }
  }, [activeOrder?.id, activeOrder?.status]);

  // G3: Live SSE order updates pushed directly into Genie chat!
  useEffect(() => {
    if (!user || !trackedOrderId) return;
    const unsub = subscribeOrderStream(trackedOrderId, (updated) => {
      onOrderStatusUpdated?.(updated);
      const key = `${updated.id}:${updated.status}`;
      if (seenStatusesRef.current.has(key)) return;
      seenStatusesRef.current.add(key);
      if (updated.status === 'PLACED') return;

      const msgText = STATUS_MESSAGES[updated.status] || `Status updated to ${updated.status}`;
      setMessages((prev) => [
        ...prev,
        {
          id: `sse_${updated.id}_${updated.status}_${Date.now()}`,
          role: 'assistant',
          content: `**Live Update · ${updated.id} → ${updated.status}**\n${msgText}${
            updated.status !== 'DELIVERED' && updated.status !== 'CANCELLED'
              ? ` (ETA ~${updated.eta_minutes}m)`
              : ''
          }`,
          order: updated,
        },
      ]);
    });
    return unsub;
  }, [user, trackedOrderId, onOrderStatusUpdated]);

  useEffect(() => {
    if (open && initialPrompt) {
      void sendMessage(initialPrompt);
      onConsumedPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  const speakText = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[*`>#]/g, '').slice(0, 260);
      const utter = new SpeechSynthesisUtterance(plain);
      utter.lang = 'en-IN';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech errors
    }
  };

  // True hands-free Voice Ordering (auto-submits spoken direction when you finish talking!)
  const toggleVoiceInput = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      setVoiceNote(null);
      return;
    }

    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Voice API not supported in this browser — try Chrome/Edge or type below.');
      setTimeout(() => setVoiceNote(null), 4000);
      return;
    }

    let finalTranscript = '';
    const rec = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onstart: () => void;
      onend: () => void;
      onerror: () => void;
      onresult: (ev: {
        resultIndex: number;
        results: { isFinal: boolean; 0: { transcript: string } }[];
      }) => void;
      start: () => void;
      stop: () => void;
    })();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    recRef.current = rec;

    rec.onstart = () => {
      setListening(true);
      setVoiceNote('Listening… speak your order (e.g. "spicy veg under 300")');
    };
    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript;
        } else {
          interim += res[0].transcript;
        }
      }
      setInput((finalTranscript + interim).trim());
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceNote('Could not capture voice — please check microphone permission.');
      setTimeout(() => setVoiceNote(null), 3500);
    };
    rec.onend = () => {
      setListening(false);
      setVoiceNote(null);
      const spoken = finalTranscript.trim();
      if (spoken) {
        void sendMessage(spoken);
      }
    };
    rec.start();
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!user) {
      onRequireLogin();
      return;
    }

    setInput('');
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    const asstId = `a_${Date.now() + 1}`;
    const asstMsg: ChatMessage = {
      id: asstId,
      role: 'assistant',
      content: '',
      traces: [],
      guardrails: [],
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, asstMsg]);
    setSending(true);

    let fullReply = '';
    const collectedTraces: ToolTrace[] = [];
    const collectedGuardrails: string[] = [];
    let latestPreview: OrderPreview | undefined;
    let latestOrder: Order | undefined;

    await streamGenieChat(text, sessionId, {
      onToken: (tok) => {
        fullReply += tok;
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, content: fullReply } : m))
        );
      },
      onToolResult: (trace) => {
        collectedTraces.push(trace);
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, traces: [...collectedTraces] } : m))
        );
      },
      onGuardrail: (reason) => {
        collectedGuardrails.push(reason);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === asstId ? { ...m, guardrails: [...collectedGuardrails] } : m
          )
        );
      },
      onCartUpdated: (cart) => {
        onCartUpdated(cart);
      },
      onPreview: (preview) => {
        latestPreview = preview;
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, preview: latestPreview } : m))
        );
      },
      onOrderPlaced: (order, allOrders) => {
        const list = allOrders && allOrders.length > 0 ? allOrders : [order];
        latestOrder = order;
        list.forEach((o) => seenStatusesRef.current.add(`${o.id}:PLACED`));
        setTrackedOrderId(order.id);
        onOrderPlaced(list);
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, order: latestOrder } : m))
        );
      },
      onDone: () => {
        setMessages((prev) =>
          prev.map((m) => (m.id === asstId ? { ...m, streaming: false } : m))
        );
        setSending(false);
        speakText(fullReply);
      },
      onError: (err) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === asstId
              ? { ...m, content: `Something went wrong: ${err}`, streaming: false }
              : m
          )
        );
        setSending(false);
      },
    });
  };

  const handleReset = async () => {
    if (user) {
      await api.resetChat(sessionId).catch(() => {});
    }
    setSessionId(`web_${Math.random().toString(36).slice(2, 9)}`);
    setMessages([
      {
        id: `reset_${Date.now()}`,
        role: 'assistant',
        content: 'Fresh conversation started! Tell me (or speak) what you feel like eating.',
      },
    ]);
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] lg:bg-transparent lg:pointer-events-none"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed top-0 right-0 z-50 flex h-full w-full sm:max-w-[440px] flex-col bg-gradient-to-b from-[#EDF2FF] via-[#FAF3E3] to-[#F5ECDB] shadow-2xl border-l-2 border-[#D97706]/50"
          >
            {/* ROYAL BLUE + GOLD + CRIMSON Genie Header */}
            <div className="relative bg-gradient-to-br from-[#0B1D51] via-[#1D4ED8] to-[#7F1D1D] px-5 pt-4 pb-8 text-white">
              {/* Subtle golden shimmer orb */}
              <div
                className="pointer-events-none absolute -top-10 right-6 h-32 w-32 rounded-full opacity-25"
                style={{ background: 'radial-gradient(circle, #FCD34D 0%, transparent 70%)' }}
              />
              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1D51]/70 ring-2 ring-[#F59E0B] shadow-lg shadow-black/30">
                    <GenieWaiterIcon size={38} />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-base font-extrabold text-[#FDE68A] tracking-tight">Genie AI</h2>
                      <span className="rounded-full bg-[#B91C1C] border border-[#F59E0B]/70 px-2 py-0.5 text-[10px] font-bold text-[#FEF3C7]">
                        MCP Live
                      </span>
                    </div>
                    <p className="text-[11px] text-[#FEF3C7]/85">
                      {user
                        ? `${user.diet.toUpperCase()} · No ${user.allergens.join(', ') || 'allergens'} · ${user.city}`
                        : 'Log in to order with Genie'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setTtsEnabled((v) => !v)}
                    className={`rounded-full p-2 transition ${
                      ttsEnabled
                        ? 'bg-[#F59E0B] text-[#0B1D51]'
                        : 'bg-white/15 hover:bg-white/25 text-[#FDE68A]'
                    }`}
                    title="Toggle voice replies (TTS)"
                  >
                    {ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={() => void handleReset()}
                    className="rounded-full bg-white/15 hover:bg-white/25 p-2 text-[#FDE68A] transition"
                    title="Reset chat"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    onClick={onClose}
                    className="rounded-full bg-white/15 hover:bg-[#B91C1C] p-2 text-[#FDE68A] transition"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                </div>
              </div>
              <svg
                viewBox="0 0 400 22"
                className="absolute bottom-0 left-0 w-full h-5 text-[#EDF2FF]"
                preserveAspectRatio="none"
              >
                <path d="M0,22 Q200,0 400,22 Z" fill="currentColor" />
              </svg>
              <svg
                viewBox="0 0 400 22"
                className="pointer-events-none absolute bottom-0 left-0 w-full h-5"
                preserveAspectRatio="none"
              >
                <path d="M0,22 Q200,0 400,22" fill="none" stroke="#F59E0B" strokeWidth="2.2" />
              </svg>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const traceOpen = expandedTraces[msg.id] ?? true;
                const isLiveUpdate = msg.id.startsWith('sse_');

                return (
                  <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    {/* Readable Tool Call Trace (G1) */}
                    {!isUser && msg.traces && msg.traces.length > 0 && (
                      <div className="mb-1.5 w-full max-w-[94%] rounded-2xl bg-[#0F256E]/95 border border-[#F59E0B]/60 p-2.5 shadow-md">
                        <button
                          onClick={() =>
                            setExpandedTraces((prev) => ({ ...prev, [msg.id]: !traceOpen }))
                          }
                          className="flex w-full items-center justify-between text-[11px] font-bold text-[#FDE68A]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5 text-[#F59E0B]" />
                            {msg.traces.length} MCP tool call(s)
                          </span>
                          {traceOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {traceOpen && (
                          <div className="mt-2 space-y-1.5">
                            {msg.traces.map((t) => (
                              <div
                                key={t.id}
                                className={`flex items-start justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[10px] ${
                                  t.status === 'blocked'
                                    ? 'bg-[#7F1D1D] text-[#FEE2E2] border border-[#F59E0B]/50'
                                    : t.status === 'error'
                                    ? 'bg-amber-900/70 text-amber-100'
                                    : 'bg-white/10 text-[#FEF3C7]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <span className="font-mono font-extrabold text-[#FCD34D]">{t.name}</span>
                                  <span className="block text-[10px] opacity-90 truncate">
                                    {t.result_summary}
                                  </span>
                                </div>
                                <span className="shrink-0 font-mono text-[#FDE68A]/80">
                                  {t.duration_ms}ms
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Message Bubble */}
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-md ${
                        isUser
                          ? 'bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-[#FEF3C7] ring-1 ring-[#F59E0B]/60 rounded-br-sm font-semibold'
                          : isLiveUpdate
                          ? 'bg-[#0F256E] text-[#FEF3C7] rounded-bl-sm border border-[#F59E0B]'
                          : 'bg-[#FFFDF7] text-[#1E293B] rounded-bl-sm border border-[#EAB308]/55'
                      }`}
                    >
                      {isLiveUpdate && (
                        <div className="mb-1 inline-flex items-center gap-1 rounded-full bg-[#B91C1C] border border-[#F59E0B]/70 px-2 py-0.5 text-[10px] font-bold text-[#FEF3C7]">
                          <Truck className="h-3 w-3" />
                          Live SSE Push
                        </div>
                      )}

                      {msg.content ? (
                        renderSimpleMarkdown(msg.content)
                      ) : msg.streaming ? (
                        <span className="inline-flex items-center gap-1 text-blue-500">
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce" />
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:0.15s]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:0.3s]" />
                        </span>
                      ) : null}

                      {msg.guardrails && msg.guardrails.length > 0 && (
                        <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[10px] font-bold text-rose-700 border border-rose-200">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                          <span>Code guardrail prevented unsafe action</span>
                        </div>
                      )}

                      {/* Payment Confirmation & Preview Controls (Royal Blue + Gold + Crimson!) */}
                      {msg.preview && !msg.order && (
                        <div className="mt-3 space-y-2 border-t border-[#EAB308]/40 pt-2.5">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#0F256E]">
                            <CreditCard className="h-3 w-3 text-[#B91C1C]" />
                            <span>Select payment method to confirm order:</span>
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {PAYMENT_OPTIONS.map((pm) => (
                              <button
                                key={pm.id}
                                type="button"
                                onClick={() => setSelectedPayment(pm.id)}
                                className={`rounded-lg py-1.5 text-[10px] font-extrabold transition ${
                                  selectedPayment === pm.id
                                    ? 'bg-[#0F256E] text-[#FDE68A] ring-1 ring-[#F59E0B] shadow-sm'
                                    : 'bg-[#EFF4FF] text-[#0F256E] hover:bg-[#DBEAFE]'
                                }`}
                              >
                                {pm.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                void sendMessage(`confirm payment with ${selectedPayment}`)
                              }
                              disabled={sending}
                              className="flex-1 rounded-full bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FCD34D] hover:from-[#B45309] hover:to-[#FBBF24] py-2 text-[11px] font-extrabold text-[#0B1D51] shadow-md transition active:scale-95"
                            >
                              {selectedPayment === 'COD'
                                ? 'Confirm Cash Order'
                                : `Pay (${selectedPayment}) & Place Order`}
                            </button>
                            <button
                              onClick={() => void sendMessage('make it two')}
                              disabled={sending}
                              className="rounded-full bg-[#991B1B]/10 hover:bg-[#991B1B]/20 px-3 py-2 text-[11px] font-bold text-[#991B1B] transition"
                            >
                              Make it 2
                            </button>
                          </div>
                        </div>
                      )}

                      {msg.order && !isLiveUpdate && (
                        <button
                          onClick={() => onOpenOrderTracker(msg.order!.id)}
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0F256E] hover:bg-[#1E3A8A] py-2 text-[11px] font-extrabold text-[#FDE68A] ring-1 ring-[#F59E0B]/70 transition"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-[#F59E0B]" />
                          Live Track {msg.order.id}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {/* Voice status banner */}
            {voiceNote && (
              <div className="mx-4 mb-2 rounded-2xl bg-[#991B1B] border border-[#F59E0B] px-3.5 py-2 text-[11px] font-bold text-[#FEF3C7] flex items-center gap-2 shadow-sm">
                <Mic className="h-3.5 w-3.5 animate-pulse shrink-0 text-[#FCD34D]" />
                <span>{voiceNote}</span>
              </div>
            )}

            {/* Quick Prompt Chips */}
            <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  onClick={() => void sendMessage(qp)}
                  disabled={sending}
                  className="shrink-0 rounded-full bg-[#FFFDF7] hover:bg-[#FEF3C7] border border-[#1D4ED8]/35 px-3 py-1.5 text-[10px] font-bold text-[#0F256E] transition active:scale-95"
                >
                  {qp}
                </button>
              ))}
            </div>

            {/* Input Bar + Voice Ordering Mic */}
            <div className="border-t border-[#D97706]/35 bg-[#FFFDF7] px-4 py-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage();
                }}
                className="flex items-center gap-2 rounded-full bg-[#F5F7FF] px-3 py-1.5 ring-1 ring-[#1D4ED8]/35 focus-within:ring-2 focus-within:ring-[#D97706]"
              >
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ring-1 ring-[#F59E0B] ${
                    listening
                      ? 'bg-[#DC2626] text-[#FDE68A] animate-pulse shadow-md'
                      : 'bg-gradient-to-br from-[#991B1B] to-[#DC2626] text-[#FEF3C7] hover:from-[#7F1D1D] hover:to-[#B91C1C] shadow-sm'
                  }`}
                  title="Tap & speak your order (hands-free voice ordering)"
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={user ? 'Ask or speak to Genie...' : 'Log in to chat with Genie...'}
                  className="w-full bg-transparent text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#0F256E] to-[#1D4ED8] hover:from-[#1E3A8A] hover:to-[#2563EB] disabled:from-slate-200 disabled:to-slate-200 text-[#FDE68A] ring-1 ring-[#F59E0B]/70 shadow-sm transition active:scale-95"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
