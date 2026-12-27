import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Copy,
  Headphones,
  MessageSquareText,
  PhoneCall,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TwiggyLogo } from './TwiggyLogo';

interface SupportMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
}

const SUPPORT_NUMBER = '+91 1800-123-8944';
const SUPPORT_TEL = 'tel:+9118001238944';

const QUICK_ISSUES = [
  'Where is my order?',
  'Payment deducted / refund',
  'Missing or wrong item',
  'Allergen safety concern',
  'Talk to a human agent',
];

function getSupportReply(input: string): string {
  const q = input.toLowerCase();
  if (q.includes('where') || q.includes('late') || q.includes('track') || q.includes('order')) {
    return 'You can track every live delivery stage (PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED) from the **Orders** button in the top bar. If an order is delayed over 15 mins past ETA, call us at 1800-123-8944 for an instant coupon or help.';
  }
  if (q.includes('payment') || q.includes('refund') || q.includes('deduct') || q.includes('money')) {
    return 'Failed or cancelled UPI/Card/Wallet payments are automatically refunded within **2–4 hours** (up to 3–5 business days for bank cards). Share your Order ID with our team on **1800-123-8944** for instant priority verification.';
  }
  if (q.includes('missing') || q.includes('wrong') || q.includes('spill') || q.includes('damaged')) {
    return 'Sorry about that! Keep your Order ID handy (`ORD-...`) and call **1800-123-8944** or reply with your Order ID — we can issue a quick replacement or full refund for the affected dish.';
  }
  if (q.includes('allergen') || q.includes('diet') || q.includes('jain') || q.includes('peanut') || q.includes('safety')) {
    return 'Your safety comes first. Every dish on Twiggy passes code-enforced allergen and diet checks before entering your cart. If you ever spot a mislabeled dish, call **1800-123-8944** immediately so our safety team can quarantine it.';
  }
  if (q.includes('human') || q.includes('agent') || q.includes('call') || q.includes('person')) {
    return 'Our live Care Specialists are available **24×7**! Tap **Call Care (1800-123-8944)** beside this chat to connect right away — average wait time is under 60 seconds.';
  }
  if (q.includes('cancel')) {
    return 'Orders can be cancelled directly from **Orders → Cancel** while in PLACED, ACCEPTED, or PREPARING status. Once OUT_FOR_DELIVERY, call **1800-123-8944** for urgent help.';
  }
  return 'Got it! I\'ve logged your message for **Twiggy Care**. For instant resolution, tap **Call Now (1800-123-8944)** or ask one of the quick topics below (Order tracking, Refund, Missing item, Allergen safety).';
}

interface CustomerCareFooterProps {
  onCopyPhone: () => void;
  onOpenGenie: () => void;
}

