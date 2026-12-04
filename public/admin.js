import { money } from './menu.js';

const $ = id => document.getElementById(id);
const regionalDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
const regionalTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', timeStyle: 'short' });
$('date').value = regionalDate.format(new Date());

async function ask(pathname, method = 'GET') {
  const response = await fetch(pathname, {
    method,
    headers: { Authorization: `Bearer ${$('key').value.trim()}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(16000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

function paragraph(text) {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}

function showOrder(order) {
  const card = document.createElement('article');
  card.className = 'order-card';
  card.style.cssText = 'position:static;margin-bottom:10px';
  const title = document.createElement('h3');
  title.textContent = `#${order.code} · ${order.customer} · ${money(order.total)}`;
  const time = regionalTime.format(new Date(order.created_at));
  card.append(title, paragraph(order.phone ? `${time} · ${order.phone}` : time));
  const list = document.createElement('ul');
  for (const line of order.lines) {
    const item = document.createElement('li');
    const extras = line.toppings.map(topping => topping.name).join(', ');
    item.textContent = `${line.quantity} × ${line.name}${extras ? ` (+ ${extras})` : ''}`;
    list.append(item);
  }
  card.append(list);
  if (order.note) card.append(paragraph(`Ghi chú · ${order.note}`));
  return card;
}

$('lookup').addEventListener('submit', async event => {
  event.preventDefault();
  $('orders').replaceChildren();
  $('result').textContent = 'Đang tải…';
  try {
    const { orders } = await ask(`./api/admin/orders?date=${encodeURIComponent($('date').value)}`);
    const total = orders.reduce((sum, order) => sum + order.total, 0);
    $('result').textContent = `${orders.length} đơn · Tổng giá trị đặt món ${money(total)}`;
    $('orders').replaceChildren(...orders.map(showOrder));
  } catch (error) {
    $('result').textContent = error.message;
  }
});

$('test').addEventListener('click', async () => {
  if (!$('key').reportValidity()) return;
  $('test').disabled = true;
  $('result').textContent = 'Đang gửi thử…';
  try {
    await ask('./api/admin/zalo-test', 'POST');
    $('result').textContent = 'Zalo đã nhận yêu cầu gửi tin nhắn kiểm tra.';
  } catch (error) {
    $('result').textContent = error.message;
  } finally {
    $('test').disabled = false;
  }
});
