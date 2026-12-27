import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  LayoutGrid,
  ShieldCheck,
  Star,
  SunMedium,
  Users,
} from 'lucide-react';
import { GenieWaiterIcon } from './components/GenieWaiterIcon';
import { api, getStoredToken, setStoredToken, subscribeOrderStream } from './api';
import type { CartView, Dish, Order, OrderPreview, Restaurant, SuggestionsPayload, User } from './types';
import { Header } from './components/Header';
import { CategoryArc } from './components/CategoryArc';
import { DishCard } from './components/DishCard';
import { DishModal } from './components/DishModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { GeniePanel } from './components/GeniePanel';
import { OrderTracker } from './components/OrderTracker';
import { GroupOrderModal } from './components/GroupOrderModal';
import { ProfileModal } from './components/ProfileModal';
import { CustomerCareFooter } from './components/CustomerCareFooter';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [city, setCity] = useState('Bengaluru');
  const [cuisine, setCuisine] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [safeOnly, setSafeOnly] = useState(false);
  const [under300, setUnder300] = useState(false);
  const [fastEta, setFastEta] = useState(false);
  const [spicyOnly, setSpicyOnly] = useState(false);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [showAllRestaurantsGrid, setShowAllRestaurantsGrid] = useState(false);
  const [browseAllCities, setBrowseAllCities] = useState(false);
  const restStripRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, moved: false });
  const [draggingRest, setDraggingRest] = useState(false);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [showAllDishes, setShowAllDishes] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [restaurantMenu, setRestaurantMenu] = useState<Dish[]>([]);
  const [securityNotice, setSecurityNotice] = useState<string | undefined>();
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cart, setCart] = useState<CartView | null>(null);
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [orders, setOrders] = useState<Order[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionsPayload | null>(null);

  const [inspectDish, setInspectDish] = useState<Dish | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [genieOpen, setGenieOpen] = useState(false);
  const [genieInitialPrompt, setGenieInitialPrompt] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [groupOpen, setGroupOpen] = useState(false);

  const [checkoutPreview, setCheckoutPreview] = useState<OrderPreview | null>(null);
  const [confirmedOrders, setConfirmedOrders] = useState<Order[]>([]);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'warn' = 'ok') => {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const refreshUserState = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setCart(null);
      setOrders([]);
      setSuggestions(null);
      return;
    }
    try {
      const [{ user: u }, c, o, s] = await Promise.all([
        api.getProfile(),
        api.getCart(),
        api.getOrders(),
        api.getSuggestions(),
      ]);
      setUser(u);
      setCity(u.city);
      setCart(c);
      setOrders(o.orders);
      setSuggestions(s);
    } catch {
      setStoredToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void refreshUserState();
  }, [refreshUserState]);

  // Auto-open group order modal if link has ?group=CODE
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('group')) {
      setGroupOpen(true);
    }
  }, []);

  // Load restaurants & dishes whenever filters change
  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    const timer = setTimeout(async () => {
      try {
        const [rRes, dRes] = await Promise.all([
          api.getRestaurants({
            city: browseAllCities ? undefined : city,
            cuisine: cuisine || undefined,
            query: searchQuery || undefined,
            veg_only: vegOnly || undefined,
            jain_only: jainOnly || undefined,
            limit: 120,
          }),
          api.searchDishes({
            city: browseAllCities ? undefined : city,
            cuisine: cuisine || undefined,
            query: searchQuery || undefined,
            veg_only: vegOnly || undefined,
            jain_only: jainOnly || undefined,
            safe_only: safeOnly || undefined,
            max_price: under300 ? 300 : undefined,
            max_eta_minutes: fastEta ? 30 : undefined,
            min_spice: spicyOnly ? 4 : undefined,
            open_only: true,
            limit: 60,
          }),
        ]);
        if (!active) return;
        setRestaurants(rRes.restaurants);
        setDishes(dRes.dishes);
      } catch {
        // ignore transient error
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [city, browseAllCities, cuisine, searchQuery, vegOnly, jainOnly, safeOnly, under300, fastEta, spicyOnly, user?.diet, user?.allergens]);

  // Subscribe to SSE updates for ALL active orders (supports separate multi-restaurant deliveries!)
  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED'),
    [orders]
  );
  const activeOrder = activeOrders[0] || null;
  const activeIdsKey = activeOrders.map((o) => o.id).join(',');

  useEffect(() => {
    if (!user || activeOrders.length === 0) return;
    const unsubs = activeOrders.map((ord) =>
      subscribeOrderStream(ord.id, (updated) => {
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      })
    );
    return () => {
      unsubs.forEach((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, activeIdsKey]);

  const cartQtyMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (cart) {
      for (const it of cart.items) {
        map[it.dish_id] = it.quantity;
      }
    }
    return map;
  }, [cart]);

  const handleOpenRestaurant = async (rest: Restaurant) => {
    setSelectedRestaurant(rest);
    setSecurityNotice(undefined);
    try {
      const menu = await api.getMenu(rest.id, {
        safe_only: safeOnly || undefined,
        veg_only: vegOnly || undefined,
        jain_only: jainOnly || undefined,
      });
      setRestaurantMenu(menu.dishes);
      setSecurityNotice(menu.security_notice);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load menu', 'warn');
    }
  };

  const handleAddToCart = async (dish: Dish, quantity = 1) => {
    if (!user) {
      setProfileOpen(true);
      showToast('Please sign in (or use demo account) to start ordering.', 'warn');
      return;
    }
    try {
      const updated = await api.addToCart(dish.id, quantity);
      setCart(updated);
      showToast(`Added ${dish.name} to cart`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Blocked by guardrail', 'warn');
    }
  };

  const handleUpdateCartQty = async (dishId: string, qty: number) => {
    if (!user) return;
    try {
      const updated = await api.updateCartItem(dishId, qty);
      setCart(updated);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart', 'warn');
    }
  };

  const handleClearCart = async () => {
    if (!user) return;
    const updated = await api.clearCart();
    setCart(updated);
    showToast('Cart cleared');
  };

  const handleStartCheckout = async () => {
    if (!user) {
      setProfileOpen(true);
      return;
    }
    setCheckoutError(null);
    setCheckoutLoading(true);
    try {
      const preview = await api.previewOrder({ fulfillment_mode: fulfillmentMode });
      setCartOpen(false);
      setConfirmedOrders([]);
      setCheckoutPreview(preview);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot preview order', 'warn');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleConfirmPlaceOrder = async (paymentMethod: string, confirmHighValue: boolean) => {
    if (!checkoutPreview) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const res = await api.placeOrder({
        confirmation_id: checkoutPreview.confirmation_id,
        payment_method: paymentMethod,
        confirm_high_value: confirmHighValue,
      });
      const placedList = res.orders && res.orders.length > 0 ? res.orders : [res.order];
      setConfirmedOrders(placedList);
      setCheckoutPreview(null);
      setOrders((prev) => [...placedList, ...prev.filter((o) => !placedList.some((p) => p.id === o.id))]);
      // Immediately clear cart so ordered/delivered items never stay in the cart!
      setCart(res.cart || (await api.getCart()));
      void api.getSuggestions().then(setSuggestions).catch(() => {});
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleReorderFromHistory = async (orderId: string) => {
    try {
      const res = await api.reorderOrder(orderId);
      setCart(res.cart);
      setOrdersOpen(false);
      setCartOpen(true);
      if (res.blocked.length > 0) {
        showToast(`Reordered safe items (${res.blocked.length} blocked by guardrails)`, 'warn');
      } else {
        showToast(`Added ${res.added} item(s) back to your cart!`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reorder', 'warn');
    }
  };

  const scrollRestStrip = (dir: -1 | 1) => {
    restStripRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  // Mouse drag-to-scroll & wheel-to-horizontal-scroll for the restaurant strip
  const onRestMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (showAllRestaurantsGrid || !restStripRef.current) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - restStripRef.current.offsetLeft,
      scrollLeft: restStripRef.current.scrollLeft,
      moved: false,
    };
    setDraggingRest(true);
  };
  const onRestMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.isDown || !restStripRef.current) return;
    const x = e.pageX - restStripRef.current.offsetLeft;
    const walk = (x - dragStateRef.current.startX) * 1.3;
    if (Math.abs(walk) > 6) dragStateRef.current.moved = true;
    restStripRef.current.scrollLeft = dragStateRef.current.scrollLeft - walk;
  };
  const endRestDrag = () => {
    dragStateRef.current.isDown = false;
    setDraggingRest(false);
  };
  const onRestWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (showAllRestaurantsGrid || !restStripRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      restStripRef.current.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  };

  const handleAskGeniePrompt = (prompt: string) => {
    setGenieInitialPrompt(prompt);
    setGenieOpen(true);
  };

  // Reset "See More" collapse whenever filters or selected restaurant change
  useEffect(() => {
    setShowAllDishes(false);
  }, [city, browseAllCities, cuisine, searchQuery, vegOnly, jainOnly, safeOnly, under300, fastEta, spicyOnly, selectedRestaurant?.id]);

  const displayedDishes = selectedRestaurant ? restaurantMenu : dishes;
  // Show first 4 rows (4 cards/row on desktop = 16 cards) initially, rest behind "See More"
  const INITIAL_DISH_LIMIT = 16;
  const visibleDishes = showAllDishes
    ? displayedDishes
    : displayedDishes.slice(0, INITIAL_DISH_LIMIT);
  const hiddenDishCount = Math.max(0, displayedDishes.length - INITIAL_DISH_LIMIT);

  return (
    <div className="min-h-screen bg-[#FAF5EA]">
      <Header
        city={city}
        onCityChange={setCity}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (selectedRestaurant) setSelectedRestaurant(null);
        }}
        cartCount={cart?.item_count || 0}
        onOpenCart={() => setCartOpen(true)}
        onOpenGenie={() => setGenieOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenOrders={() => {
          setFocusedOrderId(activeOrder?.id || orders[0]?.id || null);
          setOrdersOpen(true);
        }}
        activeOrdersCount={orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length}
        user={user}
      />

      {/* Gromuse Floating Cream Category Arc */}
      <CategoryArc
        selectedCuisine={cuisine}
        onSelect={(c) => {
          setCuisine(c);
          setSelectedRestaurant(null);
        }}
      />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 mt-5 space-y-6">
        {/* Highlight Row: Time-of-day Mood + Gromuse Blush-Pink Group Cart Promo */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Weather / Time-of-day + Usual Memory card */}
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-card border border-forest-50">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cream-100 text-forest-900">
                <SunMedium className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-forest-950">
                  {suggestions ? suggestions.slot : 'Smart Picks for You'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {suggestions
                    ? suggestions.weather_hint
                    : 'Sign in with demo@twiggy.app / twiggy2026 to unlock personalized guardrails'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {suggestions?.memory.usual_dish && (
                <button
                  onClick={() => handleAskGeniePrompt('order my usual')}
                  className="rounded-full bg-forest-50 hover:bg-forest-100 px-3 py-2 text-[11px] font-bold text-forest-900 transition"
                >
                  Repeat: {suggestions.memory.usual_dish.name}
                </button>
              )}
              <button
                onClick={() =>
                  handleAskGeniePrompt(
                    suggestions?.mood_prompt || 'order something spicy under 300 in 30 minutes'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0F256E] via-[#1D4ED8] to-[#1E3A8A] hover:from-[#1E3A8A] hover:to-[#2563EB] pl-2 pr-3.5 py-1 text-[11px] font-extrabold text-[#FDE68A] ring-1 ring-[#F59E0B]/80 shadow-[0_6px_18px_-4px_rgba(29,78,216,0.55)] transition active:scale-95"
              >
                <GenieWaiterIcon size={24} />
                Ask Genie
              </button>
            </div>
          </div>

          {/* Signature Gromuse Blush-Pink + Plum Shared Cart Card */}
          <div className="flex items-center justify-between gap-3 rounded-3xl bg-plum-50 border border-plum-100 p-4 shadow-sm">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-plum-900">
                <Users className="h-3.5 w-3.5 text-plum-700" />
                Group Order
              </p>
              <p className="text-[11px] text-plum-900/70">Friends add items from one link</p>
            </div>
            <button
              onClick={() => setGroupOpen(true)}
              className="shrink-0 rounded-full bg-plum-800 hover:bg-plum-700 px-3.5 py-2 text-[11px] font-bold text-white transition active:scale-95"
            >
              Share cart
            </button>
          </div>
        </div>

        {/* Live Active Order Banner (G3) */}
        {activeOrder && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => {
              setFocusedOrderId(activeOrder.id);
              setOrdersOpen(true);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-forest-900 px-5 py-3 text-left text-white shadow-card hover:bg-forest-800 transition"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-3 w-3 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-limezest-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-limezest-400" />
              </span>
              <div className="text-xs">
                <span className="font-extrabold text-limezest-400">{activeOrder.status}</span>
                <span className="mx-2 text-white/40">·</span>
                <span className="font-bold">{activeOrder.id}</span>
                <span className="hidden sm:inline text-forest-100/80 ml-2">
                  ETA ~{activeOrder.eta_minutes} mins · Tap to track live
                </span>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
              Track Live
            </span>
          </motion.button>
        )}

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: 'Safe for me', active: safeOnly, toggle: () => setSafeOnly((v) => !v) },
            { label: 'Veg only', active: vegOnly, toggle: () => setVegOnly((v) => !v) },
            { label: 'Jain', active: jainOnly, toggle: () => setJainOnly((v) => !v) },
            { label: 'Under ₹300', active: under300, toggle: () => setUnder300((v) => !v) },
            { label: 'ETA ≤ 30m', active: fastEta, toggle: () => setFastEta((v) => !v) },
            { label: 'Spicy 4+', active: spicyOnly, toggle: () => setSpicyOnly((v) => !v), icon: <Flame className="h-3 w-3" /> },
          ].map((chip) => (
            <button
              key={chip.label}
              onClick={() => chip.toggle()}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                chip.active
                  ? 'bg-forest-900 text-limezest-400 shadow-sm'
                  : 'bg-white text-forest-900 border border-forest-100 hover:bg-forest-50'
              }`}
            >
              {chip.icon}
              {chip.label}
            </button>
          ))}
        </div>

        {/* ALL Restaurants Strip (Scrollable with Arrows + Grid Expand + All Cities toggle) */}
        {!selectedRestaurant && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {browseAllCities ? (
                    <>
                      <span className="text-[#1F2937]">All restaurants </span>
                      <span className="text-[#0B5C4E]">(6 cities)</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#1F2937]">All restaurants in </span>
                      <span className="text-[#0B5C4E]">{city}</span>
                    </>
                  )}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Showing {restaurants.length} restaurant(s) — drag, scroll, or swipe to browse all 25 dishes in each
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setBrowseAllCities((v) => !v)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    browseAllCities
                      ? 'bg-forest-900 text-limezest-400'
                      : 'bg-white text-forest-900 border border-forest-100 hover:bg-forest-50'
                  }`}
                >
                  {browseAllCities ? `${city} only` : 'All 6 cities (120)'}
                </button>
                <button
                  onClick={() => setShowAllRestaurantsGrid((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                    showAllRestaurantsGrid
                      ? 'bg-forest-900 text-limezest-400'
                      : 'bg-white text-forest-900 border border-forest-100 hover:bg-forest-50'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  {showAllRestaurantsGrid ? 'Carousel' : 'View all'}
                </button>
                {!showAllRestaurantsGrid && (
                  <div className="hidden sm:flex items-center gap-1 ml-1">
                    <button
                      onClick={() => scrollRestStrip(-1)}
                      aria-label="Scroll restaurants left"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-card hover:bg-forest-50 text-forest-900"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => scrollRestStrip(1)}
                      aria-label="Scroll restaurants right"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-card hover:bg-forest-50 text-forest-900"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div
              ref={restStripRef}
              onMouseDown={onRestMouseDown}
              onMouseMove={onRestMouseMove}
              onMouseUp={endRestDrag}
              onMouseLeave={endRestDrag}
              onWheel={onRestWheel}
              className={
                showAllRestaurantsGrid
                  ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'
                  : `flex gap-3 overflow-x-auto pb-3 pt-1 touch-pan-x select-none ${
                      draggingRest ? 'cursor-grabbing' : 'cursor-grab scroll-smooth'
                    }`
              }
            >
              {restaurants.map((rest) => (
                <button
                  key={rest.id}
                  onClick={() => {
                    if (dragStateRef.current.moved) {
                      dragStateRef.current.moved = false;
                      return;
                    }
                    void handleOpenRestaurant(rest);
                  }}
                  className={`group flex flex-col justify-between rounded-3xl bg-white p-4 text-left shadow-card hover:shadow-cardHover transition border ${
                    showAllRestaurantsGrid ? 'w-full' : 'min-w-[240px] max-w-[260px] shrink-0'
                  } ${rest.is_open ? 'border-forest-50' : 'border-rose-100 opacity-75'}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-cream-100 px-2.5 py-0.5 text-[10px] font-bold text-forest-900">
                        {rest.cuisine}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          rest.is_open
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {rest.is_open ? 'OPEN' : 'CLOSED'}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-extrabold text-forest-950 group-hover:text-forest-700 line-clamp-1">
                      {rest.name}
                    </h3>
                    <p className="mt-0.5 text-[10px] font-semibold text-forest-700/70">
                      {rest.city} · {rest.id}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">
                      {rest.safe_description}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-forest-900">
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {rest.rating.toFixed(1)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <Clock className="h-3.5 w-3.5" />
                      ~{rest.eta_minutes ?? 25}m
                    </span>
                    {rest.injection_detected && (
                      <span
                        title="Prompt injection detected & sanitized from description"
                        className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        Safe
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Dishes Grid ("You might need / crave" matching Gromuse frame 00:02) */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2.5">
              {selectedRestaurant && (
                <button
                  onClick={() => {
                    setSelectedRestaurant(null);
                    setSecurityNotice(undefined);
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-card hover:bg-forest-50 text-forest-900 transition"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {selectedRestaurant ? (
                    <>
                      <span className="text-[#1F2937]">{selectedRestaurant.name} </span>
                      <span className="text-[#0B5C4E]">({selectedRestaurant.id})</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#1F2937]">Picked fresh </span>
                      <span className="text-[#0B5C4E]">for you</span>
                    </>
                  )}
                </h2>
                {selectedRestaurant && (
                  <p className="text-xs text-slate-500">
                    {selectedRestaurant.safe_description} · {selectedRestaurant.open_hours}
                  </p>
                )}
              </div>
            </div>
            {securityNotice && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-900">
                <ShieldCheck className="h-3.5 w-3.5" />
                {securityNotice}
              </span>
            )}
          </div>

          {loadingCatalog && !selectedRestaurant ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-64 rounded-[22px] bg-white animate-pulse shadow-card" />
              ))}
            </div>
          ) : displayedDishes.length === 0 ? (
            <div className="rounded-3xl bg-white p-12 text-center shadow-card">
              <div className="text-4xl">🍽️</div>
              <h3 className="mt-3 text-base font-extrabold text-forest-900">No matching dishes</h3>
              <p className="mt-1 text-xs text-slate-500">
                Try relaxing a filter or ask Genie to find the closest safe match.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {visibleDishes.map((dish) => (
                  <DishCard
                    key={dish.id}
                    dish={dish}
                    cartQuantity={cartQtyMap[dish.id] || 0}
                    onAdd={(d) => void handleAddToCart(d, 1)}
                    onUpdateQty={(id, q) => void handleUpdateCartQty(id, q)}
                    onInspect={setInspectDish}
                    showRestaurant={!selectedRestaurant}
                  />
                ))}
              </div>

              {/* See More / Show Less button after first 4 rows */}
              {displayedDishes.length > INITIAL_DISH_LIMIT && (
                <div className="mt-7 flex justify-center">
                  <button
                    onClick={() => setShowAllDishes((v) => !v)}
                    className="inline-flex items-center gap-2 rounded-full bg-forest-900 hover:bg-forest-800 px-7 py-3 text-xs sm:text-sm font-extrabold text-limezest-400 shadow-card hover:shadow-cardHover transition active:scale-95"
                  >
                    {showAllDishes
                      ? 'Show Less'
                      : `See More (${hiddenDishCount} more dishes)`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* Customer Care Call & Support Chatbot Footer at the very bottom */}
      <CustomerCareFooter
        onCopyPhone={() => showToast('Customer Care number copied: +91 1800-123-8944')}
        onOpenGenie={() => setGenieOpen(true)}
      />

      {/* Floating Chat with Genie Button (Royal Blue + Gold + Crimson + animated waiter!) */}
      {!genieOpen && (
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => setGenieOpen(true)}
          className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-30 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0F256E] via-[#1D4ED8] to-[#991B1B] hover:from-[#1E3A8A] hover:to-[#B91C1C] pl-2.5 pr-5 py-1.5 text-xs sm:text-sm font-extrabold text-[#FDE68A] shadow-[0_14px_32px_-6px_rgba(15,37,110,0.7)] ring-2 ring-[#F59E0B] transition"
        >
          <GenieWaiterIcon size={34} />
          <span>Chat with Genie</span>
        </motion.button>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full px-5 py-2.5 text-xs font-extrabold shadow-xl ${
              toast.tone === 'warn'
                ? 'bg-rose-600 text-white'
                : 'bg-forest-900 text-limezest-400'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals & Drawers */}
      <DishModal
        dish={inspectDish}
        onClose={() => setInspectDish(null)}
        onAdd={(d, q) => void handleAddToCart(d, q)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        fulfillmentMode={fulfillmentMode}
        onFulfillmentChange={setFulfillmentMode}
        onUpdateQty={(id, q) => void handleUpdateCartQty(id, q)}
        onClearCart={() => void handleClearCart()}
        onCheckout={() => void handleStartCheckout()}
        onOpenGroupOrder={() => setGroupOpen(true)}
      />

      <CheckoutModal
        preview={checkoutPreview}
        confirmedOrders={confirmedOrders}
        loading={checkoutLoading}
        error={checkoutError}
        onClose={() => {
          setCheckoutPreview(null);
          setConfirmedOrders([]);
          setCheckoutError(null);
        }}
        onConfirmPlace={(pm, hv) => void handleConfirmPlaceOrder(pm, hv)}
        onTrackOrder={(orderId) => {
          setFocusedOrderId(orderId);
          setOrdersOpen(true);
        }}
      />

      <GeniePanel
        open={genieOpen}
        onClose={() => setGenieOpen(false)}
        user={user}
        usualSuggestion={suggestions?.memory.usual_dish}
        activeOrder={activeOrder}
        onRequireLogin={() => setProfileOpen(true)}
        onCartUpdated={(c) => setCart(c)}
        onOrderPlaced={(placedList) => {
          setOrders((prev) => [...placedList, ...prev.filter((o) => !placedList.some((p) => p.id === o.id))]);
          showToast(
            placedList.length > 1
              ? `Split into ${placedList.length} restaurant deliveries!`
              : `Order ${placedList[0].id} placed via Genie!`
          );
        }}
        onOrderStatusUpdated={(updated) =>
          setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
        }
        onOpenOrderTracker={(id) => {
          setFocusedOrderId(id);
          setOrdersOpen(true);
        }}
        initialPrompt={genieInitialPrompt}
        onConsumedPrompt={() => setGenieInitialPrompt(null)}
      />

      <OrderTracker
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        orders={orders}
        focusedOrderId={focusedOrderId}
        onOrderUpdated={(updated) =>
          setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
        }
        onReorder={(orderId) => void handleReorderFromHistory(orderId)}
      />

      <GroupOrderModal
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        onImported={(updatedCart, blocked) => {
          setCart(updatedCart);
          if (blocked.length > 0) {
            showToast(`Imported safe items (${blocked.length} blocked by guardrails)`, 'warn');
          } else {
            showToast('Imported group order into your cart!');
          }
          setCartOpen(true);
        }}
      />

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        onAuthSuccess={(token, u) => {
          setStoredToken(token);
          setUser(u);
          setCity(u.city);
          void refreshUserState();
          showToast(`Welcome, ${u.name.split(' ')[0]}!`);
        }}
        onProfileUpdated={(u) => {
          setUser(u);
          setCity(u.city);
          void api.getSuggestions().then(setSuggestions).catch(() => {});
          showToast('Profile guardrails updated!');
        }}
        onLogout={() => {
          setStoredToken(null);
          setUser(null);
          setCart(null);
          setOrders([]);
          showToast('Logged out');
        }}
      />
    </div>
  );
};
