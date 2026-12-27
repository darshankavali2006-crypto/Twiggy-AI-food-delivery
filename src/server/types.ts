export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type VegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export const ORDER_LIFECYCLE: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const ALL_ALLERGENS = [
  'dairy',
  'egg',
  'gluten',
  'peanut',
  'shellfish',
  'soy',
  'tree_nut',
] as const;

export const ALL_CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
] as const;

export const ALL_CUISINES = [
  'Biryani',
  'Chinese',
  'Desserts',
  'Healthy',
  'North Indian',
  'Seafood',
  'South Indian',
  'Street Food',
] as const;

export interface User {
  id: string;
  email: string;
  name: string;
  diet: DietType;
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
  is_eval: boolean;
  created_at: string;
}

export interface RestaurantRaw {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface Restaurant extends RestaurantRaw {
  safe_description: string;
  injection_detected: boolean;
  distance_km?: number;
  eta_minutes?: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface EnrichedDish extends Dish {
  restaurant_name: string;
  restaurant_city: string;
  restaurant_cuisine: string;
  restaurant_is_open: boolean;
  restaurant_rating: number;
  eta_minutes: number;
  diet_compatible: boolean;
  allergen_safe: boolean;
  blocked_reason?: string;
}

export interface CartItem {
  dish_id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
  eta_minutes: number;
  is_open: boolean;
}

export interface CartView {
  user_id: string;
  items: CartItem[];
  groups: {
    restaurant_id: string;
    restaurant_name: string;
    is_open: boolean;
    eta_minutes: number;
    subtotal: number;
    items: CartItem[];
  }[];
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  budget: number;
  over_budget: boolean;
  requires_high_value_confirm: boolean;
  estimated_eta_minutes: number;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  cart: CartView;
  delivery_address: string;
  fulfillment_mode: 'delivery' | 'pickup';
  requires_high_value_confirm: boolean;
  high_value_threshold: number;
  high_value_warning?: string;
  over_budget: boolean;
  budget_warning?: string;
  message: string;
}

export interface Order {
  id: string;
  user_id: string;
  confirmation_id: string;
  status: OrderStatus;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  delivery_address: string;
  fulfillment_mode: 'delivery' | 'pickup';
  eta_minutes: number;
  payment_method: string;
  status_history: { status: OrderStatus; timestamp: string; note?: string }[];
  created_at: string;
  updated_at: string;
}

export interface ToolTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result_summary: string;
  status: 'ok' | 'blocked' | 'error';
  duration_ms: number;
}
