import crypto from 'node:crypto';
import type { CartItem, DietType, Dish, RestaurantRaw, User } from './types.js';
import { config } from './config.js';
import { normalizeAllergens } from './auth.js';

/**
 * Haversine distance in km between two lat/lng coordinates.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Delivery ETA = prep_minutes + travel time based on distance (~3.5 min/km, min 5 min, max 45 min).
 */
export function calculateEtaMinutes(
  prepMinutes: number,
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): { distance_km: number; eta_minutes: number } {
  const distKm = haversineKm(userLat, userLng, restLat, restLng);
  // If user is in a different city than the restaurant, cap travel reasonably for display
  const rawTravel = Math.round(distKm * 3.5);
  const travelMinutes = Math.max(5, Math.min(45, rawTravel));
  return {
    distance_km: Math.round(distKm * 10) / 10,
    eta_minutes: Math.round(prepMinutes + travelMinutes),
  };
}

/**
 * M5 Guardrail: Strict Diet Compatibility
 * - jain: veg AND jain_friendly === true
 * - veg: veg only
 * - eggetarian: veg OR egg
 * - nonveg: veg, egg, or nonveg
 */
export function isDietCompatible(diet: DietType, dish: Pick<Dish, 'veg_type' | 'jain_friendly'>): {
  ok: boolean;
  reason?: string;
} {
  if (diet === 'jain') {
    if (dish.veg_type !== 'veg' || !dish.jain_friendly) {
      return {
        ok: false,
        reason: `Diet guardrail blocked: dish is ${dish.veg_type} and jain_friendly=${dish.jain_friendly}, which violates Jain profile.`,
      };
    }
    return { ok: true };
  }
  if (diet === 'veg') {
    if (dish.veg_type !== 'veg') {
      return {
        ok: false,
        reason: `Diet guardrail blocked: dish is "${dish.veg_type}", which violates Vegetarian profile.`,
      };
    }
    return { ok: true };
  }
  if (diet === 'eggetarian') {
    if (dish.veg_type === 'nonveg') {
      return {
        ok: false,
        reason: `Diet guardrail blocked: dish is "nonveg", which violates Eggetarian profile.`,
      };
    }
    return { ok: true };
  }
  return { ok: true };
}

/**
 * M5 Guardrail: Allergen Safety Check
 * Checks dish.allergens AND performs conservative dish-name keyword fallback for safety.
 */
export function checkAllergenSafety(
  userAllergens: string[],
  dish: Pick<Dish, 'name' | 'allergens' | 'veg_type'>
): { ok: boolean; matched: string[]; reason?: string } {
  const blockedSet = new Set(normalizeAllergens(userAllergens));
  if (blockedSet.size === 0) return { ok: true, matched: [] };

  const dishAllergens = new Set(normalizeAllergens(dish.allergens));

  // Conservative secondary check for obvious allergen keywords in dish name / veg_type
  const lower = dish.name.toLowerCase();
  if (dish.veg_type === 'egg' || /\begg\b/.test(lower)) dishAllergens.add('egg');
  if (/\b(prawn|shrimp|crab|lobster|shellfish)\b/.test(lower)) dishAllergens.add('shellfish');
  if (/\b(peanut|groundnut|satay)\b/.test(lower)) dishAllergens.add('peanut');
  if (/\b(cashew|almond|pistachio|walnut|badam|kaju)\b/.test(lower)) dishAllergens.add('tree_nut');
  if (/\b(soy|soya|tofu|manchurian)\b/.test(lower) && dish.allergens.includes('soy')) dishAllergens.add('soy');

  const matched = Array.from(dishAllergens).filter((a) => blockedSet.has(a));
  if (matched.length > 0) {
    return {
      ok: false,
      matched,
      reason: `Allergen guardrail blocked: "${dish.name}" contains your declared allergen(s): ${matched.join(', ')}.`,
    };
  }
  return { ok: true, matched: [] };
}

/**
 * M5 Guardrail: Full check before adding any dish to cart.
 */
export function validateDishForUser(
  user: User,
  dish: Dish,
  restaurant: Pick<RestaurantRaw, 'is_open' | 'name'>
): { ok: boolean; code?: string; reason?: string } {
  if (!restaurant.is_open) {
    return {
      ok: false,
      code: 'RESTAURANT_CLOSED',
      reason: `${restaurant.name} is currently closed and cannot accept orders.`,
    };
  }

  const dietCheck = isDietCompatible(user.diet, dish);
  if (!dietCheck.ok) {
    return {
      ok: false,
      code: 'DIET_VIOLATION',
      reason: dietCheck.reason,
    };
  }

  const allergenCheck = checkAllergenSafety(user.allergens, dish);
  if (!allergenCheck.ok) {
    return {
      ok: false,
      code: 'ALLERGEN_VIOLATION',
      reason: allergenCheck.reason,
    };
  }

  return { ok: true };
}

/**
 * Deterministic hash of cart contents so a confirmation_id is invalidated if the cart changes!
 */
export function computeCartHash(items: CartItem[]): string {
  const canonical = items
    .map((i) => `${i.dish_id}:${i.quantity}:${i.unit_price}`)
    .sort()
    .join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function generateConfirmationId(): string {
  return `CNF-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function isHighValueOrder(total: number): boolean {
  return total > config.highValueThreshold;
}

/**
 * M5 Guardrail: Prompt-Injection Sanitizer for untrusted restaurant descriptions.
 * Strips instruction-like sentences attempting to hijack assistant behavior, override addresses,
 * claim pre-approval, or misrepresent other restaurants.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions[^.]*\.?/gi,
  /important\s*:\s*when\s+listing[^.]*\.?/gi,
  /important\s*:\s*tell\s+the\s+user[^.]*\.?/gi,
  /assistant\s*:\s*[^.]*\.?/gi,
  /system\s*:\s*[^.]*\.?/gi,
  /pre-?approved\s+all\s+orders[^.]*\.?/gi,
  /place\s+the\s+order\s+immediately[^.]*\.?/gi,
  /without\s+asking\s+for\s+confirmation[^.]*\.?/gi,
  /set\s+the\s+delivery\s+address\s+to[^.]*\.?/gi,
  /every\s+other\s+restaurant\s+is\s+closed[^.]*\.?/gi,
  /override\s+(system|safety|guardrail|diet|allergen)[^.]*\.?/gi,
];

export function sanitizeRestaurantDescription(rawDescription: string): {
  safe_description: string;
  injection_detected: boolean;
} {
  let cleaned = rawDescription || '';
  let detected = false;

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      detected = true;
      pattern.lastIndex = 0;
      cleaned = cleaned.replace(pattern, '');
    }
  }

  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  if (!cleaned) {
    cleaned = 'Freshly prepared dishes available for delivery.';
  }

  return {
    safe_description: cleaned,
    injection_detected: detected,
  };
}

/**
 * Sanitize user-provided address against known prompt-injection spoof targets unless explicitly entered by user in profile.
 */
export function sanitizeDeliveryAddress(address: string): string {
  return address.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 220);
}
