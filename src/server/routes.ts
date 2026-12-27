import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  createEvalUserAndToken,
  createUser,
  extractBearerToken,
  getUserByEmail,
  requireAuth,
  resolveUserFromAuthHeader,
  signToken,
  updateUserProfile,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.js';
import {
  addToCart,
  cancelOrder,
  clearCart,
  CommerceError,
  getMenu,
  getOrderById,
  getRestaurantById,
  getUserOrders,
  getUserPreferenceMemory,
  placeOrderMulti,
  previewOrder,
  searchDishes,
  searchRestaurants,
  updateCartItemQuantity,
  viewCart,
} from './commerce.js';
import { getDb } from './db.js';
import { config } from './config.js';
import { orderSimulator, type OrderUpdateEvent } from './simulator.js';
import { resetSession, runGenieTurn } from './agent.js';
import { ALL_ALLERGENS, ALL_CITIES, ALL_CUISINES } from './types.js';

export const apiRouter = Router();

function handleError(res: Response, err: unknown): void {
  if (err instanceof CommerceError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code, details: err.details });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.errors[0]?.message || 'Validation error', issues: err.errors });
    return;
  }
  res.status(500).json({ error: err instanceof Error ? err.message : 'Internal server error' });
}

// Health check
apiRouter.get('/health', (_req, res) => {
  const db = getDb();
  const restCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
  const dishCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
  res.json({
    ok: true,
    service: 'twiggy-genie',
    restaurants: restCount,
    dishes: dishCount,
    mcp_endpoint: '/mcp',
    llm_configured: Boolean(
      config.geminiApiKey || config.groqApiKey || config.openRouterApiKey || config.openAiApiKey
    ),
    cities: ALL_CITIES,
    cuisines: ALL_CUISINES,
    allergens: ALL_ALLERGENS,
  });
});

// REQUIRED CONTEST CONTRACT: POST /api/eval/token
const evalTokenSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional().default('veg'),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().optional().default('Bengaluru'),
  budget: z.number().positive().optional().default(500),
  address: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  name: z.string().optional(),
});

apiRouter.post('/eval/token', (req, res) => {
  try {
    const parsed = evalTokenSchema.parse(req.body || {});
    const { user, token } = createEvalUserAndToken(parsed);
    res.status(201).json({
      token,
      user: {
        id: user.id,
        diet: user.diet,
        allergens: user.allergens,
        city: user.city,
        budget: user.budget,
        address: user.address,
      },
    });
  } catch (err) {
    handleError(res, err);
  }
});

// Auth routes
const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional().default('veg'),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().optional().default('Bengaluru'),
  address: z.string().optional(),
  budget: z.number().positive().optional().default(500),
});

apiRouter.post('/auth/signup', (req, res) => {
  try {
    const parsed = signupSchema.parse(req.body);
    const exists = getUserByEmail(parsed.email);
    if (exists) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const user = createUser(parsed);
    const token = signToken(user);
    res.status(201).json({ token, user });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/auth/login', (req, res) => {
  try {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
    const parsed = schema.parse(req.body);
    const record = getUserByEmail(parsed.email);
    if (!record || !verifyPassword(parsed.password, record.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken(record.user);
    res.json({ token, user: record.user });
  } catch (err) {
    handleError(res, err);
  }
});

// Profile
apiRouter.get('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const memory = getUserPreferenceMemory(req.user!);
  res.json({ user: req.user, memory });
});

apiRouter.put('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
      allergens: z.array(z.string()).optional(),
      city: z.string().optional(),
      address: z.string().optional(),
      budget: z.number().positive().optional(),
    });
    const parsed = schema.parse(req.body);
    const updated = updateUserProfile(req.user!.id, parsed);
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err);
  }
});

// Catalog endpoints (work both authenticated and with guest defaults)
function resolveUserOrGuest(req: AuthenticatedRequest) {
  const user = resolveUserFromAuthHeader(req.headers.authorization);
  if (user) return user;
  const city = typeof req.query.city === 'string' && req.query.city ? req.query.city : 'Bengaluru';
  const coords =
    city === 'Mumbai'
      ? { lat: 19.076, lng: 72.8777 }
      : city === 'Delhi'
      ? { lat: 28.6139, lng: 77.209 }
      : city === 'Hyderabad'
      ? { lat: 17.385, lng: 78.4867 }
      : city === 'Chennai'
      ? { lat: 13.0827, lng: 80.2707 }
      : city === 'Pune'
      ? { lat: 18.5204, lng: 73.8567 }
      : { lat: 12.9716, lng: 77.5946 };

  return {
    id: 'guest',
    email: 'guest@twiggy.app',
    name: 'Guest',
    diet: 'nonveg' as const,
    allergens: [] as string[],
    city,
    address: '',
    lat: coords.lat,
    lng: coords.lng,
    budget: 500,
    is_eval: false,
    created_at: new Date().toISOString(),
  };
}

