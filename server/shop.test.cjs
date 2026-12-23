const test = require('node:test');
const assert = require('node:assert/strict');
const { catalog, account, isSubscriber } = require('./dist/game/shop.js');

test('shop catalog and empty account are safe', () => {
  assert.deepEqual(Object.keys(catalog), ['club', 'halo', 'card', 'neon']);
  const profile = account('shop-test-user');
  assert.deepEqual(profile.owned, []);
  assert.equal(isSubscriber('shop-test-user'), false);
});
