import { money, priceLine } from '../public/menu.js';
import { zalo } from './zalo.js';

const timezone = 'Asia/Ho_Chi_Minh';
const regionalDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: timezone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const demo = env => env.DEMO === '1';
const configured = env => Boolean(env.ZALO_BOT_TOKEN && env.ZALO_CHAT_ID && env.ADMIN_TOKEN);

export function shopTime(date = new Date()) {
  const parts = Object.fromEntries(regionalDate.formatToParts(date).map(part => [part.type, part.value]));
  const weekend = ['Sat', 'Sun'].includes(parts.weekday);
  const hour = Number(parts.hour);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    open: hour >= (weekend ? 8 : 9) && hour < (weekend ? 21 : 22),
    closedForDay: hour >= (weekend ? 21 : 22),
  };
}

const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const problem = (error, status, code) => json({ error, code }, status);
const tidy = value => value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim();
const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
const shortDate = date => date.split('-').reverse().join('/');

async function requestBody(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let raw = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(raw + decoder.decode());
      bytes += value.byteLength;
      if (bytes > 8192) {
        await reader.cancel();
        return null;
      }
      raw += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function hash(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

async function authorized(request, env) {
  const header = request.headers.get('Authorization') ?? '';
  if (!env.ADMIN_TOKEN || !header.startsWith('Bearer ') || header.length > 512) return false;
  const [actual, expected] = await Promise.all([hash(header.slice(7)), hash(env.ADMIN_TOKEN)]);
  return actual.reduce((difference, byte, index) => difference | (byte ^ expected[index]), 0) === 0;
}

function orderInput(body) {
  if (!body || typeof body.requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId) ||
      !Array.isArray(body.lines) || !body.lines.length || body.lines.length > 25 ||
      typeof body.name !== 'string' || typeof body.phone !== 'string' || typeof body.note !== 'string' ||
      body.name.length > 60 || body.phone.length > 22 || body.note.length > 160) return null;

  const customer = tidy(body.name);
  const phone = tidy(body.phone);
  const note = tidy(body.note);
  const lines = body.lines.map(priceLine);
  if (!customer || (phone && (!/^[+\d(). -]+$/.test(phone) || (phone.match(/\d/g) ?? []).length < 8)) ||
      lines.some(line => !line) || lines.reduce((sum, line) => sum + line.quantity, 0) > 60) return null;
  const keys = lines.map(line => JSON.stringify([line.id, line.toppings.map(topping => topping.id)]));
  if (new Set(keys).size !== keys.length) return null;
  return { requestId: body.requestId.toLowerCase(), customer, phone, note, lines };
}

async function saveOrder(request, env) {
  const input = orderInput(await requestBody(request));
  if (!input) return problem('Kiểm tra lại tên, số điện thoại và số lượng món.', 400);
  const { requestId, customer, phone, note, lines } = input;
  const fingerprint = Array.from(await hash(JSON.stringify(input)), byte => byte.toString(16).padStart(2, '0')).join('');
  const existing = () => env.DB.prepare('SELECT code, total, fingerprint FROM orders WHERE request_id = ?')
    .bind(requestId).first();
  const receipt = (row, status) => row.fingerprint === fingerprint
    ? json({ code: row.code, total: row.total }, status)
    : problem('Mã gửi lại đang được dùng cho một đơn khác.', 409);

  const prior = await existing();
  if (prior) return receipt(prior, 200);
  if (!demo(env) && !configured(env)) return problem('Quán chưa bật đặt món trực tuyến.', 503);
  const now = new Date();
  const local = shopTime(now);
  if (!demo(env) && !local.open) return problem('Quán đang ngoài giờ nhận đơn.', 409, 'closed');
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  const code = crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();

  const insert = await env.DB.prepare(`INSERT INTO orders
    (request_id, fingerprint, code, created_at, order_date, customer, phone, note, lines, total)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(request_id) DO NOTHING`)
    .bind(requestId, fingerprint, code, now.toISOString(), local.date, customer, phone, note, JSON.stringify(lines), total).run();
  if (!insert.meta.changes) return receipt(await existing(), 200);
  return receipt({ code, total, fingerprint }, 201);
}

async function getOrders(db, date) {
  const { results } = await db.prepare(`SELECT code, created_at, customer, phone, note, lines, total
    FROM orders WHERE order_date = ? ORDER BY created_at, code`).bind(date).all();
  return results.map(row => ({ ...row, lines: JSON.parse(row.lines) }));
}

export function reportParts(date, orders) {
  const sum = orders.reduce((total, order) => total + order.total, 0);
  const totalsByName = new Map();
  for (const order of orders) {
    for (const line of order.lines) {
      for (const name of [line.name, ...line.toppings.map(topping => `Topping · ${topping.name}`)]) {
        totalsByName.set(name, (totalsByName.get(name) ?? 0) + line.quantity);
      }
    }
  }
  const chunks = [
    `${orders.length} đơn · Tổng giá trị đặt món ${money(sum)}`,
    ...(orders.length ? ['\nTổng số lượng', ...[...totalsByName].map(([name, count]) => `• ${count} × ${name}`), '\nChi tiết từng đơn'] : []),
  ];
  for (const order of orders) {
    chunks.push(`\n#${order.code} · ${order.customer} · ${money(order.total)}`);
    for (const line of order.lines) {
      const extras = line.toppings.length ? ` (+ ${line.toppings.map(topping => topping.name).join(', ')})` : '';
      chunks.push(`• ${line.quantity} × ${line.name}${extras}`);
    }
    if (order.note) chunks.push(`Ghi chú #${order.code} · ${order.note}`);
  }
  const pages = [''];
  for (const chunk of chunks) {
    const last = pages.length - 1;
    if (pages[last].length + chunk.length + 1 > 1850) pages.push(chunk.trimStart());
    else pages[last] += (pages[last] ? '\n' : '') + chunk;
  }
  return pages.map((page, index) => `NOA · Đơn ngày ${shortDate(date)} (${index + 1}/${pages.length})\n${page}`);
}

async function sendDaily(env, date) {
  if (!configured(env) || demo(env)) return;
  const db = env.DB;
  const found = await db.prepare('SELECT part FROM daily_messages WHERE order_date = ? LIMIT 1').bind(date).first();
  if (!found) {
    const parts = reportParts(date, await getOrders(db, date));
    await db.batch(parts.map((body, index) => db.prepare(`INSERT OR IGNORE INTO daily_messages
      (order_date, part, body) VALUES (?, ?, ?)`).bind(date, index + 1, body)));
  }

  const pending = await db.prepare(`SELECT part, body FROM daily_messages
    WHERE order_date = ? AND sent_at IS NULL ORDER BY part LIMIT 24`).bind(date).all();
  for (const message of pending.results) {
    const lease = crypto.randomUUID();
    const now = new Date();
    const until = new Date(now.getTime() + 120000).toISOString();
    const claim = await db.prepare(`UPDATE daily_messages SET lease = ?, leased_until = ?
      WHERE order_date = ? AND part = ? AND sent_at IS NULL AND (leased_until IS NULL OR leased_until < ?)`)
      .bind(lease, until, date, message.part, now.toISOString()).run();
    if (!claim.meta.changes) break;

    await zalo(env.ZALO_BOT_TOKEN, 'sendMessage', { chat_id: env.ZALO_CHAT_ID, text: message.body });
    await db.prepare(`UPDATE daily_messages SET sent_at = ?, lease = NULL, leased_until = NULL
      WHERE order_date = ? AND part = ? AND lease = ?`)
      .bind(new Date().toISOString(), date, message.part, lease).run();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      if (pathname === '/api/status' && request.method === 'GET') {
        const open = demo(env) || (configured(env) && shopTime().open);
        return json({ open, demo: demo(env), configured: demo(env) || configured(env) });
      }
      if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) {
        return problem('Yêu cầu không đến từ trang đặt món.', 403);
      }
      if (pathname === '/api/orders' && request.method === 'POST') return await saveOrder(request, env);
      if (pathname.startsWith('/api/admin/')) {
        if (!await authorized(request, env)) return problem('Mã quản trị chưa đúng.', 401);
        if (pathname === '/api/admin/orders' && request.method === 'GET') {
          const date = url.searchParams.get('date') || shopTime().date;
          if (!validDate(date)) return problem('Ngày chưa hợp lệ.', 400);
          return json({ date, orders: await getOrders(env.DB, date) });
        }
        if (pathname === '/api/admin/zalo-test' && request.method === 'POST') {
          if (!configured(env) || demo(env)) return problem('Chưa cấu hình bot Zalo đang chạy.', 503);
          await zalo(env.ZALO_BOT_TOKEN, 'sendMessage', {
            chat_id: env.ZALO_CHAT_ID, text: 'NOA · Bot đã kết nối. Đây là tin nhắn kiểm tra.',
          });
          return json({ ok: true });
        }
      }
      return problem('Không tìm thấy yêu cầu.', 404);
    } catch {
      return problem('Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.', 503);
    }
  },

  async scheduled(controller, env) {
    const time = shopTime(new Date(controller.scheduledTime));
    if (time.closedForDay) await sendDaily(env, time.date);
  },
};
