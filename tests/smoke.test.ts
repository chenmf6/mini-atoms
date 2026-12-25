import test from 'node:test';
import assert from 'node:assert/strict';

test('node strip-types 测试通路可用', () => {
  const sum = (a: number, b: number): number => a + b;
  assert.equal(sum(1, 2), 3);
});
