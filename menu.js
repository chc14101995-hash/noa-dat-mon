const prices = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
export const money = amount => prices.format(amount);

export const groups = [
  { id: 'combo', name: 'Combo', description: 'Hai ly trong một combo' },
  { id: 'refresh', name: 'Đã khát 1', description: 'Trà, nước trái cây và sâm' },
  { id: 'milk', name: 'Đã khát 2', description: 'Trà sữa, trà trái cây và sữa chua' },
  { id: 'food', name: 'No bụng', description: 'Mỳ ly và trứng luộc muối tiêu' },
];

export const toppings = [
  { id: 'suong-sao', name: 'Sương sáo', price: 5000 },
  { id: 'hat-chia', name: 'Hạt chia', price: 3000 },
  { id: 'tran-chau', name: 'Trân châu trắng', price: 5000 },
  { id: 'dac', name: 'Đác', price: 10000 },
];

const groupItems = {
  combo: [
    ['combo-1', 'Combo bù muối, bù nước', 20, 'Chanh muối + trà đá khổng lồ'],
  ],
  refresh: [
    ['tra-tac', 'Trà tắc', 15], ['tra-chanh', 'Trà chanh', 15],
    ['chanh-muoi', 'Chanh muối', 15], ['chanh-da', 'Chanh đá', 15],
    ['soda-chanh', 'Soda chanh', 25], ['chanh-leo', 'Chanh leo', 20],
    ['cam-vat', 'Cam vắt', 20], ['da-me', 'Đá me', 15],
    ['tra-duong', 'Trà đường', 10], ['sam-thao-moc', 'Sâm thảo mộc', 10],
    ['sam-suong-sao', 'Sâm sương sáo, hạt chia', 18],
  ],
  milk: [
    ['tra-sua-nguyen-la', 'Trà sữa nguyên lá', 25],
    ['tra-sua-thai-xanh', 'Trà sữa Thái xanh', 25],
    ['tra-oi-hong', 'Trà ổi hồng', 25], ['tra-vai', 'Trà vải', 30],
    ['sua-bap', 'Sữa bắp', 15, 'Chai'], ['sua-chua-uong', 'Sữa chua uống', 15, 'Chai'],
    ['sua-chua-da', 'Sữa chua đá', 25], ['sua-chua-dac', 'Sữa chua đác thơm', 30],
    ['sua-chua-bich', 'Sữa chua bịch', 5, 'Bịch'],
  ],
  food: [
    ['my-ly', 'Mỳ ly', 15], ['my-xuc-xich', 'Mỳ ly xúc xích', 20],
    ['my-xuc-xich-trung', 'Mỳ ly xúc xích trứng', 25],
    ['hai-trung', 'Combo 2 trứng', 15, 'Trứng gà luộc muối tiêu'],
    ['ba-trung', 'Combo 3 trứng', 20, 'Trứng gà luộc muối tiêu'],
  ],
};

export const menu = Object.entries(groupItems).flatMap(([group, rows]) =>
  rows.map(([id, name, thousands, detail]) => {
    const drink = group === 'refresh' || group === 'milk';
    return { id, group, name, price: thousands * 1000, detail: detail || (drink ? 'Size L' : ''),
      hasToppings: drink && !detail };
  })
);

const itemById = new Map(menu.map(item => [item.id, item]));
const toppingById = new Map(toppings.map(topping => [topping.id, topping]));

export function priceLine(line) {
  const item = itemById.get(line?.id);
  const ids = line?.toppings;
  if (!item || !Array.isArray(ids) || ids.length > toppings.length || new Set(ids).size !== ids.length ||
      (!item.hasToppings && ids.length) || !ids.every(id => toppingById.has(id)) ||
      !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) return null;
  const extras = [...ids].sort().map(id => toppingById.get(id));
  const unitPrice = item.price + extras.reduce((sum, extra) => sum + extra.price, 0);
  return { id: item.id, name: item.name, quantity: line.quantity, toppings: extras, unitPrice,
    total: unitPrice * line.quantity };
}
