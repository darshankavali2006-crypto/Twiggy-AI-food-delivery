import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

export const CITY_COORDS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, defaultAddress: '100 Feet Road, Indiranagar, Bengaluru' },
  Mumbai: { lat: 19.076, lng: 72.8777, defaultAddress: 'Linking Road, Bandra West, Mumbai' },
  Delhi: { lat: 28.6139, lng: 77.209, defaultAddress: 'Connaught Place, Block B, New Delhi' },
  Hyderabad: { lat: 17.385, lng: 78.4867, defaultAddress: 'Road No. 36, Jubilee Hills, Hyderabad' },
  Chennai: { lat: 13.0827, lng: 80.2707, defaultAddress: 'Anna Nagar 2nd Avenue, Chennai' },
  Pune: { lat: 18.5204, lng: 73.8567, defaultAddress: 'FC Road, Shivajinagar, Pune' },
};

export const config = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 3001),
  jwtSecret: process.env.JWT_SECRET || 'twiggy-dev-secret-change-in-production-2026',
  dbPath: process.env.DB_PATH
    ? path.resolve(ROOT_DIR, process.env.DB_PATH)
    : path.join(ROOT_DIR, 'data', 'twiggy.sqlite'),
  dataDir: path.join(ROOT_DIR, 'data'),
  orderSimIntervalMs: Number(process.env.ORDER_SIM_INTERVAL_MS || 8000),
  confirmationTtlMs: 10 * 60 * 1000, // 10 minutes
  highValueThreshold: 2000, // ₹2,000 double-confirmation guardrail
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  groqApiKey: process.env.GROQ_API_KEY || '',
  openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openAiApiKey: process.env.OPENAI_API_KEY || '',
  genieModel: process.env.GENIE_MODEL || '',
};
