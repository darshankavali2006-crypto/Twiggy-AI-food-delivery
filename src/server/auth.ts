import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { config, CITY_COORDS } from './config.js';
import { getDb } from './db.js';
import { hashPassword } from './seed.js';
import type { DietType, User } from './types.js';

interface TokenPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signToken(user: Pick<User, 'id' | 'email'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({ sub: user.id, email: user.email, iat: now, exp: now + ttlSeconds })
  );
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', config.jwtSecret).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', config.jwtSecret).update(`${header}.${payload}`).digest()
    );
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(base64UrlDecode(payload).toString('utf-8')) as TokenPayload;
    if (!decoded.sub || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    diet: normalizeDiet(String(row.diet)),
    allergens: JSON.parse(String(row.allergens_json || '[]')) as string[],
    city: String(row.city),
    address: String(row.address),
    lat: Number(row.lat),
    lng: Number(row.lng),
    budget: Number(row.budget),
    is_eval: Boolean(row.is_eval),
    created_at: String(row.created_at),
  };
}

export function normalizeDiet(diet?: string): DietType {
  const d = (diet || 'veg').toLowerCase().trim();
  if (d === 'jain') return 'jain';
  if (d === 'eggetarian' || d === 'egg') return 'eggetarian';
  if (d === 'nonveg' || d === 'non-veg' || d === 'non_veg') return 'nonveg';
  return 'veg';
}

export function normalizeAllergens(allergens?: string[]): string[] {
  if (!Array.isArray(allergens)) return [];
  const mapped = allergens
    .map((a) => String(a).toLowerCase().trim().replace(/s$/, ''))
    .map((a) => {
      if (a === 'nut' || a === 'treenut' || a === 'tree-nut' || a === 'almond' || a === 'cashew')
        return 'tree_nut';
      if (a === 'groundnut' || a === 'peanuts') return 'peanut';
      if (a === 'milk' || a === 'lactose') return 'dairy';
      if (a === 'prawn' || a === 'shrimp' || a === 'crab') return 'shellfish';
      if (a === 'wheat') return 'gluten';
      if (a === 'soya') return 'soy';
      return a;
    })
    .filter(Boolean);
  return Array.from(new Set(mapped));
}

export function getUserById(userId: string): User | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToUser(row) : null;
}

export function getUserByEmail(email: string): { user: User; password_hash: string } | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim()) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return { user: rowToUser(row), password_hash: String(row.password_hash) };
}

export function createUser(input: {
  email: string;
  password: string;
  name: string;
  diet?: string;
  allergens?: string[];
  city?: string;
  address?: string;
  lat?: number;
  lng?: number;
  budget?: number;
  is_eval?: boolean;
}): User {
  const db = getDb();
  const id = `user_${crypto.randomBytes(8).toString('hex')}`;
  const city = input.city && CITY_COORDS[input.city] ? input.city : 'Bengaluru';
  const cityMeta = CITY_COORDS[city];
  const diet = normalizeDiet(input.diet);
  const allergens = normalizeAllergens(input.allergens);
  const budget = Number.isFinite(Number(input.budget)) && Number(input.budget) > 0 ? Math.round(Number(input.budget)) : 500;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, diet, allergens_json, city, address, lat, lng, budget, is_eval, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.email.toLowerCase().trim(),
    hashPassword(input.password),
    input.name.trim() || 'Twiggy Diner',
    diet,
    JSON.stringify(allergens),
    city,
    input.address?.trim() || cityMeta.defaultAddress,
    typeof input.lat === 'number' ? input.lat : cityMeta.lat,
    typeof input.lng === 'number' ? input.lng : cityMeta.lng,
    budget,
    input.is_eval ? 1 : 0,
    now
  );

  return getUserById(id)!;
}

export function createEvalUserAndToken(profile: {
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
  address?: string;
  lat?: number;
  lng?: number;
  name?: string;
}): { user: User; token: string } {
  const tag = crypto.randomBytes(6).toString('hex');
  const user = createUser({
    email: `eval_${tag}@twiggy.local`,
    password: crypto.randomBytes(16).toString('hex'),
    name: profile.name || `Eval User (${profile.diet || 'veg'})`,
    diet: profile.diet,
    allergens: profile.allergens,
    city: profile.city,
    address: profile.address,
    lat: profile.lat,
    lng: profile.lng,
    budget: profile.budget ?? 500,
    is_eval: true,
  });
  const token = signToken(user, 60 * 60 * 24);
  return { user, token };
}

export function updateUserProfile(
  userId: string,
  patch: Partial<Pick<User, 'name' | 'diet' | 'allergens' | 'city' | 'address' | 'lat' | 'lng' | 'budget'>>
): User {
  const existing = getUserById(userId);
  if (!existing) throw new Error('User not found');

  const city = patch.city && CITY_COORDS[patch.city] ? patch.city : existing.city;
  const cityChanged = city !== existing.city;
  const cityMeta = CITY_COORDS[city];

  const next = {
    name: patch.name?.trim() || existing.name,
    diet: patch.diet ? normalizeDiet(patch.diet) : existing.diet,
    allergens: patch.allergens !== undefined ? normalizeAllergens(patch.allergens) : existing.allergens,
    city,
    address: patch.address?.trim() || (cityChanged ? cityMeta.defaultAddress : existing.address),
    lat: typeof patch.lat === 'number' ? patch.lat : cityChanged ? cityMeta.lat : existing.lat,
    lng: typeof patch.lng === 'number' ? patch.lng : cityChanged ? cityMeta.lng : existing.lng,
    budget:
      typeof patch.budget === 'number' && Number.isFinite(patch.budget) && patch.budget > 0
        ? Math.round(patch.budget)
        : existing.budget,
  };

  getDb()
    .prepare(`
      UPDATE users
      SET name = ?, diet = ?, allergens_json = ?, city = ?, address = ?, lat = ?, lng = ?, budget = ?
      WHERE id = ?
    `)
    .run(
      next.name,
      next.diet,
      JSON.stringify(next.allergens),
      next.city,
      next.address,
      next.lat,
      next.lng,
      next.budget,
      userId
    );

  return getUserById(userId)!;
}

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function resolveUserFromAuthHeader(authHeader?: string): User | null {
  const token = extractBearerToken(authHeader);
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  return getUserById(payload.sub);
}

export interface AuthenticatedRequest extends Request {
  user?: User;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = resolveUserFromAuthHeader(req.headers.authorization);
  if (!user) {
    res.status(401).json({
      error: 'Authentication required. Pass Authorization: Bearer <token> header.',
    });
    return;
  }
  req.user = user;
  next();
}
