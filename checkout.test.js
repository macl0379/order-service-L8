const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateCart, snapshot } = require('./checkout');

const customerId = 'b0a7a5de-8adf-4eac-ab12-765943221234';
const requestId = 'b0a7a5de-8adf-4eac-ab12-765943221235';
const body = items => ({ customerId, requestId, items });
const product = {
  id: 1, name: 'Laptop', is_active: true, stock_quantity: 5,
  price_cents: 89999, category_id: 1, sub_category_id: 2
};
const categories = [
  { id: 1, name: 'Computers', is_active: true, parent_category_id: null },
  { id: 2, name: 'Laptops', is_active: true, parent_category_id: 1 }
];
const cart = () => validateCart(body([{ productId: 1, quantity: 2 }]));

test('uses server catalogue price, not price supplied by browser', () => {
  const validated = validateCart(body([{ productId: 1, quantity: 2, price_cents: 1 }]));
  assert.deepEqual(validated.items, [{ productId: 1, quantity: 2 }]);
  const order = snapshot(validated, [product], categories);
  assert.equal(order.id, requestId);
  assert.equal(order.status, 'pending');
  assert.equal(order.version, 1);
  assert.equal(order.currency, 'CAD');
  assert.equal(order.subtotalCents, 179998);
  assert.equal(order.items[0].categoryId, 1);
  assert.equal(order.items[0].subcategoryId, 2);
  assert.equal(order.items[0].unitPriceCents, 89999);
  assert.equal(order.items[0].lineTotalCents, 179998);
});

test('rejects invalid and duplicate cart items', () => {
  for (const items of [
    [], [{productId:1, quantity:0}], [{productId:1, quantity:21}],
    [{productId:1, quantity:1.5}], [{productId:'1', quantity:1}],
    [{productId:1, quantity:1}, {productId:1, quantity:2}]
  ]) assert.throws(() => validateCart(body(items)));
  assert.throws(() => validateCart({...body([{productId:1, quantity:1}]), requestId:'invalid'}));
});

test('rejects missing, inactive, insufficient stock and invalid prices', () => {
  for (const p of [
    undefined, {...product, is_active:false}, {...product, stock_quantity:1},
    {...product, price_cents:-1}, {...product, price_cents:1.5},
    {...product, id:2}
  ]) assert.throws(() => snapshot(cart(), [p], categories));
});

test('rejects mismatched category hierarchy', () => {
  assert.throws(() => snapshot(cart(), [product],
    [categories[0], {...categories[1], parent_category_id:9}]));
});

test('calculates subtotal across multiple line items', () => {
  const second = {...product, id:2, price_cents:2500};
  const validated = validateCart(body([{productId:1, quantity:2}, {productId:2, quantity:3}]));
  const order = snapshot(validated, [product, second], categories);
  assert.equal(order.subtotalCents, 187498);
  assert.equal(order.items.length, 2);
});