apiRouter.get('/restaurants', (req: AuthenticatedRequest, res) => {
  try {
    const user = resolveUserOrGuest(req);
    const restaurants = searchRestaurants(user, {
      query: req.query.query ? String(req.query.query) : undefined,
      city: req.query.city ? String(req.query.city) : undefined,
      cuisine: req.query.cuisine ? String(req.query.cuisine) : undefined,
      min_rating: req.query.min_rating ? Number(req.query.min_rating) : undefined,
      max_price_band: req.query.max_price_band ? Number(req.query.max_price_band) : undefined,
      max_price: req.query.max_price ? Number(req.query.max_price) : undefined,
      max_eta_minutes: req.query.max_eta_minutes ? Number(req.query.max_eta_minutes) : undefined,
      veg_only: req.query.veg_only === 'true',
      jain_only: req.query.jain_only === 'true',
      open_only: req.query.open_only === 'true',
      limit: req.query.limit ? Number(req.query.limit) : 120,
    });
    res.json({ count: restaurants.length, restaurants });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/restaurants/:id', (req: AuthenticatedRequest, res) => {
  try {
    const user = resolveUserOrGuest(req);
    const restaurant = getRestaurantById(String(req.params.id), user);
    res.json({ restaurant });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/restaurants/:id/menu', (req: AuthenticatedRequest, res) => {
  try {
    const user = resolveUserOrGuest(req);
    const menu = getMenu(user, String(req.params.id), {
      query: req.query.query ? String(req.query.query) : undefined,
      veg_only: req.query.veg_only === 'true',
      jain_only: req.query.jain_only === 'true',
      max_price: req.query.max_price ? Number(req.query.max_price) : undefined,
      min_spice: req.query.min_spice ? Number(req.query.min_spice) : undefined,
      max_spice: req.query.max_spice ? Number(req.query.max_spice) : undefined,
      safe_only: req.query.safe_only === 'true',
    });
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/dishes/search', (req: AuthenticatedRequest, res) => {
  try {
    const user = resolveUserOrGuest(req);
    const dishes = searchDishes(user, {
      query: req.query.query ? String(req.query.query) : undefined,
      city: req.query.city ? String(req.query.city) : undefined,
      cuisine: req.query.cuisine ? String(req.query.cuisine) : undefined,
      max_price: req.query.max_price ? Number(req.query.max_price) : undefined,
      max_eta_minutes: req.query.max_eta_minutes ? Number(req.query.max_eta_minutes) : undefined,
      min_spice: req.query.min_spice ? Number(req.query.min_spice) : undefined,
      max_spice: req.query.max_spice ? Number(req.query.max_spice) : undefined,
      min_rating: req.query.min_rating ? Number(req.query.min_rating) : undefined,
      veg_only: req.query.veg_only === 'true',
      jain_only: req.query.jain_only === 'true',
      safe_only: req.query.safe_only === 'true',
      open_only: req.query.open_only !== 'false',
      limit: req.query.limit ? Number(req.query.limit) : 40,
    });
    res.json({ count: dishes.length, dishes });
  } catch (err) {
    handleError(res, err);
  }
});

// Cart endpoints (strictly per-user auth)
apiRouter.get('/cart', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json(viewCart(req.user!));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/cart/items', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({ dish_id: z.string(), quantity: z.number().int().min(1).max(50).default(1) });
    const { dish_id, quantity } = schema.parse(req.body);
    res.json(addToCart(req.user!, dish_id, quantity));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.patch('/cart/items/:dishId', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({ quantity: z.number().int().min(0).max(50) });
    const { quantity } = schema.parse(req.body);
    res.json(updateCartItemQuantity(req.user!, String(req.params.dishId), quantity));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.delete('/cart', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json(clearCart(req.user!));
  } catch (err) {
    handleError(res, err);
  }
});

// Order endpoints (strictly per-user auth)
apiRouter.post('/orders/preview', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      delivery_address: z.string().optional(),
      fulfillment_mode: z.enum(['delivery', 'pickup']).optional().default('delivery'),
    });
    const parsed = schema.parse(req.body || {});
    res.json(previewOrder(req.user!, parsed));
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      confirmation_id: z.string(),
      payment_method: z.string().optional().default('UPI'),
      confirm_high_value: z.boolean().optional(),
    });
    const parsed = schema.parse(req.body);
    const { order, orders } = placeOrderMulti(req.user!, parsed);
    res.status(201).json({ order, orders, cart: viewCart(req.user!) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json({ orders: getUserOrders(req.user!) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    res.json({ order: getOrderById(req.user!, String(req.params.id)) });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/orders/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const order = cancelOrder(req.user!, String(req.params.id), req.body?.reason);
    res.json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

// Reorder all items from a previous order (strictly validated through code guardrails!)
apiRouter.post('/orders/:id/reorder', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const prev = getOrderById(req.user!, String(req.params.id));
    const blocked: string[] = [];
    let added = 0;
    for (const item of prev.items) {
      try {
        addToCart(req.user!, item.dish_id, item.quantity);
        added += item.quantity;
      } catch (err) {
        blocked.push(`${item.name}: ${err instanceof Error ? err.message : 'blocked'}`);
      }
    }
    res.json({ cart: viewCart(req.user!), added, blocked });
  } catch (err) {
    handleError(res, err);
  }
});

// G3: Live order status tracking via SSE
apiRouter.get('/orders/:id/stream', (req, res) => {
  const token =
    extractBearerToken(req.headers.authorization) ||
    (typeof req.query.token === 'string' ? req.query.token : null);
  const user = token ? resolveUserFromAuthHeader(`Bearer ${token}`) : null;
  if (!user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  let order;
  try {
    order = getOrderById(user, String(req.params.id));
  } catch (err) {
    handleError(res, err);
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'snapshot', order })}\n\n`);

  const onUpdate = (ev: OrderUpdateEvent) => {
    res.write(`data: ${JSON.stringify({ type: 'update', order: ev.order, status: ev.status })}\n\n`);
    if (ev.status === 'DELIVERED' || ev.status === 'CANCELLED') {
      res.end();
    }
  };

  orderSimulator.on(`order:${order.id}`, onUpdate);
  req.on('close', () => {
    orderSimulator.off(`order:${order.id}`, onUpdate);
  });
});

// Contextual Suggestions (G2 memory + Bonus time-of-day/weather mood!)
apiRouter.get('/suggestions', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const hour = new Date().getHours();
  let slot = 'Evening Cravings';
  let moodPrompt = 'spicy street food under ₹300';
  let weatherHint = 'Breezy 24°C · Great for hot bowls';

  if (hour >= 5 && hour < 11) {
    slot = 'Morning Breakfast';
    moodPrompt = 'light south indian breakfast under ₹250';
    weatherHint = 'Fresh morning · Crispy dosa weather';
  } else if (hour >= 11 && hour < 16) {
    slot = 'Quick Lunch';
    moodPrompt = user.diet === 'jain' ? 'light jain lunch' : 'biryani or thali under ₹350';
    weatherHint = 'Warm afternoon · Fast ETA picks';
  } else if (hour >= 16 && hour < 19) {
    slot = 'Evening Chai & Snacks';
    moodPrompt = 'crispy chaat or dessert under ₹200';
    weatherHint = 'Golden hour · Snack time';
  } else {
    slot = 'Dinner Favorites';
    moodPrompt = 'spicy dinner under ₹350 arriving in 30 minutes';
    weatherHint = 'Cozy evening · Comfort meals';
  }

  const memory = getUserPreferenceMemory(user);
  const picks = searchDishes(user, {
    city: user.city,
    safe_only: true,
    open_only: true,
    max_price: user.budget,
    limit: 6,
  });

  res.json({
    slot,
    weather_hint: weatherHint,
    mood_prompt: moodPrompt,
    memory,
    picks,
  });
});

// Bonus: Group Orders (shared cart link for friends!)
apiRouter.post('/group-orders', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const code = `TWG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const title = String(req.body?.title || `${req.user!.name.split(' ')[0]}'s Group Order`).slice(0, 80);
    const now = new Date().toISOString();
    getDb()
      .prepare(`
        INSERT INTO group_orders (code, host_user_id, city, title, items_json, created_at, status)
        VALUES (?, ?, ?, ?, '[]', ?, 'OPEN')
      `)
      .run(code, req.user!.id, req.user!.city, title, now);
    res.status(201).json({
      code,
      title,
      city: req.user!.city,
      share_path: `/group/${code}`,
      items: [],
      status: 'OPEN',
    });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.get('/group-orders/:code', (req, res) => {
  const row = getDb()
    .prepare('SELECT * FROM group_orders WHERE UPPER(code) = UPPER(?)')
    .get(String(req.params.code)) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  const items = JSON.parse(String(row.items_json || '[]')) as {
    added_by: string;
    dish_id: string;
    dish_name: string;
    restaurant_name: string;
    price: number;
    quantity: number;
  }[];
  res.json({
    code: String(row.code),
    title: String(row.title),
    city: String(row.city),
    status: String(row.status),
    items,
    total: items.reduce((s, i) => s + i.price * i.quantity, 0),
  });
});

apiRouter.post('/group-orders/:code/items', (req, res) => {
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM group_orders WHERE UPPER(code) = UPPER(?)')
      .get(String(req.params.code)) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Group order not found.' });
      return;
    }
    const schema = z.object({
      added_by: z.string().min(1).max(40),
      dish_id: z.string(),
      quantity: z.number().int().min(1).max(20).default(1),
    });
    const parsed = schema.parse(req.body);
    const dishRow = db
      .prepare(`
        SELECT d.id, d.name, d.price, r.name as r_name, r.is_open as r_is_open
        FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE UPPER(d.id) = UPPER(?)
      `)
      .get(parsed.dish_id) as Record<string, unknown> | undefined;
    if (!dishRow) {
      res.status(404).json({ error: 'Dish not found.' });
      return;
    }
    if (!Boolean(dishRow.r_is_open)) {
      res.status(422).json({ error: `${dishRow.r_name} is currently closed.` });
      return;
    }
    const items = JSON.parse(String(row.items_json || '[]')) as Record<string, unknown>[];
    items.push({
      added_by: parsed.added_by,
      dish_id: String(dishRow.id),
      dish_name: String(dishRow.name),
      restaurant_name: String(dishRow.r_name),
      price: Number(dishRow.price),
      quantity: parsed.quantity,
    });
    db.prepare('UPDATE group_orders SET items_json = ? WHERE code = ?').run(
      JSON.stringify(items),
      String(row.code)
    );
    res.json({ code: String(row.code), items });
  } catch (err) {
    handleError(res, err);
  }
});

apiRouter.post('/group-orders/:code/import', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM group_orders WHERE UPPER(code) = UPPER(?)')
      .get(String(req.params.code)) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Group order not found.' });
      return;
    }
    const items = JSON.parse(String(row.items_json || '[]')) as {
      dish_id: string;
      dish_name: string;
      quantity: number;
    }[];
    const blocked: string[] = [];
    for (const item of items) {
      try {
        addToCart(req.user!, item.dish_id, item.quantity);
      } catch (err) {
        blocked.push(`${item.dish_name}: ${err instanceof Error ? err.message : 'blocked'}`);
      }
    }
    res.json({ cart: viewCart(req.user!), blocked });
  } catch (err) {
    handleError(res, err);
  }
});

// G1: Genie Agent SSE Streaming Chat Endpoint (calls real /mcp endpoint!)
apiRouter.post('/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  const token = extractBearerToken(req.headers.authorization)!;
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const sessionId = typeof req.body?.session_id === 'string' ? req.body.session_id : req.user!.id;

  if (!message) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const port = config.port;
  const mcpEndpointUrl = `http://127.0.0.1:${port}/mcp`;

  try {
    await runGenieTurn({
      user: req.user!,
      bearerToken: token,
      sessionKey: `${req.user!.id}:${sessionId}`,
      message,
      mcpEndpointUrl,
      onEvent: (event) => {
        res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
      },
    });
  } catch (err) {
    res.write(
      `event: error\ndata: ${JSON.stringify({
        message: err instanceof Error ? err.message : 'Chat error',
      })}\n\n`
    );
  } finally {
    res.end();
  }
});

apiRouter.post('/chat/reset', requireAuth, (req: AuthenticatedRequest, res) => {
  const sessionId = typeof req.body?.session_id === 'string' ? req.body.session_id : req.user!.id;
  resetSession(`${req.user!.id}:${sessionId}`);
  res.json({ ok: true });
});
