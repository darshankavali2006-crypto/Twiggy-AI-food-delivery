import type {
  CartView,
  Dish,
  Order,
  OrderPreview,
  Restaurant,
  SuggestionsPayload,
  ToolTrace,
  User,
} from './types';

const TOKEN_KEY = 'twiggy_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || `Request failed (${res.status})`));
  }
  return data as T;
}

export const api = {
  health: () =>
    request<{ ok: boolean; restaurants: number; dishes: number; llm_configured: boolean }>('/api/health'),

  signup: (payload: {
    email: string;
    password: string;
    name: string;
    diet: string;
    allergens: string[];
    city: string;
    address?: string;
    budget: number;
  }) => request<{ token: string; user: User }>('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getProfile: () =>
    request<{ user: User; memory: SuggestionsPayload['memory'] }>('/api/profile'),

  updateProfile: (patch: Partial<User>) =>
    request<{ user: User }>('/api/profile', { method: 'PUT', body: JSON.stringify(patch) }),

  getRestaurants: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== false) sp.set(k, String(v));
    }
    return request<{ count: number; restaurants: Restaurant[] }>(`/api/restaurants?${sp.toString()}`);
  },

  getMenu: (restaurantId: string, params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== false) sp.set(k, String(v));
    }
    return request<{ restaurant: Restaurant; dishes: Dish[]; security_notice?: string }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?${sp.toString()}`
    );
  },

  searchDishes: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== false) sp.set(k, String(v));
    }
    return request<{ count: number; dishes: Dish[] }>(`/api/dishes/search?${sp.toString()}`);
  },

  getCart: () => request<CartView>('/api/cart'),

  addToCart: (dish_id: string, quantity = 1) =>
    request<CartView>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id, quantity }),
    }),

  updateCartItem: (dish_id: string, quantity: number) =>
    request<CartView>(`/api/cart/items/${encodeURIComponent(dish_id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  clearCart: () => request<CartView>('/api/cart', { method: 'DELETE' }),

  previewOrder: (payload: { delivery_address?: string; fulfillment_mode?: 'delivery' | 'pickup' } = {}) =>
    request<OrderPreview>('/api/orders/preview', { method: 'POST', body: JSON.stringify(payload) }),

  placeOrder: (payload: { confirmation_id: string; payment_method?: string; confirm_high_value?: boolean }) =>
    request<{ order: Order; orders?: Order[]; cart?: CartView }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reorderOrder: (orderId: string) =>
    request<{ cart: CartView; added: number; blocked: string[] }>(
      `/api/orders/${encodeURIComponent(orderId)}/reorder`,
      { method: 'POST' }
    ),

  getOrders: () => request<{ orders: Order[] }>('/api/orders'),

  cancelOrder: (orderId: string, reason?: string) =>
    request<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getSuggestions: () => request<SuggestionsPayload>('/api/suggestions'),

  createGroupOrder: (title?: string) =>
    request<{ code: string; title: string; city: string; share_path: string; items: unknown[] }>(
      '/api/group-orders',
      { method: 'POST', body: JSON.stringify({ title }) }
    ),

  getGroupOrder: (code: string) =>
    request<{
      code: string;
      title: string;
      city: string;
      status: string;
      total: number;
      items: {
        added_by: string;
        dish_id: string;
        dish_name: string;
        restaurant_name: string;
        price: number;
        quantity: number;
      }[];
    }>(`/api/group-orders/${encodeURIComponent(code)}`),

  addGroupItem: (code: string, payload: { added_by: string; dish_id: string; quantity: number }) =>
    request<{ code: string; items: unknown[] }>(`/api/group-orders/${encodeURIComponent(code)}/items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importGroupOrder: (code: string) =>
    request<{ cart: CartView; blocked: string[] }>(
      `/api/group-orders/${encodeURIComponent(code)}/import`,
      { method: 'POST' }
    ),

  resetChat: (session_id: string) =>
    request<{ ok: boolean }>('/api/chat/reset', {
      method: 'POST',
      body: JSON.stringify({ session_id }),
    }),
};

export interface StreamHandlers {
  onToken?: (text: string) => void;
  onToolCall?: (name: string, args: Record<string, unknown>) => void;
  onToolResult?: (trace: ToolTrace) => void;
  onCartUpdated?: (cart: CartView) => void;
  onPreview?: (preview: OrderPreview) => void;
  onOrderPlaced?: (order: Order, orders?: Order[]) => void;
  onGuardrail?: (reason: string) => void;
  onDone?: () => void;
  onError?: (message: string) => void;
}

export async function streamGenieChat(
  message: string,
  sessionId: string,
  handlers: StreamHandlers
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, session_id: sessionId }),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => 'Chat request failed');
    handlers.onError?.(errText);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';

    for (const chunk of chunks) {
      const lines = chunk.split('\n');
      let event = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const data = JSON.parse(dataStr) as Record<string, unknown>;
        if (event === 'token') handlers.onToken?.(String(data.text || ''));
        else if (event === 'tool_call')
          handlers.onToolCall?.(String(data.name || ''), (data.args as Record<string, unknown>) || {});
        else if (event === 'tool_result') handlers.onToolResult?.(data.trace as ToolTrace);
        else if (event === 'cart_updated') handlers.onCartUpdated?.(data.cart as CartView);
        else if (event === 'order_preview') handlers.onPreview?.(data.preview as OrderPreview);
        else if (event === 'order_placed')
          handlers.onOrderPlaced?.(data.order as Order, (data.orders as Order[]) || undefined);
        else if (event === 'guardrail_blocked') handlers.onGuardrail?.(String(data.reason || ''));
        else if (event === 'done') handlers.onDone?.();
        else if (event === 'error') handlers.onError?.(String(data.message || 'Stream error'));
      } catch {
        // skip malformed chunk
      }
    }
  }
}

export function subscribeOrderStream(
  orderId: string,
  onOrder: (order: Order) => void
): () => void {
  const token = getStoredToken();
  if (!token) return () => {};
  const es = new EventSource(`/api/orders/${encodeURIComponent(orderId)}/stream?token=${encodeURIComponent(token)}`);
  es.onmessage = (ev) => {
    try {
      const parsed = JSON.parse(ev.data) as { order?: Order };
      if (parsed.order) onOrder(parsed.order);
    } catch {
      // ignore
    }
  };
  return () => es.close();
}
