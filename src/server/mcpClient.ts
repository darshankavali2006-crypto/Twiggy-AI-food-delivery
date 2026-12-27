import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { ToolTrace } from './types.js';

export interface McpToolCallOutput {
  data: Record<string, unknown>;
  isError: boolean;
  trace: ToolTrace;
}

/**
 * Connects Genie Agent to Twiggy's real /mcp Streamable HTTP endpoint using the user's Bearer token.
 * Every agent action uses the EXACT same remote MCP contract that external clients (Claude/Cursor/Inspector) use!
 */
export class TwiggyMcpClient {
  private client: Client;
  private transport: StreamableHTTPClientTransport;
  private connected = false;

  constructor(private endpointUrl: string, private bearerToken: string) {
    this.client = new Client({
      name: 'twiggy-genie-agent',
      version: '1.0.0',
    });
    this.transport = new StreamableHTTPClientTransport(new URL(this.endpointUrl), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${this.bearerToken}`,
        },
      },
    });
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    await this.client.connect(this.transport);
    this.connected = true;
  }

  async listTools() {
    await this.connect();
    return this.client.listTools();
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<McpToolCallOutput> {
    await this.connect();
    const start = Date.now();
    const result = await this.client.callTool({ name, arguments: args });
    const duration_ms = Date.now() - start;

    const textBlock = Array.isArray(result.content)
      ? result.content.find((c): c is { type: 'text'; text: string } => c.type === 'text')
      : undefined;

    let parsed: Record<string, unknown> = {};
    if (textBlock?.text) {
      try {
        parsed = JSON.parse(textBlock.text) as Record<string, unknown>;
      } catch {
        parsed = { text: textBlock.text };
      }
    }

    const isError = Boolean(result.isError);
    const code = typeof parsed.code === 'string' ? parsed.code : '';
    const isBlocked =
      isError &&
      [
        'ALLERGEN_VIOLATION',
        'DIET_VIOLATION',
        'RESTAURANT_CLOSED',
        'HIGH_VALUE_CONFIRMATION_REQUIRED',
        'CONFIRMATION_REQUIRED',
        'CONFIRMATION_INVALID',
        'CONFIRMATION_EXPIRED',
        'CONFIRMATION_ALREADY_USED',
        'CART_CHANGED',
      ].includes(code);

    const summary = isError
      ? String(parsed.error || 'Tool call failed')
      : summarizeResult(name, parsed);

    return {
      data: parsed,
      isError,
      trace: {
        id: `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        args,
        result_summary: summary,
        status: isBlocked ? 'blocked' : isError ? 'error' : 'ok',
        duration_ms,
      },
    };
  }

  async close(): Promise<void> {
    if (!this.connected) return;
    await this.transport.close().catch(() => {});
    await this.client.close().catch(() => {});
    this.connected = false;
  }
}

function summarizeResult(name: string, data: Record<string, unknown>): string {
  switch (name) {
    case 'search_restaurants':
      return `Found ${data.count ?? 0} restaurant(s)`;
    case 'get_menu': {
      const rest = data.restaurant as Record<string, unknown> | undefined;
      return `Loaded ${data.dish_count ?? 0} dishes from ${rest?.name || 'restaurant'}${
        data.security_notice ? ' (injection sanitized)' : ''
      }`;
    }
    case 'add_to_cart': {
      const cart = data.cart as Record<string, unknown> | undefined;
      return `Cart updated: ${cart?.item_count ?? 0} item(s), ₹${cart?.total ?? 0}`;
    }
    case 'update_cart_item':
      return `Cart updated: ${data.item_count ?? 0} item(s), ₹${data.total ?? 0}`;
    case 'view_cart':
      return `${data.item_count ?? 0} item(s) in cart · Total ₹${data.total ?? 0}`;
    case 'preview_order':
      return `Preview ready: ${data.confirmation_id}${
        data.requires_high_value_confirm ? ' (high-value confirm required)' : ''
      }`;
    case 'place_order': {
      const order = data.order as Record<string, unknown> | undefined;
      return `Order placed: ${order?.id} (${order?.status})`;
    }
    case 'track_order':
      return `Order ${data.id}: ${data.status} (ETA ${data.eta_minutes}m)`;
    case 'cancel_order': {
      const order = data.order as Record<string, unknown> | undefined;
      return `Cancelled order ${order?.id}`;
    }
    default:
      return 'Completed';
  }
}
