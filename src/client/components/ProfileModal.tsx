import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { ALLERGENS, CITIES, type DietType, type User } from '../types';
import { api, getStoredToken } from '../api';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  onAuthSuccess: (token: string, user: User) => void;
  onProfileUpdated: (user: User) => void;
  onLogout: () => void;
}

const CITY_ADDRESS_HINTS: Record<string, string> = {
  Bengaluru: 'e.g. 100 Feet Road, Indiranagar, Bengaluru',
  Mumbai: 'e.g. Linking Road, Bandra West, Mumbai',
  Delhi: 'e.g. Connaught Place, Block B, New Delhi',
  Hyderabad: 'e.g. Road No. 36, Jubilee Hills, Hyderabad',
  Chennai: 'e.g. Anna Nagar 2nd Avenue, Chennai',
  Pune: 'e.g. FC Road, Shivajinagar, Pune',
};

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  onClose,
  user,
  onAuthSuccess,
  onProfileUpdated,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [diet, setDiet] = useState<DietType>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState('Bengaluru');
  const [address, setAddress] = useState('');
  const [budget, setBudget] = useState(500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    setError(null);
    setSavedMsg(null);
    if (user) {
      setName(user.name);
      setDiet(user.diet);
      setAllergens(user.allergens);
      setCity(user.city);
      setAddress(user.address);
      setBudget(user.budget);
    } else {
      setName('');
      setDiet('veg');
      setAllergens([]);
      setCity('Bengaluru');
      setAddress('');
      setBudget(500);
      setEmail('');
      setPassword('');
      setConfirmPassword('');
    }
  }, [user, open]);

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError(null);
    setSavedMsg(null);
    setShowPassword(false);
    // Keep Signup completely clean (never prefill demo credentials!)
    if (nextMode === 'signup') {
      if (email === 'demo@twiggy.app') setEmail('');
      if (password === 'twiggy2026') setPassword('');
      setConfirmPassword('');
    }
  };

  const fillDemoAccount = () => {
    setMode('login');
    setEmail('demo@twiggy.app');
    setPassword('twiggy2026');
    setError(null);
  };

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const validateSignup = (): string | null => {
    if (name.trim().length < 2) return 'Please enter your full name (at least 2 characters).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid email address.';
    if (password.length < 6) return 'Password must be at least 6 characters long.';
    if (password !== confirmPassword) return 'Passwords do not match. Please re-enter carefully.';
    if (!Number.isFinite(budget) || budget < 100) return 'Default budget must be at least ₹100.';
    return null;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Please enter both your email and password.');
        return;
      }
    } else {
      const validationError = validateSignup();
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email.trim().toLowerCase(), password)
          : await api.signup({
              email: email.trim().toLowerCase(),
              password,
              name: name.trim(),
              diet,
              allergens,
              city,
              address: address.trim() || undefined,
              budget: Math.round(budget),
            });
      onAuthSuccess(res.token, res.user);
      setPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(budget) || budget < 100) {
      setError('Default budget must be at least ₹100.');
      return;
    }
    setLoading(true);
    try {
      const { user: updated } = await api.updateProfile({
        name: name.trim(),
        diet,
        allergens,
        city,
        address: address.trim() || undefined,
        budget: Math.round(budget),
      });
      onProfileUpdated(updated);
      setSavedMsg('Profile & safety guardrails saved!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setLoading(false);
    }
  };

  const token = getStoredToken();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/60 backdrop-blur-sm p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 18, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-hidden rounded-[32px] bg-white shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="relative bg-forest-900 px-6 pt-5 pb-8 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-limezest-400" />
                <div>
                  <h2 className="text-base font-extrabold">
                    {user
                      ? 'Profile & Guardrails'
                      : mode === 'login'
                      ? 'Welcome back to Twiggy'
                      : 'Create your Twiggy account'}
                  </h2>
                  <p className="text-[11px] text-forest-100/80">
                    Your diet, allergens & budget are enforced in code on API & /mcp
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/15 p-2 hover:bg-white/25 transition"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
              <svg
                viewBox="0 0 400 22"
                className="absolute bottom-0 left-0 w-full h-5 text-white"
                preserveAspectRatio="none"
              >
                <path d="M0,22 Q200,0 400,22 Z" fill="currentColor" />
              </svg>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-4">
              {!user ? (
                <form onSubmit={(e) => void handleAuth(e)} noValidate className="space-y-3.5">
                  {/* Login / Sign up Tabs */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-full bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className={`rounded-full py-2 text-xs font-extrabold transition ${
                        mode === 'login' ? 'bg-forest-900 text-limezest-400 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Log in
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className={`rounded-full py-2 text-xs font-extrabold transition ${
                        mode === 'signup' ? 'bg-forest-900 text-limezest-400 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      Sign up
                    </button>
                  </div>

                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={fillDemoAccount}
                      className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-forest-200 bg-forest-50/70 hover:bg-forest-50 py-2 text-xs font-bold text-forest-800 transition"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-forest-700" />
                      Fill Demo Account (demo@twiggy.app / twiggy2026)
                    </button>
                  )}

                  {mode === 'signup' && (
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">Full Name *</label>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Priya Nair"
                        className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100"
                      />
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] font-bold text-slate-600">Email Address *</label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={mode === 'login' ? 'you@example.com' : 'priya@example.com'}
                      className="mt-1 w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100"
                    />
                  </div>

                  <div className={mode === 'signup' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">
                        Password * {mode === 'signup' && <span className="font-normal text-slate-400">(min 6)</span>}
                      </label>
                      <div className="relative mt-1">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••"
                          className="w-full rounded-2xl border border-slate-200 pl-4 pr-10 py-2.5 text-sm outline-none focus:border-forest-700 focus:ring-2 focus:ring-forest-100"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-forest-800"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {mode === 'signup' && (
                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Confirm Password *</label>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat password"
                          className={`mt-1 w-full rounded-2xl border px-4 py-2.5 text-sm outline-none focus:ring-2 ${
                            confirmPassword && confirmPassword !== password
                              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                              : 'border-slate-200 focus:border-forest-700 focus:ring-forest-100'
                          }`}
                        />
                      </div>
                    )}
                  </div>

                  {mode === 'signup' && (
                    <div className="space-y-3 rounded-2xl bg-[#F6F8F7] p-4 border border-forest-100/70">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-forest-800">
                        Food Safety & Delivery Preferences
                      </p>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-600">City</label>
                          <select
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-forest-700"
                          >
                            {CITIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-600">Default Budget (₹)</label>
                          <input
                            type="number"
                            min={100}
                            step={50}
                            value={budget}
                            onChange={(e) => setBudget(Number(e.target.value))}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-extrabold text-forest-900 outline-none focus:border-forest-700"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Delivery Address</label>
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder={CITY_ADDRESS_HINTS[city] || 'Flat / Street / Area'}
                          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-forest-700"
                        />
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          Leave blank to use {city} city-center address automatically.
                        </p>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600">Diet Type</label>
                        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                          {(['veg', 'jain', 'eggetarian', 'nonveg'] as DietType[]).map((d) => (
                            <button
                              type="button"
                              key={d}
                              onClick={() => setDiet(d)}
                              className={`rounded-xl py-2 text-[11px] font-extrabold capitalize transition ${
                                diet === d
                                  ? 'bg-forest-900 text-limezest-400 shadow-sm'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {d === 'nonveg' ? 'Non-Veg' : d === 'eggetarian' ? 'Egg' : d}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-600">
                          Allergens to strictly block
                        </label>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {ALLERGENS.map((a) => (
                            <button
                              type="button"
                              key={a}
                              onClick={() => toggleAllergen(a)}
                              className={`rounded-full px-3 py-1 text-[11px] font-bold capitalize transition ${
                                allergens.includes(a)
                                  ? 'bg-rose-600 text-white shadow-sm'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {a.replace('_', ' ')}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-full bg-limezest-400 hover:bg-limezest-300 disabled:bg-slate-200 py-3.5 text-sm font-extrabold text-forest-900 shadow-lime disabled:shadow-none transition active:scale-[0.98]"
                  >
                    {loading
                      ? mode === 'login'
                        ? 'Logging in...'
                        : 'Creating account...'
                      : mode === 'login'
                      ? 'Log in'
                      : 'Create my Twiggy account'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">Name</label>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-forest-700"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">City</label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-forest-700"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600">Delivery Address</label>
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={CITY_ADDRESS_HINTS[city]}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-forest-700"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">Strict Diet Profile</label>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {(['veg', 'jain', 'eggetarian', 'nonveg'] as DietType[]).map((d) => (
                          <button
                            type="button"
                            key={d}
                            onClick={() => setDiet(d)}
                            className={`rounded-xl py-2 text-xs font-extrabold capitalize transition ${
                              diet === d
                                ? 'bg-forest-900 text-limezest-400'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {d === 'nonveg' ? 'Non-Veg' : d === 'eggetarian' ? 'Egg' : d}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">Default Budget (₹)</label>
                      <input
                        type="number"
                        min={100}
                        step={50}
                        value={budget}
                        onChange={(e) => setBudget(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-extrabold text-forest-900 outline-none focus:border-forest-700"
                      />
                      <p className="mt-1 text-[10px] text-slate-400">
                        Orders &gt; ₹2,000 always ask twice.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600">
                      Declared Allergens (hard-blocked in code)
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {ALLERGENS.map((a) => (
                        <button
                          type="button"
                          key={a}
                          onClick={() => toggleAllergen(a)}
                          className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize transition ${
                            allergens.includes(a)
                              ? 'bg-rose-600 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {a.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* MCP Bearer Token Box */}
                  {token && (
                    <div className="rounded-2xl bg-forest-50 border border-forest-100 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-forest-900">
                        <span className="inline-flex items-center gap-1.5">
                          <Terminal className="h-3.5 w-3.5" />
                          Remote MCP Endpoint: /mcp
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(token);
                            setCopiedToken(true);
                            setTimeout(() => setCopiedToken(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-forest-900 px-2.5 py-1 text-[10px] text-limezest-400"
                        >
                          {copiedToken ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          {copiedToken ? 'Copied' : 'Copy Bearer Token'}
                        </button>
                      </div>
                      <p className="font-mono text-[10px] text-forest-800 truncate">{token}</p>
                    </div>
                  )}

                  {error && (
                    <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}
                  {savedMsg && <p className="text-xs font-bold text-emerald-700">{savedMsg}</p>}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 rounded-full bg-limezest-400 hover:bg-limezest-300 py-3 text-sm font-extrabold text-forest-900 shadow-lime transition"
                    >
                      {loading ? 'Saving...' : 'Save profile'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onLogout();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-rose-50 hover:text-rose-700 px-4 py-3 text-xs font-bold text-slate-600 transition"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Logout
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
