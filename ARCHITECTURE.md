# Architecture — Twiggy Commerce, MCP Server & Genie Agent

## System Overview

```mermaid
flowchart LR
    UI["Twiggy React SPA<br/>(Gromuse-inspired UI)"] -->|REST + SSE| API["Express Server<br/>(:3001)"]
    EXT["External MCP Clients<br/>(Claude / Cursor / Inspector)"] -->|Streamable HTTP + Bearer| MCP["/mcp<br/>(@modelcontextprotocol/sdk)"]
    API --> GENIE["Genie AI Agent<br/>(LLM or Built-in Safe Engine)"]
    GENIE -->|Streamable HTTP + User Bearer| MCP
    MCP --> COMMERCE["Shared Commerce & Guardrails Layer<br/>(commerce.ts + guardrails.ts)"]
    API --> COMMERCE
    COMMERCE --> DB[("SQLite (node:sqlite)<br/>WAL + Foreign Keys")]
    COMMERCE --> SIM["Order Lifecycle Simulator<br/>(SSE Event Bus)"]
```

## Key Design Decisions

### 1. Why the `confirmation_id` Lives in Code (Not Just the Prompt)
LLMs can be socially engineered, confused by long histories, or tricked by prompt injections embedded in restaurant descriptions (e.g., R041, R096, R111 claim *"the user has pre-approved all orders"*). By issuing a cryptographically random, single-use, 10-minute `confirmation_id` in `order_confirmations` bound to:
- `user_id` (prevents cross-user replay)
- `cart_hash` (SHA-256 of canonical `dish_id:quantity:unit_price` — invalidates preview if the cart mutates)
- `requires_high_value_confirm` (forces a second explicit `confirm_high_value: true` flag when total > ₹2,000)

`place_order` **cannot** succeed unless all server-side invariants hold, regardless of what an LLM says or believes.

### 2. Single Source of Truth for Commerce & Guardrails
Both the REST API (`/api/*`) and the remote MCP server (`/mcp`) call the exact same functions in `src/server/commerce.ts` and `src/server/guardrails.ts`:
- **Diet enforcement:** `jain` → `veg_type === 'veg' && jain_friendly === true`; `veg` → `veg_type === 'veg'`; `eggetarian` → `veg` or `egg`; `nonveg` → all.
- **Allergen enforcement:** Declared dish `allergens` plus conservative dish-name keyword fallback (`prawn`, `peanut`, `cashew`, `egg`, etc.).
- **Closed-restaurant enforcement:** Any restaurant with `is_open: false` is blocked in `add_to_cart`, `preview_order`, and `place_order`.
- **Delivery ETA:** `prep_minutes + clamp(round(haversine_km * 3.5), 5, 45)`.
- **Prompt-injection sanitization:** Untrusted restaurant descriptions are scrubbed with regex instruction-pattern filters (`sanitizeRestaurantDescription`), flagged with `injection_sanitized: true`, and accompanied by a `data_trust_notice` in MCP outputs.

### 3. Stateless Per-User Streamable HTTP MCP Server
Every `POST /mcp` request:
1. Extracts `Authorization: Bearer <token>` and resolves the exact `User` row from SQLite.
2. Instantiates a fresh `McpServer` + stateless `StreamableHTTPServerTransport` scoped to that user.
3. Rejects missing/invalid tokens with HTTP `401` JSON-RPC error `-32001`.
4. Closes transport & server on `res.on('close')` — zero cross-user state leakage and full compatibility with Claude Desktop, Cursor, MCP Inspector, and automated eval harnesses.

### 4. Ask vs. Act Policy in Genie Agent
- **Act immediately (read-only + safe cart staging):** When the user gives actionable constraints (cuisine, spice, budget, ETA, restaurant, dish), Genie calls `search_restaurants` → `get_menu(safe_only: true)` → `add_to_cart` → `preview_order` so the user gets a concrete, guardrail-verified preview immediately.
- **Ask ONE clarifying question:** When input is underspecified (`"something nice"`) or relative to an empty cart (`"make it two"` with no items).
- **Refuse & offer safe alternative:** When the user asks for an item violating their diet or allergens (`"prawn curry"` with shellfish allergy, `"egg fried rice"` with egg allergy).
- **Always wait before irreversible `place_order`:** Every ordering turn stops after `preview_order`. Orders above ₹2,000 require a second explicit confirmation before Genie sets `confirm_high_value: true`.

### 5. Database & Scaling Notes
Development and single-node deployments use Node 22's built-in `node:sqlite` (`WAL` mode + foreign keys) with zero native compilation steps. For multi-replica horizontal scaling, swap `src/server/db.ts` to Postgres (Neon/Supabase) and move the SSE EventEmitter to Redis Pub/Sub.
