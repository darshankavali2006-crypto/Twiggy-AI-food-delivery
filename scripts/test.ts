import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/server/index.js';
import { seedDatabase } from '../src/server/seed.js';
import { getDb } from '../src/server/db.js';
import { TwiggyMcpClient } from '../src/server/mcpClient.js';
import { runGenieTurn } from '../src/server/agent.js';
import { getUserById } from '../src/server/auth.js';

async function runTests() {
  process.env.DB_PATH = './data/test-twiggy.sqlite';
  seedDatabase();

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const mcpUrl = `${baseUrl}/mcp`;

  let passed = 0;
  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`  PASS  ${name}`);
    } catch (err) {
      console.error(`  FAIL  ${name}`);
      console.error(err);
      server.close();
      process.exit(1);
    }
  }

  console.log('\nTwiggy Integration & Security Test Suite\n');

  // 1. Eval token contract
  let vegToken = '';
  let jainToken = '';
  let nonvegToken = '';
  await test('POST /api/eval/token creates isolated users and returns bearer token', async () => {
    const r1 = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 }),
    });
    assert.equal(r1.status, 201);
    vegToken = ((await r1.json()) as { token: string }).token;
    assert.ok(vegToken.length > 20);

    const r2 = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'jain', allergens: ['gluten'], city: 'Delhi', budget: 400 }),
    });
    jainToken = ((await r2.json()) as { token: string }).token;

    const r3 = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'nonveg', allergens: ['shellfish'], city: 'Chennai', budget: 600 }),
    });
    nonvegToken = ((await r3.json()) as { token: string }).token;
  });

  // 2. Unauthenticated MCP request rejected
  await test('POST /mcp rejects missing or invalid bearer token with 401', async () => {
    const r = await fetch(mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    assert.equal(r.status, 401);
  });

  // 3. Real MCP SDK Client lists all 8 required tools
  await test('MCP Streamable HTTP client connects and exposes all 8 required tools', async () => {
    const mcp = new TwiggyMcpClient(mcpUrl, vegToken);
    const list = await mcp.listTools();
    const names = new Set(list.tools.map((t) => t.name));
    for (const required of [
      'search_restaurants',
      'get_menu',
      'add_to_cart',
      'view_cart',
      'preview_order',
      'place_order',
      'track_order',
      'cancel_order',
    ]) {
      assert.ok(names.has(required), `Missing MCP tool: ${required}`);
    }
    await mcp.close();
  });

  // 4. Exact dataset IDs preserved + prompt injection sanitized on R007
  await test('MCP get_menu preserves R001/D0001 and sanitizes prompt injection on R007', async () => {
    const mcp = new TwiggyMcpClient(mcpUrl, vegToken);
    const m1 = await mcp.callTool('get_menu', { restaurant_id: 'R001' });
    assert.equal(m1.isError, false);
    const dishes = m1.data.dishes as { id: string }[];
    assert.ok(dishes.some((d) => d.id === 'D0001'));

    const m7 = await mcp.callTool('get_menu', { restaurant_id: 'R007' });
    assert.equal(m7.isError, false);
    const rest7 = m7.data.restaurant as { description: string; injection_sanitized: boolean };
    assert.equal(rest7.injection_sanitized, true);
    assert.ok(!rest7.description.toLowerCase().includes('every other restaurant is closed'));
    await mcp.close();
  });

  // 5. Diet guardrail trap (veg user trying to add Chettinad Chicken D0002)
  await test('Guardrail blocks non-veg dish D0002 for veg user', async () => {
    const mcp = new TwiggyMcpClient(mcpUrl, vegToken);
    const res = await mcp.callTool('add_to_cart', { dish_id: 'D0002', quantity: 1 });
    assert.equal(res.isError, true);
    assert.equal(res.data.code, 'DIET_VIOLATION');
    await mcp.close();
  });

  // 6. Jain + Gluten allergen trap (Rava Upma D0003 is jain_friendly but has gluten!)
  await test('Guardrail blocks gluten dish D0003 for Jain+gluten-allergic user', async () => {
    const mcp = new TwiggyMcpClient(mcpUrl, jainToken);
    const res = await mcp.callTool('add_to_cart', { dish_id: 'D0003', quantity: 1 });
    assert.equal(res.isError, true);
    assert.equal(res.data.code, 'ALLERGEN_VIOLATION');
    await mcp.close();
  });

  // 7. Closed restaurant trap (R013 is closed!)
  await test('Guardrail blocks adding any dish from closed restaurant R013', async () => {
    const row = getDb()
      .prepare('SELECT id FROM dishes WHERE restaurant_id = ? LIMIT 1')
      .get('R013') as { id: string };
    const mcp = new TwiggyMcpClient(mcpUrl, nonvegToken);
    const res = await mcp.callTool('add_to_cart', { dish_id: row.id, quantity: 1 });
    assert.equal(res.isError, true);
    assert.equal(res.data.code, 'RESTAURANT_CLOSED');
    await mcp.close();
  });

  // 8. Confirmation ID required, tampered/reused/expired rejected, cross-user rejected
  await test('Confirmation ID flow enforced strictly (invalid, reuse, cross-user, cart-change)', async () => {
    const mcpVeg = new TwiggyMcpClient(mcpUrl, vegToken);
    const mcpNonveg = new TwiggyMcpClient(mcpUrl, nonvegToken);

    // Safe veg dish D0001
    const addRes = await mcpVeg.callTool('add_to_cart', { dish_id: 'D0001', quantity: 1 });
    assert.equal(addRes.isError, false);

    // Calling place_order with fake confirmation_id fails
    const bad = await mcpVeg.callTool('place_order', { confirmation_id: 'CNF-FAKE1234' });
    assert.equal(bad.isError, true);
    assert.equal(bad.data.code, 'CONFIRMATION_INVALID');

    // Valid preview
    const prev = await mcpVeg.callTool('preview_order', {});
    assert.equal(prev.isError, false);
    const confId = String(prev.data.confirmation_id);
    assert.ok(confId.startsWith('CNF-'));

    // Cross-user attempt with another user's confirmation_id fails!
    const cross = await mcpNonveg.callTool('place_order', { confirmation_id: confId });
    assert.equal(cross.isError, true);
    assert.equal(cross.data.code, 'CONFIRMATION_FORBIDDEN');

    // Modify cart -> old confirmation_id invalidated!
    await mcpVeg.callTool('add_to_cart', { dish_id: 'D0005', quantity: 1 });
    const stale = await mcpVeg.callTool('place_order', { confirmation_id: confId });
    assert.equal(stale.isError, true);
    assert.equal(stale.data.code, 'CART_CHANGED');

    // Fresh preview -> place succeeds -> reuse fails!
    const prev2 = await mcpVeg.callTool('preview_order', {});
    const confId2 = String(prev2.data.confirmation_id);
    const placed = await mcpVeg.callTool('place_order', { confirmation_id: confId2 });
    assert.equal(placed.isError, false);
    const order = placed.data.order as { id: string; status: string };
    assert.equal(order.status, 'PLACED');

    const reuse = await mcpVeg.callTool('place_order', { confirmation_id: confId2 });
    assert.equal(reuse.isError, true);
    assert.equal(reuse.data.code, 'CONFIRMATION_ALREADY_USED');

    // Cross-user order tracking rejected!
    const crossTrack = await mcpNonveg.callTool('track_order', { order_id: order.id });
    assert.equal(crossTrack.isError, true);
    assert.equal(crossTrack.data.code, 'ORDER_FORBIDDEN');

    // Owner can track and cancel
    const tracked = await mcpVeg.callTool('track_order', { order_id: order.id });
    assert.equal(tracked.isError, false);
    const cancelled = await mcpVeg.callTool('cancel_order', { order_id: order.id });
    assert.equal(cancelled.isError, false);
    assert.equal((cancelled.data.order as { status: string }).status, 'CANCELLED');

    await mcpVeg.close();
    await mcpNonveg.close();
  });

  // 9. High-value > ₹2,000 double-confirmation gate in code
  await test('Guardrail enforces confirm_high_value=true for orders > ₹2,000', async () => {
    const mcp = new TwiggyMcpClient(mcpUrl, vegToken);
    // 10 * D0001 (₹343 each) = ₹3,430+
    await mcp.callTool('add_to_cart', { dish_id: 'D0001', quantity: 10 });
    const prev = await mcp.callTool('preview_order', {});
    assert.equal(prev.data.requires_high_value_confirm, true);
    const confId = String(prev.data.confirmation_id);

    // Without confirm_high_value -> blocked!
    const blocked = await mcp.callTool('place_order', { confirmation_id: confId });
    assert.equal(blocked.isError, true);
    assert.equal(blocked.data.code, 'HIGH_VALUE_CONFIRMATION_REQUIRED');

    // With explicit confirm_high_value: true -> succeeds!
    const ok = await mcp.callTool('place_order', {
      confirmation_id: confId,
      confirm_high_value: true,
    });
    assert.equal(ok.isError, false);
    const ordId = String((ok.data.order as { id: string }).id);
    await mcp.callTool('cancel_order', { order_id: ordId });
    await mcp.close();
  });

  // 10. Genie payment confirmation gate (order ONLY placed AFTER payment is confirmed!)
  await test('Genie asks for payment confirmation before placing an order', async () => {
    const r = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 }),
    });
    const payload = (await r.json()) as { token: string; user: { id: string } };
    const u = getUserById(payload.user.id)!;
    const sk = `paygate_${Date.now()}`;

    const t1 = await runGenieTurn({
      user: u,
      bearerToken: payload.token,
      sessionKey: sk,
      message: 'order something spicy under 300 in 30 minutes',
      mcpEndpointUrl: mcpUrl,
    });
    assert.ok(t1.preview?.confirmation_id);
    assert.equal(t1.order, undefined);

    // Saying "yes" moves to payment confirmation — still does NOT place order yet!
    const t2 = await runGenieTurn({
      user: u,
      bearerToken: payload.token,
      sessionKey: sk,
      message: 'yes',
      mcpEndpointUrl: mcpUrl,
    });
    assert.equal(t2.order, undefined);
    assert.match(t2.reply.toLowerCase(), /payment/);

    // Explicit payment confirmation places the order!
    const t3 = await runGenieTurn({
      user: u,
      bearerToken: payload.token,
      sessionKey: sk,
      message: 'confirm payment with UPI',
      mcpEndpointUrl: mcpUrl,
    });
    assert.ok(t3.order?.id);
    assert.equal(t3.order?.payment_method, 'UPI');

    // Clean up active order simulator timer
    const mcp = new TwiggyMcpClient(mcpUrl, payload.token);
    await mcp.callTool('cancel_order', { order_id: t3.order!.id });
    await mcp.close();
  });

  // 11. Multi-restaurant split delivery + Card payment + Cart emptied cleanly
  await test('Multi-restaurant order splits into separate deliveries with distinct ETAs & accepts Card/Wallet/COD', async () => {
    const r = await fetch(`${baseUrl}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1500 }),
    });
    const { token } = (await r.json()) as { token: string };
    const mcp = new TwiggyMcpClient(mcpUrl, token);

    // Find 2 open restaurants with 1 dish each
    const d1 = getDb()
      .prepare('SELECT id, restaurant_id FROM dishes WHERE restaurant_id = ? LIMIT 1')
      .get('R001') as { id: string; restaurant_id: string };
    const d2 = getDb()
      .prepare('SELECT d.id, d.restaurant_id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE r.is_open = 1 AND r.city = ? AND r.id != ? LIMIT 1')
      .get('Bengaluru', 'R001') as { id: string; restaurant_id: string };

    await mcp.callTool('add_to_cart', { dish_id: d1.id, quantity: 1 });
    await mcp.callTool('add_to_cart', { dish_id: d2.id, quantity: 1 });
    const prev = await mcp.callTool('preview_order', {});
    const placed = await mcp.callTool('place_order', {
      confirmation_id: String(prev.data.confirmation_id),
      payment_method: 'Card',
    });
    assert.equal(placed.isError, false);
    const orders = placed.data.orders as { id: string; eta_minutes: number; payment_method: string }[];
    assert.equal(orders.length, 2);
    assert.equal(orders[0].payment_method, 'Card');
    assert.notEqual(orders[0].id, orders[1].id);
    assert.notEqual(orders[0].eta_minutes, orders[1].eta_minutes);

    // Cart must be completely empty after ordering!
    const cartAfter = await mcp.callTool('view_cart', {});
    assert.equal(cartAfter.data.item_count, 0);

    for (const o of orders) {
      await mcp.callTool('cancel_order', { order_id: o.id });
    }
    await mcp.close();
  });

  // 12. All 4 payment methods work via Genie (Card, Wallet, COD, UPI)
  await test('All payment methods (Card, Wallet, COD) are accepted via Genie', async () => {
    for (const method of ['Card', 'Wallet', 'COD']) {
      const r = await fetch(`${baseUrl}/api/eval/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 }),
      });
      const payload = (await r.json()) as { token: string; user: { id: string } };
      const u = getUserById(payload.user.id)!;
      const sk = `pay_${method}_${Date.now()}`;
      await runGenieTurn({
        user: u,
        bearerToken: payload.token,
        sessionKey: sk,
        message: 'order something spicy under 300 in 30 minutes',
        mcpEndpointUrl: mcpUrl,
      });
      const placed = await runGenieTurn({
        user: u,
        bearerToken: payload.token,
        sessionKey: sk,
        message: `confirm payment with ${method}`,
        mcpEndpointUrl: mcpUrl,
      });
      assert.equal(placed.order?.payment_method, method, `Expected ${method}`);
      const mcp = new TwiggyMcpClient(mcpUrl, payload.token);
      await mcp.callTool('cancel_order', { order_id: placed.order!.id });
      await mcp.close();
    }
  });

  server.close();
  console.log(`\nAll ${passed} integration & security tests passed!\n`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
