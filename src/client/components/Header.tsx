import React from 'react';
import {
  MapPin,
  Search,
  ShoppingBag,
  ShieldCheck,
  User as UserIcon,
  Clock,
} from 'lucide-react';
import { CITIES, type User } from '../types';
import { TwiggyLogo } from './TwiggyLogo';
import { GenieWaiterIcon } from './GenieWaiterIcon';

interface HeaderProps {
  city: string;
  onCityChange: (city: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  onOpenGenie: () => void;
  onOpenProfile: () => void;
  onOpenOrders: () => void;
  activeOrdersCount: number;
  user: User | null;
}

export const Header: React.FC<HeaderProps> = ({
  city,
  onCityChange,
  searchQuery,
  onSearchChange,
  cartCount,
  onOpenCart,
  onOpenGenie,
  onOpenProfile,
  onOpenOrders,
  activeOrdersCount,
  user,
}) => {
  return (
    <header className="relative bg-forest-900 text-white overflow-hidden">
      {/* Subtle organic radial glow inside deep forest teal header */}
      <div
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full opacity-20"
        style={{ background: 'radial-gradient(circle, #b6f25c 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none absolute -top-16 right-12 h-64 w-64 rounded-full opacity-15"
        style={{ background: 'radial-gradient(circle, #2ea88e 0%, transparent 70%)' }}
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-5 pb-20 sm:pb-24">
        {/* Top Row: Brand, Search, Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex flex-col gap-1">
            <TwiggyLogo />
            <div className="flex items-center gap-1 text-[11px] text-forest-100/85 pl-1">
              <MapPin className="h-3 w-3 text-limezest-400 shrink-0" />
              <select
                value={city}
                onChange={(e) => onCityChange(e.target.value)}
                className="bg-transparent font-bold text-white outline-none cursor-pointer pr-1"
                aria-label="Select city"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c} className="text-forest-900 bg-white">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Gromuse-style Pill Search Bar */}
          <div className="order-3 w-full md:order-2 md:flex-1 md:max-w-xl md:mx-4">
            <div className="flex items-center gap-2.5 rounded-full bg-white px-4 py-2.5 shadow-lg shadow-black/10 ring-1 ring-white/20">
              <Search className="h-4 w-4 shrink-0 text-forest-700" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder='Search for "Spicy paneer", "Jain dosa", "Biryani"...'
                className="w-full bg-transparent text-sm font-medium text-forest-900 placeholder:text-slate-400 outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => onSearchChange('')}
                  className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="order-2 md:order-3 flex items-center gap-2">
            {/* Active Orders button */}
            {user && (
              <button
                onClick={onOpenOrders}
                className="relative hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white transition"
              >
                <Clock className="h-3.5 w-3.5 text-limezest-300" />
                <span>Orders</span>
                {activeOrdersCount > 0 && (
                  <span className="ml-0.5 h-2 w-2 rounded-full bg-limezest-400 animate-pulse" />
                )}
              </button>
            )}

            {/* Genie AI Button (Royal Blue + Gold + Crimson + animated waiter!) */}
            <button
              onClick={onOpenGenie}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0F256E] via-[#1D4ED8] to-[#1E3A8A] hover:from-[#1E3A8A] hover:to-[#2563EB] pl-2 pr-4 py-1 text-xs sm:text-sm font-extrabold text-[#FDE68A] ring-2 ring-[#F59E0B]/80 shadow-[0_6px_20px_-4px_rgba(29,78,216,0.7)] transition active:scale-95"
            >
              <GenieWaiterIcon size={28} />
              <span>Ask Genie</span>
            </button>

            {/* Circular Cart Button with lime badge (matches reference video!) */}
            <button
              onClick={onOpenCart}
              aria-label="Open cart"
              className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white text-forest-900 shadow-md hover:scale-105 transition active:scale-95"
            >
              <ShoppingBag className="h-4.5 w-4.5" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-limezest-400 px-1 text-[11px] font-extrabold text-forest-900 ring-2 ring-forest-900">
                  {cartCount}
                </span>
              )}
            </button>

            {/* User Profile Pill */}
            <button
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 pl-1.5 pr-3 py-1.5 text-xs font-bold text-white transition"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cream-100 text-forest-900">
                {user ? <ShieldCheck className="h-4 w-4 text-emerald-700" /> : <UserIcon className="h-4 w-4" />}
              </span>
              <span className="max-w-[96px] truncate">
                {user ? user.name.split(' ')[0] : 'Log in'}
              </span>
            </button>
          </div>
        </div>

        {/* Hero Tagline */}
        <div className="mt-7 text-center max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-limezest-300 backdrop-blur-sm">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              {user
                ? `Protected: ${user.diet.toUpperCase()} · ${
                    user.allergens.length ? `No ${user.allergens.join(', ')}` : 'All allergens safe'
                  } · Budget ₹${user.budget}`
                : 'Guardrails enforced in code · Allergens, diet, budget & prompt-injection safe'}
            </span>
          </div>
          <h1 className="mt-3 text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            Order fresh food in <span className="text-limezest-400">{city}</span> — safely, in one chat.
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-forest-100/80">
            120 restaurants · 3,000 dishes · Remote Streamable HTTP MCP server at <code className="rounded bg-white/10 px-1.5 py-0.5 text-limezest-300">/mcp</code>
          </p>
        </div>
      </div>

      {/* Signature Gromuse convex warm-cream bottom arch slicing up into the teal header */}
      <svg
        viewBox="0 0 1440 72"
        className="absolute bottom-0 left-0 w-full h-12 sm:h-16 text-[#FAF5EA]"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0,72 Q720,-20 1440,72 L1440,72 L0,72 Z" fill="currentColor" />
      </svg>
    </header>
  );
};
