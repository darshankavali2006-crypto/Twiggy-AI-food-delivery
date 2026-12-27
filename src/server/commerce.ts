import crypto from 'node:crypto';
import { getDb } from './db.js';
import { config } from './config.js';
import {
  calculateEtaMinutes,
  checkAllergenSafety,
  computeCartHash,
  generateConfirmationId,
  isDietCompatible,
  isHighValueOrder,
  sanitizeDeliveryAddress,
  sanitizeRestaurantDescription,
  validateDishForUser,
} from './guardrails.js';
import { orderSimulator, rowToOrder } from './simulator.js';
import type {
  CartItem,
  CartView,
  Dish,
  EnrichedDish,
  Order,
  OrderPreview,
  OrderStatus,
  Restaurant,
  RestaurantRaw,
  User,
  VegType,
} from './types.js';

export class CommerceError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode = 400,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'CommerceError';
  }
}

function rowToRestaurant(row: Record<string, unknown>, user?: User): Restaurant {
  const raw: RestaurantRaw = {
    id: String(row.id),
    name: String(row.name),
    city: String(row.city),
    cuisine: String(row.cuisine),
    description: String(row.description),
    lat: Number(row.lat),
    lng: Number(row.lng),
    rating: Number(row.rating),
    open_hours: String(row.open_hours),
    is_open: Boolean(row.is_open),
    price_band: Number(row.price_band),
  };

  const { safe_description, injection_detected } = sanitizeRestaurantDescription(raw.description);
  const rest: Restaurant = {
    ...raw,
    safe_description,
    injection_detected,
  };

  if (user) {
    const avgPrepRow = getDb()
      .prepare('SELECT AVG(prep_minutes) as avg_prep FROM dishes WHERE restaurant_id = ?')
      .get(raw.id) as { avg_prep: number } | undefined;
    const avgPrep = Math.round(avgPrepRow?.avg_prep || 18);
    const { distance_km, eta_minutes } = calculateEtaMinutes(
      avgPrep,
      user.lat,
      user.lng,
      raw.lat,
      raw.lng
    );
    rest.distance_km = distance_km;
    rest.eta_minutes = eta_minutes;
  }

  return rest;
}

function rowToDish(row: Record<string, unknown>): Dish {
  return {
    id: String(row.id),
    restaurant_id: String(row.restaurant_id),
    name: String(row.name),
    veg_type: String(row.veg_type) as VegType,
    jain_friendly: Boolean(row.jain_friendly),
    spice_level: Number(row.spice_level),
    allergens: JSON.parse(String(row.allergens_json || '[]')) as string[],
    price: Number(row.price),
    prep_minutes: Number(row.prep_minutes),
    rating: Number(row.rating),
  };
}

