import { money } from './menu.js';
import { demoDate, readDemoOrders } from './demo-orders.js';

const $ = id => document.getElementById(id);
const login = $('demo-login');
const dashboard = $('dashboard');
const dateInput = $('report-date');
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', timeStyle: 'short' });
dateInput.value = demoDate();

function textCell(value) {
  const cell = document.createElement('td');
  cell.textContent = value;
  return cell;
}

function orderRow(order, quantity) {
  const row = document.createElement('tr');
  const details = document.createElement('td');
  const list = document.createElement('ul');
  for (const line of order.lines) {
    const item = document.createElement('li');
    const toppings = line.toppings.map(topping => topping.name).join(', ');
    item.textContent = `${line.quantity} × ${line.name}${toppings ? ` (+ ${toppings})` : ''}`;
    list.append(item);
  }
  details.append(list);
  row.append(textCell(`#${order.code} · ${timeFormat.format(new Date(order.placedAt))}`),
    textCell(order.customer), details, textCell(quantity), textCell(money(order.total)));
  return row;
}

function renderReport() {
  if (dashboard.hidden) return;
  let orders;
  let notice = 'Chưa có đơn thử trong ngày này. Hãy đặt thử một đơn để xem dữ liệu.';
  try {
    orders = readDemoOrders(dateInput.value || demoDate());
  } catch {
    orders = [];
    notice = 'Không đọc được đơn thử đã lưu trên trình duyệt này.';
  }

  const totalsByItem = new Map();
  let itemCount = 0;
  let orderTotal = 0;
  const orderRows = orders.map(order => {
    let quantity = 0;
    for (const line of order.lines) {
      quantity += line.quantity;
      totalsByItem.set(line.name, (totalsByItem.get(line.name) ?? 0) + line.quantity);
    }
    itemCount += quantity;
    orderTotal += order.total;
    return orderRow(order, quantity);
  });
  const itemRows = [...totalsByItem]
    .sort(([a, first], [b, second]) => second - first || a.localeCompare(b, 'vi'))
    .map(([name, count]) => {
      const row = document.createElement('tr');
      row.append(textCell(name), textCell(count));
      return row;
    });

  $('order-count').textContent = orders.length;
  $('item-count').textContent = itemCount;
  $('order-total').textContent = money(orderTotal);
  $('order-rows').replaceChildren(...orderRows);
  $('item-rows').replaceChildren(...itemRows);
  $('empty-report').textContent = notice;
  $('empty-report').hidden = orders.length > 0;
  $('report-tables').hidden = orders.length === 0;
}

login.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(login);
  if (fields.get('username').trim() !== 'admin' || fields.get('password') !== '123456') {
    $('login-error').textContent = 'Tài khoản hoặc mật khẩu chưa đúng.';
    return;
  }
  $('login-error').textContent = '';
  login.reset();
  login.hidden = true;
  dashboard.hidden = false;
  renderReport();
  $('report-title').focus();
});

$('logout').addEventListener('click', () => {
  dashboard.hidden = true;
  login.hidden = false;
  login.elements.username.focus();
});
dateInput.addEventListener('change', renderReport);
window.addEventListener('storage', renderReport);
