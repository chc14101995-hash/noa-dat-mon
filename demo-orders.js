const orderPrefix = 'noa-pages-demo-order:';
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });

export const sampleCustomers = ['Khách mẫu An', 'Khách mẫu Bình', 'Khách mẫu Chi'];
export const demoDate = (date = new Date()) => dateFormat.format(date);

export function saveDemoOrder(customer, lines, total) {
  if (!sampleCustomers.includes(customer)) throw Error('Tên mẫu không hợp lệ.');
  const now = new Date();
  const id = crypto.randomUUID();
  const order = { code: id.slice(0, 8).toUpperCase(), customer, lines, total,
    placedAt: now.toISOString(), date: demoDate(now) };
  localStorage.setItem(orderPrefix + id, JSON.stringify(order));
}

export function readDemoOrders(date) {
  return Object.keys(localStorage).filter(key => key.startsWith(orderPrefix))
    .map(key => JSON.parse(localStorage.getItem(key)))
    .filter(order => order?.date === date)
    .sort((a, b) => b.placedAt.localeCompare(a.placedAt));
}
