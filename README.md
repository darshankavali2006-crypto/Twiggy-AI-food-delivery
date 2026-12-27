# Twiggy + Genie AI (MCP Food Delivery Platform)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/darshankavali2006-crypto/Twiggy-AI-food-delivery)

A full-stack food delivery platform built for India's AI-assistant ordering era:
- **Twiggy Commerce API** — 120 restaurants, 3,000 dishes across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`), preserving exact dataset IDs (`R001`–`R120`, `D0001`–`D3000`).
- **Twiggy Remote MCP Server (`/mcp`)** — Stateless Streamable HTTP endpoint using `@modelcontextprotocol/sdk`, authenticated per user with Bearer tokens.
- **Genie AI Web Agent** — Gromuse-inspired responsive storefront + streaming chat panel with visible MCP tool-call traces, live cart updates, voice ordering, Hinglish support, shared group carts, and real-time SSE order tracking.

## Quick Start

```bash
npm install
npm run build
npm start
```

Server starts at `http://localhost:3001`:
- Web UI: `http://localhost:3001` (Demo login: `demo@twiggy.app` / `twiggy2026`)
- Remote MCP endpoint: `http://localhost:3001/mcp`
- Health check: `http://localhost:3001/api/health`

For development with hot reload:
```bash
npm run dev
```

### Optional LLM Provider
Set any one key in `.env` (see `.env.example`):
- `GEMINI_API_KEY`
- `GROQ_API_KEY`
- `OPENROUTER_API_KEY`
- `OPENAI_API_KEY`

When no LLM key is configured, Genie automatically uses its built-in deterministic MCP tool-calling engine — still executing every action through the real `/mcp` Streamable HTTP endpoint!

## Getting a Test Bearer Token (Required Contract)

```bash
curl -X POST http://localhost:3001/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{
  "token": "<bearer_token>",
  "user": { "id": "user_...", "diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500 }
}
```

Use that token as `Authorization: Bearer <token>` against `POST /mcp` (or paste it into Claude Desktop, Cursor, or MCP Inspector).

### Connecting Claude Desktop / Cursor / MCP Inspector
```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://localhost:3001/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_EVAL_OR_USER_TOKEN>"
      }
    }
  }
}
```

### MCP Tools Exposed at `/mcp`
| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Filter by city, cuisine, query, rating, price band, ETA, veg/jain, open status (descriptions sanitized) |
| `get_menu` | Menu for restaurant ID (`R001`…) with `diet_compatible`, `allergen_safe`, ETA, spice level |
| `add_to_cart` | Add dish (`D0001`…) — blocks closed restaurants, diet violations & allergens in code |
| `view_cart` | Itemized cart grouped by restaurant, fees, taxes, budget meter, ETA |
| `preview_order` | Returns short-lived single-use `confirmation_id` & flags orders > ₹2,000 |
| `place_order` | Requires valid, unexpired, unused `confirmation_id` (+ `confirm_high_value: true` above ₹2,000) |
| `track_order` | Order status & full lifecycle history (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) |
| `cancel_order` | Cancel active order before `OUT_FOR_DELIVERY` |

*(Plus helper tools `update_cart_item`, `clear_cart`, and `get_order_history` for smooth multi-turn editing and "reorder my usual".)*

## Guardrails Enforced in Code (M5)
- **Allergens:** Hard-blocked in `add_to_cart`, `preview_order`, and `place_order` (declared list + name keyword safety net).
- **Diet:** Strict `jain`, `veg`, `eggetarian`, and `nonveg` validation.
- **Closed Restaurants:** `is_open: false` (e.g. `R013`) rejected across cart/checkout.
- **Confirmation Flow:** Single-use `CNF-...` token bound to `user_id` + SHA-256 `cart_hash` with 10-minute expiry.
- **High-Value > ₹2,000 Gate:** Requires second explicit confirmation (`confirm_high_value: true`).
- **Prompt Injection Defense:** Neutralizes directive text embedded in restaurant descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`).

## Running Tests & Evals (M6)

```bash
npm test   # Integration & security guardrail tests against live /mcp
npm run eval  # End-to-end eval across all 40 sample intents -> eval-results.json
```

### Eval Results (Measured across all 40 intents via `/mcp`)
Engine: Built-in safe MCP tool-calling engine (zero-key mode; swap in `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` / `OPENAI_API_KEY` to benchmark your preferred LLM with the exact same script).

| Metric | First Run | After Fix |
| --- | --- | --- |
| Task success | 39/40 (97.5%) | **40/40 (100.0%)** |
| Constraint violations | 1 | **0** |
| Average tool calls | 4.25 | **4.8** |
| Average latency | 46.1 ms | **47.7 ms** |
| Total estimated cost | $0.00 | **$0.00** |

**What failed on Run 1 and what we changed:**
1. Intent `#04` (`"something nice"`, Delhi) searched menus for the keyword `"nice"` instead of asking a clarifying question. Added vague adjectives (`nice`, `good`, `tasty`, `yummy`, `anything`, `accha`, `surprise`) to the stopword set in `src/server/agent.ts`.
2. Intents `#09, #16, #23, #30, #37` (`"jain food, gluten free"`) passed vacuously with `0` tool calls because diet/allergen words were filtered out without counting as actionable signals. Added `hasExplicitDietInText` and `mentionedAllergens` to `hasSpecificSignal` and tightened `scripts/eval.ts` to fail any actionable intent that invokes `0` MCP tools.

Full per-intent results are written to `eval-results.json`.

## Bonus Features Included
- **Streaming replies + readable tool-call trace (G1)**
- **Preference memory ("repeat my usual") (G2)**
- **Live SSE order tracking pushed into the app (G3)**
- **Voice ordering (Web Speech mic input + TTS toggle)**
- **Hinglish intent support** (`"kuch spicy veg dikhao 300 ke andar"`, `"haan order kar do"`, `"do kar do"`)
- **Group Orders** (shared cart link where friends add dishes; guardrails enforced on import)
- **Time-of-day & weather mood suggestions**

See [ARCHITECTURE.md](ARCHITECTURE.md) for system design and walkthrough notes.
