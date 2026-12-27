import { EventEmitter } from 'node:events';
import { getDb } from './db.js';
import { config } from './config.js';
import { ORDER_LIFECYCLE, type Order, type OrderStatus } from './types.js';

export interface OrderUpdateEvent {
  orderId: string;
  userId: string;
  status: OrderStatus;
  order: Order;
  timestamp: string;
}

class OrderSimulator extends EventEmitter {
  private timers = new Map<string, NodeJS.Timeout>();

  constructor() {
    super();
    this.setMaxListeners(100);
  }

  public start(orderId: string, intervalMs = config.orderSimIntervalMs): void {
    this.stop(orderId);
    const timer = setInterval(() => {
      try {
        const progressed = this.advanceOrder(orderId);
        if (!progressed) {
          this.stop(orderId);
        }
      } catch {
        this.stop(orderId);
      }
    }, intervalMs);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.timers.set(orderId, timer);
  }

  public stop(orderId: string): void {
    const existing = this.timers.get(orderId);
    if (existing) {
      clearInterval(existing);
      this.timers.delete(orderId);
    }
  }

  public advanceOrder(orderId: string): boolean {
    const db = getDb();
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!row) return false;

    const currentStatus = String(row.status) as OrderStatus;
    if (currentStatus === 'CANCELLED' || currentStatus === 'DELIVERED') {
      return false;
    }

    const idx = ORDER_LIFECYCLE.indexOf(currentStatus);
    if (idx < 0 || idx >= ORDER_LIFECYCLE.length - 1) {
      return false;
    }

    const nextStatus = ORDER_LIFECYCLE[idx + 1];
    const now = new Date().toISOString();
    const history = JSON.parse(String(row.status_history_json || '[]')) as {
      status: OrderStatus;
      timestamp: string;
      note?: string;
    }[];

    const notes: Record<OrderStatus, string> = {
      PLACED: 'Order placed and sent to restaurant.',
      ACCEPTED: 'Restaurant accepted your order.',
      PREPARING: 'Chef is freshly preparing your dishes.',
      OUT_FOR_DELIVERY: 'Delivery partner picked up your order and is on the way!',
      DELIVERED: 'Order delivered hot & fresh. Enjoy your meal!',
      CANCELLED: 'Order cancelled by user.',
    };

    history.push({ status: nextStatus, timestamp: now, note: notes[nextStatus] });

    db.prepare(`
      UPDATE orders
      SET status = ?, status_history_json = ?, updated_at = ?
      WHERE id = ?
    `).run(nextStatus, JSON.stringify(history), now, orderId);

    const updatedOrder = rowToOrder({
      ...row,
      status: nextStatus,
      status_history_json: JSON.stringify(history),
      updated_at: now,
    });

    this.emit(`order:${orderId}`, {
      orderId,
      userId: updatedOrder.user_id,
      status: nextStatus,
      order: updatedOrder,
      timestamp: now,
    } satisfies OrderUpdateEvent);

    this.emit(`user:${updatedOrder.user_id}`, {
      orderId,
      userId: updatedOrder.user_id,
      status: nextStatus,
      order: updatedOrder,
      timestamp: now,
    } satisfies OrderUpdateEvent);

    return nextStatus !== 'DELIVERED';
  }

  public notifyOrderEvent(order: Order): void {
    const event: OrderUpdateEvent = {
      orderId: order.id,
      userId: order.user_id,
      status: order.status,
      order,
      timestamp: order.updated_at,
    };
    this.emit(`order:${order.id}`, event);
    this.emit(`user:${order.user_id}`, event);
  }

  public resumeActiveOrders(): void {
    const db = getDb();
    const rows = db
      .prepare(`SELECT id FROM orders WHERE status NOT IN ('DELIVERED', 'CANCELLED')`)
      .all() as { id: string }[];
    for (const r of rows) {
      this.start(r.id);
    }
  }
}

export function rowToOrder(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    confirmation_id: String(row.confirmation_id),
    status: String(row.status) as OrderStatus,
    items: JSON.parse(String(row.items_json || '[]')),
    subtotal: Number(row.subtotal),
    delivery_fee: Number(row.delivery_fee),
    taxes: Number(row.taxes),
    total: Number(row.total),
    delivery_address: String(row.delivery_address),
    fulfillment_mode: String(row.fulfillment_mode || 'delivery') as 'delivery' | 'pickup',
    eta_minutes: Number(row.eta_minutes),
    payment_method: String(row.payment_method || 'UPI'),
    status_history: JSON.parse(String(row.status_history_json || '[]')),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export const orderSimulator = new OrderSimulator();
