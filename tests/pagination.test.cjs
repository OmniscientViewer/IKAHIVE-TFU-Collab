const test = require('node:test');
const assert = require('node:assert/strict');
const { PAGE_SIZE, pageWindow, pageItems } = require('../app/src/main/assets/archive/pagination.js');
test('preview content spans two pages with no overlap', () => {
  assert.equal(PAGE_SIZE, 8);
  assert.deepEqual(pageWindow(12, 1), {page:1,pages:2,start:0,end:8});
  assert.deepEqual(pageWindow(12, 2), {page:2,pages:2,start:8,end:12});
  assert.deepEqual(pageWindow(18, 3), {page:3,pages:3,start:16,end:18});
});
test('filtering or stale pages never produce an out-of-range result', () => {
  assert.deepEqual(pageWindow(0, 8), {page:1,pages:1,start:0,end:0});
  assert.deepEqual(pageWindow(3, 8), {page:1,pages:1,start:0,end:3});
  assert.equal(pageWindow(24, 0).page, 1);
  assert.equal(pageWindow(24, 99).page, 3);
});
test('page control lists are complete for short lists and compact for long lists', () => {
  assert.deepEqual(pageItems(2, 4), [1,2,3,4]);
  assert.deepEqual(pageItems(8, 20), [1,'…',7,8,9,'…',20]);
  assert.deepEqual(pageItems(1, 20), [1,2,3,4,5,'…',20]);
  assert.deepEqual(pageItems(20, 20), [1,'…',16,17,18,19,20]);
});