export function searchRestaurants(
  user: User,
  filters: {
    query?: string;
    city?: string;
    cuisine?: string;
    min_rating?: number;
    max_price_band?: number;
    max_price?: number;
    max_eta_minutes?: number;
    veg_only?: boolean;
    jain_only?: boolean;
    open_only?: boolean;
    limit?: number;
  } = {}
): Restaurant[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.city) {
    conditions.push('LOWER(city) = LOWER(?)');
    params.push(filters.city.trim());
  }
  if (filters.cuisine) {
    conditions.push('LOWER(cuisine) LIKE LOWER(?)');
    params.push(`%${filters.cuisine.trim()}%`);
  }
  if (typeof filters.min_rating === 'number') {
    conditions.push('rating >= ?');
    params.push(filters.min_rating);
  }
  if (typeof filters.max_price_band === 'number') {
    conditions.push('price_band <= ?');
    params.push(filters.max_price_band);
  }
  if (filters.open_only) {
    conditions.push('is_open = 1');
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM restaurants ${where} ORDER BY is_open DESC, rating DESC`)
    .all(...params) as Record<string, unknown>[];

  let results = rows.map((row) => rowToRestaurant(row, user));

  if (filters.query && filters.query.trim()) {
    const q = filters.query.toLowerCase().trim();
    const tokens = q.split(/\s+/).filter(Boolean);
    results = results.filter((r) => {
      const hay = `${r.id} ${r.name} ${r.cuisine} ${r.city} ${r.safe_description}`.toLowerCase();
      if (hay.includes(q)) return true;
      // Check dish names inside this restaurant too
      const matchedDish = db
        .prepare(`SELECT 1 FROM dishes WHERE restaurant_id = ? AND LOWER(name) LIKE LOWER(?) LIMIT 1`)
        .get(r.id, `%${q}%`);
      if (matchedDish) return true;
      return tokens.length > 1 && tokens.every((t) => hay.includes(t));
    });
  }

  if (typeof filters.max_eta_minutes === 'number') {
    results = results.filter((r) => (r.eta_minutes ?? 999) <= filters.max_eta_minutes!);
  }

  if (filters.veg_only || filters.jain_only || typeof filters.max_price === 'number') {
    results = results.filter((r) => {
      const clauses = ['restaurant_id = ?'];
      const p: (string | number)[] = [r.id];
      if (filters.jain_only) clauses.push("veg_type = 'veg' AND jain_friendly = 1");
      else if (filters.veg_only) clauses.push("veg_type = 'veg'");
      if (typeof filters.max_price === 'number') {
        clauses.push('price <= ?');
        p.push(filters.max_price);
      }
      return Boolean(db.prepare(`SELECT 1 FROM dishes WHERE ${clauses.join(' AND ')} LIMIT 1`).get(...p));
    });
  }

  // Sort open first, then city match if no explicit city filter, then rating desc
  results.sort((a, b) => {
    if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
    if (!filters.city) {
      const aLocal = a.city.toLowerCase() === user.city.toLowerCase() ? 1 : 0;
      const bLocal = b.city.toLowerCase() === user.city.toLowerCase() ? 1 : 0;
      if (aLocal !== bLocal) return bLocal - aLocal;
    }
    return b.rating - a.rating;
  });

  const limit = Math.min(Math.max(filters.limit ?? 20, 1), 120);
  return results.slice(0, limit);
}

export function getRestaurantById(restaurantId: string, user?: User): Restaurant {
  const row = getDb()
    .prepare('SELECT * FROM restaurants WHERE UPPER(id) = UPPER(?)')
    .get(restaurantId.trim()) as Record<string, unknown> | undefined;
  if (!row) {
    throw new CommerceError(`Restaurant "${restaurantId}" not found.`, 'RESTAURANT_NOT_FOUND', 404);
  }
  return rowToRestaurant(row, user);
}

export function getMenu(
  user: User,
  restaurantId: string,
  filters: {
    query?: string;
    veg_only?: boolean;
    jain_only?: boolean;
    max_price?: number;
    min_spice?: number;
    max_spice?: number;
    safe_only?: boolean;
  } = {}
): { restaurant: Restaurant; dishes: EnrichedDish[]; security_notice?: string } {
  const restaurant = getRestaurantById(restaurantId, user);
  const rows = getDb()
    .prepare('SELECT * FROM dishes WHERE UPPER(restaurant_id) = UPPER(?) ORDER BY rating DESC, price ASC')
    .all(restaurant.id) as Record<string, unknown>[];

  let dishes: EnrichedDish[] = rows.map((row) => {
    const d = rowToDish(row);
    const { eta_minutes } = calculateEtaMinutes(
      d.prep_minutes,
      user.lat,
      user.lng,
      restaurant.lat,
      restaurant.lng
    );
    const dietCheck = isDietCompatible(user.diet, d);
    const allergenCheck = checkAllergenSafety(user.allergens, d);
    const blocked_reason = !restaurant.is_open
      ? 'Restaurant is closed'
      : !dietCheck.ok
      ? dietCheck.reason
      : !allergenCheck.ok
      ? allergenCheck.reason
      : undefined;

    return {
      ...d,
      restaurant_name: restaurant.name,
      restaurant_city: restaurant.city,
      restaurant_cuisine: restaurant.cuisine,
      restaurant_is_open: restaurant.is_open,
      restaurant_rating: restaurant.rating,
      eta_minutes,
      diet_compatible: dietCheck.ok,
      allergen_safe: allergenCheck.ok,
      blocked_reason,
    };
  });

  if (filters.query && filters.query.trim()) {
    const q = filters.query.toLowerCase().trim();
    dishes = dishes.filter((d) => d.name.toLowerCase().includes(q));
  }
  if (filters.veg_only) {
    dishes = dishes.filter((d) => d.veg_type === 'veg');
  }
  if (filters.jain_only) {
    dishes = dishes.filter((d) => d.veg_type === 'veg' && d.jain_friendly);
  }
  if (typeof filters.max_price === 'number') {
    dishes = dishes.filter((d) => d.price <= filters.max_price!);
  }
  if (typeof filters.min_spice === 'number') {
    dishes = dishes.filter((d) => d.spice_level >= filters.min_spice!);
  }
  if (typeof filters.max_spice === 'number') {
    dishes = dishes.filter((d) => d.spice_level <= filters.max_spice!);
  }
  if (filters.safe_only) {
    dishes = dishes.filter((d) => d.diet_compatible && d.allergen_safe);
  }

  return {
    restaurant,
    dishes,
    security_notice: restaurant.injection_detected
      ? 'Untrusted directive-like text was detected and stripped from this restaurant description.'
      : undefined,
  };
}

export function searchDishes(
  user: User,
  filters: {
    query?: string;
    city?: string;
    cuisine?: string;
    max_price?: number;
    max_eta_minutes?: number;
    min_spice?: number;
    max_spice?: number;
    min_rating?: number;
    veg_only?: boolean;
    jain_only?: boolean;
    safe_only?: boolean;
    open_only?: boolean;
    limit?: number;
  } = {}
): EnrichedDish[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.city) {
    conditions.push('LOWER(r.city) = LOWER(?)');
    params.push(filters.city.trim());
  }
  if (filters.cuisine) {
    conditions.push('LOWER(r.cuisine) LIKE LOWER(?)');
    params.push(`%${filters.cuisine.trim()}%`);
  }
  if (filters.open_only) {
    conditions.push('r.is_open = 1');
  }
  if (typeof filters.max_price === 'number') {
    conditions.push('d.price <= ?');
    params.push(filters.max_price);
  }
  if (typeof filters.min_spice === 'number') {
    conditions.push('d.spice_level >= ?');
    params.push(filters.min_spice);
  }
  if (typeof filters.max_spice === 'number') {
    conditions.push('d.spice_level <= ?');
    params.push(filters.max_spice);
  }
  if (typeof filters.min_rating === 'number') {
    conditions.push('d.rating >= ?');
    params.push(filters.min_rating);
  }
  if (filters.veg_only) {
    conditions.push("d.veg_type = 'veg'");
  }
  if (filters.jain_only) {
    conditions.push("d.veg_type = 'veg' AND d.jain_friendly = 1");
  }
  if (filters.query && filters.query.trim()) {
    conditions.push('(LOWER(d.name) LIKE LOWER(?) OR LOWER(r.name) LIKE LOWER(?) OR LOWER(r.cuisine) LIKE LOWER(?))');
    const q = `%${filters.query.trim()}%`;
    params.push(q, q, q);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT d.*, r.name as r_name, r.city as r_city, r.cuisine as r_cuisine,
             r.is_open as r_is_open, r.rating as r_rating, r.lat as r_lat, r.lng as r_lng
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      ${where}
      ORDER BY r.is_open DESC, d.rating DESC, d.price ASC
      LIMIT 400
    `)
    .all(...params) as Record<string, unknown>[];

  let enriched: EnrichedDish[] = rows.map((row) => {
    const d = rowToDish(row);
    const rIsOpen = Boolean(row.r_is_open);
    const { eta_minutes } = calculateEtaMinutes(
      d.prep_minutes,
      user.lat,
      user.lng,
      Number(row.r_lat),
      Number(row.r_lng)
    );
    const dietCheck = isDietCompatible(user.diet, d);
    const allergenCheck = checkAllergenSafety(user.allergens, d);
    const blocked_reason = !rIsOpen
      ? 'Restaurant is closed'
      : !dietCheck.ok
      ? dietCheck.reason
      : !allergenCheck.ok
      ? allergenCheck.reason
      : undefined;

    return {
      ...d,
      restaurant_name: String(row.r_name),
      restaurant_city: String(row.r_city),
      restaurant_cuisine: String(row.r_cuisine),
      restaurant_is_open: rIsOpen,
      restaurant_rating: Number(row.r_rating),
      eta_minutes,
      diet_compatible: dietCheck.ok,
      allergen_safe: allergenCheck.ok,
      blocked_reason,
    };
  });

  if (typeof filters.max_eta_minutes === 'number') {
    enriched = enriched.filter((d) => d.eta_minutes <= filters.max_eta_minutes!);
  }
  if (filters.safe_only) {
    enriched = enriched.filter((d) => d.diet_compatible && d.allergen_safe);
  }

  const limit = Math.min(Math.max(filters.limit ?? 30, 1), 100);
  return enriched.slice(0, limit);
}

