import { groups, menu, money, priceLine, toppings } from './menu.js';

const $ = id => document.getElementById(id);
const cart = new Map();
const checkout = $('checkout');
const dialog = $('customize');
let activeItem;
let category = 'all';
let status;
let sending = false;
let attempt;

function renderMenu() {
  $('categories').replaceChildren(...[{ id: 'all', name: 'Tất cả' }, ...groups].map(group => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = group.name;
    button.setAttribute('aria-pressed', group.id === category);
    button.addEventListener('click', () => {
      category = group.id;
      renderMenu();
      $('categories').querySelector('[aria-pressed="true"]').focus();
    });
    return button;
  }));
  $('menu-items').innerHTML = groups.filter(group => category === 'all' || group.id === category)
    .map(group => `<section class="menu-section"><h3>${group.name}</h3><p class="muted">${group.description}</p><div class="items">${menu.filter(item => item.group === group.id)
      .map(item => `<div class="item"><div><strong>${item.name}</strong>${item.detail ? `<small>${item.detail}</small>` : ''}</div><button type="button" data-add="${item.id}" aria-label="Thêm ${item.name}, ${money(item.price)}">${item.price / 1000}k&nbsp; +</button></div>`).join('')}</div></section>`).join('');
}

function renderCart() {
  const lines = [...cart.values()].map(priceLine);
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  $('count').textContent = $('mobile-count').textContent = `${quantity} món`;
  $('total').textContent = $('mobile-total').textContent = money(total);
  $('mobile-cart').hidden = !quantity;
  checkout.hidden = !quantity;
  $('submit').disabled = sending || !status?.open;
  $('cart').innerHTML = lines.length ? lines.map((line, index) =>
    `<div class="cart-line"><h3>${line.name}</h3>${line.toppings.length ? `<p class="muted">${line.toppings.map(x => x.name).join(', ')}</p>` : ''}
    <div class="cart-row"><div class="steps"><button type="button" data-step="-1" data-index="${index}" aria-label="Bớt ${line.name}" ${sending ? 'disabled' : ''}>−</button><span>${line.quantity}</span><button type="button" data-step="1" data-index="${index}" aria-label="Thêm ${line.name}" ${sending || line.quantity >= 20 || quantity >= 60 ? 'disabled' : ''}>+</button></div><strong>${money(line.total)}</strong></div></div>`).join('') :
    '<p class="muted">Chọn món từ thực đơn để bắt đầu.</p>';
}

function feedback(text, error = false) {
  $('feedback').textContent = text;
  $('feedback').classList.toggle('error', error);
}

function add(id, extras = []) {
  if (sending) return;
  const key = JSON.stringify([id, extras]);
  const line = cart.get(key);
  if ([...cart.values()].reduce((sum, item) => sum + item.quantity, 0) >= 60 || (line?.quantity ?? 0) >= 20 || (!line && cart.size >= 25)) {
    feedback('Đơn đã đạt giới hạn số lượng.', true);
    return;
  }
  cart.set(key, { id, toppings: extras, quantity: (line?.quantity ?? 0) + 1 });
  feedback('');
  renderCart();
}

function selectedToppings() {
  return new FormData($('custom-form')).getAll('topping').sort();
}

function updateCustomPrice() {
  const line = priceLine({ id: activeItem.id, toppings: selectedToppings(), quantity: 1 });
  $('custom-add').textContent = `Thêm vào đơn · ${money(line.total)}`;
}

$('menu-items').addEventListener('click', event => {
  const id = event.target.closest('button[data-add]')?.dataset.add;
  if (!id || sending) return;
  const item = menu.find(row => row.id === id);
  if (!item.hasToppings) return add(id);
  activeItem = item;
  $('custom-title').textContent = item.name;
  $('custom-meta').textContent = `${item.detail} · ${money(item.price)}`;
  $('topping-list').innerHTML = '<legend>Thêm topping</legend>' + toppings.map(extra =>
    `<label><input type="checkbox" name="topping" value="${extra.id}">${extra.name}<span>+${money(extra.price)}</span></label>`).join('');
  dialog.returnValue = '';
  updateCustomPrice();
  dialog.showModal();
});
$('custom-form').addEventListener('change', updateCustomPrice);
dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'add') add(activeItem.id, selectedToppings());
});
$('feature-add').addEventListener('click', () => add('combo-1'));
$('cart').addEventListener('click', event => {
  const button = event.target.closest('button[data-step]');
  if (!button || sending) return;
  const [key, line] = [...cart][Number(button.dataset.index)];
  if (button.dataset.step === '1') add(line.id, line.toppings);
  else {
    if (--line.quantity === 0) cart.delete(key);
    feedback('');
    renderCart();
  }
  $('cart').querySelector(`button[data-index="${button.dataset.index}"][data-step="${button.dataset.step}"]:not([disabled])`)?.focus();
});

async function loadStatus() {
  try {
    const response = await fetch('./api/status', { cache: 'no-store' });
    if (!response.ok) throw Error();
    status = await response.json();
    $('demo-banner').hidden = !status.demo;
    $('shop-status').textContent = status.open ? 'Đang nhận đơn'
      : status.configured ? 'Ngoài giờ nhận đơn' : 'Quán chưa bật đặt món trực tuyến';
  } catch {
    status = null;
    $('shop-status').textContent = 'Chưa kết nối đặt món';
  }
  $('submit').disabled = sending || !status?.open;
}

checkout.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending || !cart.size || !status?.open) return;
  const payload = { ...Object.fromEntries(new FormData(checkout)), lines: [...cart.values()] };
  const body = JSON.stringify(payload);
  if (attempt?.body !== body) attempt = { body, id: crypto.randomUUID() };
  sending = true;
  renderCart();
  feedback('Đang gửi đơn…');
  try {
    const response = await fetch('./api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, requestId: attempt.id }),
      signal: AbortSignal.timeout(16000),
    });
    const result = await response.json();
    if (!response.ok) {
      feedback(result.error ?? 'Chưa gửi được đơn. Vui lòng thử lại.', true);
      if (result.code === 'closed') await loadStatus();
      return;
    }
    cart.clear();
    checkout.reset();
    attempt = null;
    feedback(`${status?.demo ? 'Đã lưu đơn thử' : 'NOA đã nhận đơn'} #${result.code} · ${money(result.total)}. Nhận món và thanh toán tại quầy.`);
  } catch {
    feedback('Chưa xác nhận được đơn. Giữ nguyên thông tin và bấm gửi lại để tránh tạo đơn trùng.', true);
  } finally {
    sending = false;
    renderCart();
  }
});

renderMenu();
renderCart();
loadStatus();
setInterval(loadStatus, 60000);