export const CustomerCareFooter: React.FC<CustomerCareFooterProps> = ({
  onCopyPhone,
  onOpenGenie,
}) => {
  const [chatOpen, setChatOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<SupportMessage[]>([
    {
      id: 'init',
      sender: 'bot',
      text: 'Hello! Welcome to **Twiggy 24×7 Customer Care**. How can I help you today? Pick a quick issue below or type your question.',
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  const sendSupport = (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text) return;
    setInput('');
    const userMsg: SupportMessage = { id: `u_${Date.now()}`, sender: 'user', text };
    const botMsg: SupportMessage = {
      id: `b_${Date.now() + 1}`,
      sender: 'bot',
      text: getSupportReply(text),
    };
    setMessages((prev) => [...prev, userMsg, botMsg]);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const handleCopy = () => {
    void navigator.clipboard.writeText(SUPPORT_NUMBER);
    setCopied(true);
    onCopyPhone();
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <footer className="relative mt-16 bg-forest-900 text-white overflow-hidden">
      {/* Curved top edge blending from warm cream #FAF5EA */}
      <svg
        viewBox="0 0 1440 52"
        className="w-full h-8 sm:h-12 text-[#FAF5EA] -mt-px block"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0,0 Q720,64 1440,0 L1440,0 L0,0 Z" fill="currentColor" />
      </svg>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          {/* Brand Column */}
          <div className="space-y-3">
            <TwiggyLogo />
            <p className="text-xs text-forest-100/80 max-w-xs leading-relaxed">
              Fresh food delivery across 6 cities with code-enforced diet & allergen safety,
              powered by our remote MCP server and Genie AI.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-limezest-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              24×7 Safe Ordering Guarantee
            </div>
          </div>

          {/* Customer Care Call Card */}
          <div className="rounded-3xl bg-white/10 border border-white/15 p-5 backdrop-blur-sm space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-limezest-400 text-forest-900 shadow-lime">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-white">Customer Care Call</h3>
                <p className="text-[11px] text-forest-100/80">Toll-free · Open 24×7</p>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-forest-950/60 px-3.5 py-2.5">
              <span className="font-mono text-sm font-extrabold text-limezest-300">
                {SUPPORT_NUMBER}
              </span>
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[10px] font-bold text-white transition"
              >
                {copied ? <Check className="h-3 w-3 text-limezest-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <a
              href={SUPPORT_TEL}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-limezest-400 hover:bg-limezest-300 py-2.5 text-xs font-extrabold text-forest-900 shadow-lime transition active:scale-95"
            >
              <PhoneCall className="h-4 w-4" />
              Call Customer Care Now
            </a>
          </div>

          {/* Support Chatbot Card */}
          <div className="rounded-3xl bg-white/10 border border-white/15 p-5 backdrop-blur-sm space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-md">
                <Headphones className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-white">Support Chatbot</h3>
                <p className="text-[11px] text-forest-100/80">Instant refunds, tracking & help</p>
              </div>
            </div>
            <p className="text-[11px] text-forest-100/80 leading-relaxed">
              Need help with a late order, payment refund, missing item, or allergen concern? Chat
              with our Care Bot instantly.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setChatOpen(true)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-white hover:bg-cream-100 py-2.5 text-xs font-extrabold text-forest-900 transition active:scale-95"
              >
                <MessageSquareText className="h-4 w-4 text-forest-700" />
                Open Care Bot
              </button>
              <button
                onClick={onOpenGenie}
                className="rounded-full bg-white/15 hover:bg-white/25 px-3.5 py-2.5 text-[11px] font-bold text-limezest-300 transition"
              >
                Order AI
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="mt-10 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-forest-100/65">
          <span>© 2026 Twiggy Food Delivery · Bengaluru · Mumbai · Delhi · Hyderabad · Chennai · Pune</span>
          <span>Support email: care@twiggy.app · Toll-free: {SUPPORT_NUMBER}</span>
        </div>
      </div>

      {/* Interactive Customer Care Chatbot Popup */}
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-forest-950/55 backdrop-blur-sm p-3 sm:p-4"
            onClick={() => setChatOpen(false)}
          >
            <motion.div
              initial={{ y: 30, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 30, opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="flex w-full max-w-md h-[520px] max-h-[85vh] flex-col overflow-hidden rounded-[28px] bg-[#FAF5EA] text-forest-950 shadow-2xl border border-forest-100"
            >
              {/* Care Bot Header */}
              <div className="flex items-center justify-between bg-forest-900 px-5 py-4 text-white">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-limezest-400 text-forest-900">
                    <Headphones className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-extrabold">Twiggy Care Bot</h4>
                    <p className="text-[10px] text-limezest-300 font-semibold">
                      Online · 24×7 Support
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <a
                    href={SUPPORT_TEL}
                    className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-limezest-400 hover:text-forest-900 px-2.5 py-1.5 text-[10px] font-bold transition"
                    title="Call Customer Care"
                  >
                    <PhoneCall className="h-3 w-3" />
                    Call
                  </a>
                  <button
                    onClick={() => setChatOpen(false)}
                    className="rounded-full bg-white/15 hover:bg-white/25 p-1.5 transition"
                    aria-label="Close support chat"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Support Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                        m.sender === 'user'
                          ? 'bg-forest-900 text-limezest-300 rounded-br-sm font-semibold'
                          : 'bg-white text-forest-950 rounded-bl-sm border border-forest-100'
                      }`}
                    >
                      {m.text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, i) =>
                        seg.startsWith('**') && seg.endsWith('**') ? (
                          <strong key={i} className="font-extrabold">
                            {seg.slice(2, -2)}
                          </strong>
                        ) : seg.startsWith('`') && seg.endsWith('`') ? (
                          <code
                            key={i}
                            className="rounded bg-forest-50 px-1 py-0.5 font-mono text-[10px] font-bold text-forest-800"
                          >
                            {seg.slice(1, -1)}
                          </code>
                        ) : (
                          <React.Fragment key={i}>{seg}</React.Fragment>
                        )
                      )}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              {/* Quick Issues */}
              <div className="px-3.5 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_ISSUES.map((issue) => (
                  <button
                    key={issue}
                    onClick={() => sendSupport(issue)}
                    className="shrink-0 rounded-full bg-white hover:bg-cream-100 border border-forest-100 px-3 py-1 text-[10px] font-bold text-forest-900 transition"
                  >
                    {issue}
                  </button>
                ))}
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendSupport();
                }}
                className="flex items-center gap-2 border-t border-forest-100 bg-white px-3.5 py-2.5"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Describe your issue..."
                  className="flex-1 rounded-full bg-[#FAF5EA] px-3.5 py-2 text-xs font-medium outline-none focus:ring-2 focus:ring-forest-700"
                />
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-limezest-400 hover:bg-limezest-300 disabled:bg-slate-200 text-forest-900 transition"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </footer>
  );
};