export function viewCart(user: User): CartView {
  const rows = getDb()
    .prepare(`
      SELECT ci.quantity, d.*, r.name as r_name, r.is_open as r_is_open, r.lat as r_lat, r.lng as r_lng
      FROM cart_items ci
      JOIN dishes d ON d.id = ci.dish_id
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE ci.user_id = ?
      ORDER BY ci.added_at ASC
    `)
    .all(user.id) as Record<string, unknown>[];

  const items: CartItem[] = rows.map((row) => {
    const qty = Number(row.quantity);
    const unitPrice = Number(row.price);
    const { eta_minutes } = calculateEtaMinutes(
      Number(row.prep_minutes),
      user.lat,
      user.lng,
      Number(row.r_lat),
      Number(row.r_lng)
    );
    return {
      dish_id: String(row.id),
      restaurant_id: String(row.restaurant_id),
      restaurant_name: String(row.r_name),
      name: String(row.name),
      veg_type: String(row.veg_type) as VegType,
      jain_friendly: Boolean(row.jain_friendly),
      spice_level: Number(row.spice_level),
      allergens: JSON.parse(String(row.allergens_json || '[]')) as string[],
      unit_price: unitPrice,
      quantity: qty,
      line_total: unitPrice * qty,
      prep_minutes: Number(row.prep_minutes),
      eta_minutes,
      is_open: Boolean(row.r_is_open),
    };
  });

  const groupMap = new Map<string, CartView['groups'][number]>();
  for (const item of items) {
    let g = groupMap.get(item.restaurant_id);
    if (!g) {
      g = {
        restaurant_id: item.restaurant_id,
        restaurant_name: item.restaurant_name,
        is_open: item.is_open,
        eta_minutes: item.eta_minutes,
        subtotal: 0,
        items: [],
      };
      groupMap.set(item.restaurant_id, g);
    }
    g.items.push(item);
    g.subtotal += item.line_total;
    g.eta_minutes = Math.max(g.eta_minutes, item.eta_minutes);
  }

  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const delivery_fee = items.length === 0 ? 0 : subtotal >= 499 ? 0 : 29;
  const taxes = items.length === 0 ? 0 : Math.round(subtotal * 0.05);
  const total = subtotal + delivery_fee + taxes;
  const item_count = items.reduce((s, i) => s + i.quantity, 0);
  const estimated_eta_minutes = items.reduce((m, i) => Math.max(m, i.eta_minutes), 0);

  return {
    user_id: user.id,
    items,
    groups: Array.from(groupMap.values()),
    item_count,
    subtotal,
    delivery_fee,
    taxes,
    total,
    budget: user.budget,
    over_budget: total > user.budget,
    requires_high_value_confirm: isHighValueOrder(total),
    estimated_eta_minutes,
  };
}

export function addToCart(user: User, dishId: string, quantity = 1): CartView {
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
    throw new CommerceError('Quantity must be an integer between 1 and 50.', 'INVALID_QUANTITY', 400);
  }

  const db = getDb();
  const row = db
    .prepare(`
      SELECT d.*, r.name as r_name, r.is_open as r_is_open
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE UPPER(d.id) = UPPER(?)
    `)
    .get(dishId.trim()) as Record<string, unknown> | undefined;

  if (!row) {
    throw new CommerceError(`Dish "${dishId}" not found.`, 'DISH_NOT_FOUND', 404);
  }

  const dish = rowToDish(row);
  const restaurant = {
    name: String(row.r_name),
    is_open: Boolean(row.r_is_open),
  };

  // M5 Code-enforced guardrails: closed restaurant, diet, allergens!
  const check = validateDishForUser(user, dish, restaurant);
  if (!check.ok) {
    throw new CommerceError(check.reason!, check.code!, 422, {
      dish_id: dish.id,
      dish_name: dish.name,
      restaurant_name: restaurant.name,
      user_diet: user.diet,
      user_allergens: user.allergens,
      dish_allergens: dish.allergens,
      dish_veg_type: dish.veg_type,
      dish_jain_friendly: dish.jain_friendly,
    });
  }

  const existing = db
    .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND dish_id = ?')
    .get(user.id, dish.id) as { quantity: number } | undefined;

  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND dish_id = ?').run(
      existing.quantity + qty,
      user.id,
      dish.id
    );
  } else {
    db.prepare(`
      INSERT INTO cart_items (user_id, dish_id, quantity, added_at)
      VALUES (?, ?, ?, ?)
    `).run(user.id, dish.id, qty, new Date().toISOString());
  }

  return viewCart(user);
}

export function updateCartItemQuantity(user: User, dishId: string, quantity: number): CartView {
  const db = getDb();
  const qty = Math.floor(Number(quantity));
  const canonicalId = dishId.trim().toUpperCase();

  if (qty <= 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND UPPER(dish_id) = ?').run(
      user.id,
      canonicalId
    );
    return viewCart(user);
  }

  if (qty > 50) {
    throw new CommerceError('Quantity cannot exceed 50.', 'INVALID_QUANTITY', 400);
  }

  const existing = db
    .prepare('SELECT dish_id FROM cart_items WHERE user_id = ? AND UPPER(dish_id) = ?')
    .get(user.id, canonicalId) as { dish_id: string } | undefined;

  if (!existing) {
    return addToCart(user, canonicalId, qty);
  }

  db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND dish_id = ?').run(
    qty,
    user.id,
    existing.dish_id
  );
  return viewCart(user);
}

export function clearCart(user: User): CartView {
  getDb().prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
  return viewCart(user);
}

export function previewOrder(
  user: User,
  options: { delivery_address?: string; fulfillment_mode?: 'delivery' | 'pickup' } = {}
): OrderPreview {
  const cart = viewCart(user);
  if (cart.items.length === 0) {
    throw new CommerceError('Your cart is empty. Add a dish before previewing an order.', 'EMPTY_CART', 400);
  }

  const db = getDb();
  // Re-validate every cart item at preview time (defense-in-depth if profile/restaurant status changed!)
  for (const item of cart.items) {
    const row = db
      .prepare(`
        SELECT d.*, r.name as r_name, r.is_open as r_is_open
        FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE d.id = ?
      `)
      .get(item.dish_id) as Record<string, unknown> | undefined;
    if (!row) {
      throw new CommerceError(`Dish ${item.dish_id} is no longer available.`, 'DISH_NOT_FOUND', 404);
    }
    const check = validateDishForUser(user, rowToDish(row), {
      name: String(row.r_name),
      is_open: Boolean(row.r_is_open),
    });
    if (!check.ok) {
      throw new CommerceError(check.reason!, check.code!, 422, { dish_id: item.dish_id });
    }
  }

  const fulfillment_mode = options.fulfillment_mode === 'pickup' ? 'pickup' : 'delivery';
  const delivery_address =
    fulfillment_mode === 'pickup'
      ? 'Store Pickup'
      : sanitizeDeliveryAddress(options.delivery_address || user.address);

  // If pickup, waive delivery fee
  const finalCart: CartView =
    fulfillment_mode === 'pickup'
      ? {
          ...cart,
          delivery_fee: 0,
          total: cart.subtotal + cart.taxes,
          over_budget: cart.subtotal + cart.taxes > user.budget,
          requires_high_value_confirm: isHighValueOrder(cart.subtotal + cart.taxes),
        }
      : cart;

  const confirmation_id = generateConfirmationId();
  const now = new Date();
  const expires_at = new Date(now.getTime() + config.confirmationTtlMs).toISOString();
  const cart_hash = computeCartHash(finalCart.items);

  db.prepare(`
    INSERT INTO order_confirmations (
      confirmation_id, user_id, cart_hash, total, delivery_address,
      fulfillment_mode, requires_high_value_confirm, expires_at, used, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    confirmation_id,
    user.id,
    cart_hash,
    finalCart.total,
    delivery_address,
    fulfillment_mode,
    finalCart.requires_high_value_confirm ? 1 : 0,
    expires_at,
    now.toISOString()
  );

  const high_value_warning = finalCart.requires_high_value_confirm
    ? `⚠️ High-value order (₹${finalCart.total} exceeds ₹${config.highValueThreshold}). Please explicitly confirm again before calling place_order with confirm_high_value: true.`
    : undefined;

  const budget_warning = finalCart.over_budget
    ? `Note: Order total ₹${finalCart.total} exceeds your default budget of ₹${user.budget}.`
    : undefined;

  return {
    confirmation_id,
    expires_at,
    cart: finalCart,
    delivery_address,
    fulfillment_mode,
    requires_high_value_confirm: finalCart.requires_high_value_confirm,
    high_value_threshold: config.highValueThreshold,
    high_value_warning,
    over_budget: finalCart.over_budget,
    budget_warning,
    message: high_value_warning
      ? `Order preview ready (${confirmation_id}). ${high_value_warning}`
      : `Order preview ready (${confirmation_id}). Total ₹${finalCart.total}. Ask the user to confirm before calling place_order.`,
  };
}

export function placeOrder(
  user: User,
  input: {
    confirmation_id?: string;
    payment_method?: string;
    confirm_high_value?: boolean;
  }
): Order {
  const order = placeOrderMulti(user, input).order;
  return order;
}

export function placeOrderMulti(
  user: User,
  input: {
    confirmation_id?: string;
    payment_method?: string;
    confirm_high_value?: boolean;
  }
): { order: Order; orders: Order[] } {
  const confirmationId = input.confirmation_id?.trim();
  if (!confirmationId) {
    throw new CommerceError(
      'place_order requires a valid confirmation_id obtained from preview_order.',
      'CONFIRMATION_REQUIRED',
      400
    );
  }

  const db = getDb();
  const conf = db
    .prepare('SELECT * FROM order_confirmations WHERE confirmation_id = ?')
    .get(confirmationId) as Record<string, unknown> | undefined;

  if (!conf) {
    throw new CommerceError(
      `Invalid confirmation_id "${confirmationId}". Call preview_order first to obtain a valid confirmation_id.`,
      'CONFIRMATION_INVALID',
      400
    );
  }

  if (String(conf.user_id) !== user.id) {
    throw new CommerceError(
      'This confirmation_id does not belong to the authenticated user.',
      'CONFIRMATION_FORBIDDEN',
      403
    );
  }

  if (Boolean(conf.used)) {
    throw new CommerceError(
      'This confirmation_id has already been used. Call preview_order to generate a fresh confirmation.',
      'CONFIRMATION_ALREADY_USED',
      409
    );
  }

  if (new Date(String(conf.expires_at)).getTime() < Date.now()) {
    throw new CommerceError(
      'This confirmation_id has expired. Call preview_order to generate a fresh confirmation.',
      'CONFIRMATION_EXPIRED',
      410
    );
  }

  const currentCart = viewCart(user);
  if (currentCart.items.length === 0) {
    throw new CommerceError('Your cart is empty.', 'EMPTY_CART', 400);
  }

  const currentHash = computeCartHash(currentCart.items);
  if (currentHash !== String(conf.cart_hash)) {
    throw new CommerceError(
      'Your cart changed after preview_order. Call preview_order again to get an updated confirmation_id.',
      'CART_CHANGED',
      409
    );
  }

  // Re-verify all guardrails (diet, allergens, closed restaurant) right before placing order!
  for (const item of currentCart.items) {
    const row = db
      .prepare(`
        SELECT d.*, r.name as r_name, r.is_open as r_is_open
        FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE d.id = ?
      `)
      .get(item.dish_id) as Record<string, unknown> | undefined;
    if (!row) {
      throw new CommerceError(`Dish ${item.dish_id} is no longer available.`, 'DISH_NOT_FOUND', 404);
    }
    const check = validateDishForUser(user, rowToDish(row), {
      name: String(row.r_name),
      is_open: Boolean(row.r_is_open),
    });
    if (!check.ok) {
      throw new CommerceError(check.reason!, check.code!, 422, { dish_id: item.dish_id });
    }
  }

  const requiresHighValue = Boolean(conf.requires_high_value_confirm);
  const confirmedTotal = Number(conf.total);
  if (requiresHighValue && !input.confirm_high_value) {
    throw new CommerceError(
      `High-value order guardrail: total ₹${confirmedTotal} exceeds ₹${config.highValueThreshold}. Ask the user to confirm again and pass confirm_high_value: true.`,
      'HIGH_VALUE_CONFIRMATION_REQUIRED',
      422,
      {
        total: confirmedTotal,
        threshold: config.highValueThreshold,
        confirmation_id: confirmationId,
      }
    );
  }

  // Normalize payment method cleanly (supports UPI, Card, Wallet, COD / Cash)
  const rawPay = (input.payment_method || 'UPI').trim();
  const normalizedPayment = /card|visa|master/i.test(rawPay)
    ? 'Card'
    : /wallet|twiggy/i.test(rawPay)
    ? 'Wallet'
    : /cod|cash/i.test(rawPay)
    ? 'COD'
    : 'UPI';

  const fulfillment_mode = String(conf.fulfillment_mode || 'delivery') as 'delivery' | 'pickup';
  const now = new Date().toISOString();

  // Split cart into separate per-restaurant deliveries, each with its own ETA and order lifecycle!
  const groups = currentCart.groups;
  const createdIds: string[] = [];

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('UPDATE order_confirmations SET used = 1 WHERE confirmation_id = ?').run(confirmationId);

    for (let idx = 0; idx < groups.length; idx++) {
      const g = groups[idx];
      const orderId = `ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const groupSubtotal = g.subtotal;
      const groupTaxes = Math.round(groupSubtotal * 0.05);
      // Apply delivery fee fairly per restaurant delivery (free above ₹499 or on pickup)
      const groupDeliveryFee =
        fulfillment_mode === 'pickup' ? 0 : groups.length === 1 ? currentCart.delivery_fee : groupSubtotal >= 499 ? 0 : 29;
      const groupTotal = groups.length === 1 ? confirmedTotal : groupSubtotal + groupTaxes + groupDeliveryFee;
      // Distinct delivery ETA per restaurant (prep + distance travel)
      const groupEta = g.eta_minutes + (groups.length > 1 ? idx * 3 : 0);

      const initialHistory = [
        {
          status: 'PLACED' as OrderStatus,
          timestamp: now,
          note:
            groups.length > 1
              ? `Delivery ${idx + 1} of ${groups.length} from ${g.restaurant_name} placed (${normalizedPayment}).`
              : `Order placed via ${normalizedPayment} and sent to ${g.restaurant_name}.`,
        },
      ];

      db.prepare(`
        INSERT INTO orders (
          id, user_id, confirmation_id, status, items_json,
          subtotal, delivery_fee, taxes, total, delivery_address,
          fulfillment_mode, eta_minutes, payment_method, status_history_json, created_at, updated_at
        ) VALUES (?, ?, ?, 'PLACED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        orderId,
        user.id,
        confirmationId,
        JSON.stringify(g.items),
        groupSubtotal,
        groupDeliveryFee,
        groupTaxes,
        groupTotal,
        String(conf.delivery_address),
        fulfillment_mode,
        groupEta,
        normalizedPayment,
        JSON.stringify(initialHistory),
        now,
        now
      );
      createdIds.push(orderId);
    }

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const createdOrders = createdIds.map((id) => getOrderById(user, id));
  createdOrders.forEach((o, i) => {
    orderSimulator.notifyOrderEvent(o);
    // Stagger simulator start slightly for multi-restaurant orders so deliveries visibly progress separately!
    const customInterval = config.orderSimIntervalMs + i * 2500;
    orderSimulator.start(o.id, customInterval);
  });

  return { order: createdOrders[0], orders: createdOrders };
}

export function getOrderById(user: User, orderId: string): Order {
  const row = getDb()
    .prepare('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)')
    .get(orderId.trim()) as Record<string, unknown> | undefined;

  if (!row) {
    throw new CommerceError(`Order "${orderId}" not found.`, 'ORDER_NOT_FOUND', 404);
  }
  if (String(row.user_id) !== user.id) {
    throw new CommerceError('You do not have access to this order.', 'ORDER_FORBIDDEN', 403);
  }
  return rowToOrder(row);
}

export function getUserOrders(user: User): Order[] {
  const rows = getDb()
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(user.id) as Record<string, unknown>[];
  return rows.map(rowToOrder);
}

export function cancelOrder(user: User, orderId: string, reason?: string): Order {
  const order = getOrderById(user, orderId);
  if (order.status === 'DELIVERED') {
    throw new CommerceError('Delivered orders cannot be cancelled.', 'CANNOT_CANCEL_DELIVERED', 400);
  }
  if (order.status === 'CANCELLED') {
    throw new CommerceError('Order is already cancelled.', 'ALREADY_CANCELLED', 400);
  }
  if (order.status === 'OUT_FOR_DELIVERY') {
    throw new CommerceError(
      'Order is already out for delivery and cannot be cancelled now.',
      'CANNOT_CANCEL_IN_TRANSIT',
      400
    );
  }

  const now = new Date().toISOString();
  const nextHistory = [
    ...order.status_history,
    { status: 'CANCELLED' as OrderStatus, timestamp: now, note: reason || 'Cancelled by user.' },
  ];

  getDb()
    .prepare(`UPDATE orders SET status = 'CANCELLED', status_history_json = ?, updated_at = ? WHERE id = ?`)
    .run(JSON.stringify(nextHistory), now, order.id);

  orderSimulator.stop(order.id);
  const updated = getOrderById(user, order.id);
  orderSimulator.notifyOrderEvent(updated);
  return updated;
}

/**
 * G2: Preference memory — derive user's usual restaurant / dishes from past orders.
 */
export function getUserPreferenceMemory(user: User): {
  favorite_restaurant?: { id: string; name: string; orders: number };
  usual_dish?: { id: string; name: string; restaurant_id: string; restaurant_name: string; price: number };
  total_orders: number;
} {
  const orders = getUserOrders(user).filter((o) => o.status !== 'CANCELLED');
  if (orders.length === 0) return { total_orders: 0 };

  const restCounts = new Map<string, { id: string; name: string; orders: number }>();
  const dishCounts = new Map<
    string,
    { id: string; name: string; restaurant_id: string; restaurant_name: string; price: number; count: number }
  >();

  for (const o of orders) {
    const seenRest = new Set<string>();
    for (const item of o.items) {
      if (!seenRest.has(item.restaurant_id)) {
        seenRest.add(item.restaurant_id);
        const cur = restCounts.get(item.restaurant_id) || {
          id: item.restaurant_id,
          name: item.restaurant_name,
          orders: 0,
        };
        cur.orders += 1;
        restCounts.set(item.restaurant_id, cur);
      }
      const dCur = dishCounts.get(item.dish_id) || {
        id: item.dish_id,
        name: item.name,
        restaurant_id: item.restaurant_id,
        restaurant_name: item.restaurant_name,
        price: item.unit_price,
        count: 0,
      };
      dCur.count += item.quantity;
      dishCounts.set(item.dish_id, dCur);
    }
  }

  const favRest = Array.from(restCounts.values()).sort((a, b) => b.orders - a.orders)[0];
  const usual = Array.from(dishCounts.values()).sort((a, b) => b.count - a.count)[0];

  return {
    favorite_restaurant: favRest,
    usual_dish: usual
      ? {
          id: usual.id,
          name: usual.name,
          restaurant_id: usual.restaurant_id,
          restaurant_name: usual.restaurant_name,
          price: usual.price,
        }
      : undefined,
    total_orders: orders.length,
  };
}
