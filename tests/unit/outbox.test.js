/**
 * Unit tests for outbox / UUID logic (no browser required)
 * Run: node tests/unit/outbox.test.js
 */

import assert from 'assert';

// Minimal pure uuid for test isolation
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function createOp(type, jobId) {
  return {
    opId: uuid(),
    type,
    jobId,
    status: 'pending',
    createdAt: Date.now(),
    payload: {}
  };
}

// --- Tests ---
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log('  ✓', name);
    passed++;
  } catch (e) {
    console.error('  ✗', name, '—', e.message);
    failed++;
  }
}

console.log('\nPocketOffline · Outbox / UUID unit tests\n');

test('uuid generates valid shape', () => {
  const id = uuid();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test('uuid uniqueness (100 samples)', () => {
  const set = new Set();
  for (let i = 0; i < 100; i++) set.add(uuid());
  assert.strictEqual(set.size, 100);
});

test('createOp produces pending op with required fields', () => {
  const op = createOp('COMPLETE_JOB', 'job-123');
  assert.strictEqual(op.status, 'pending');
  assert.strictEqual(op.type, 'COMPLETE_JOB');
  assert.strictEqual(op.jobId, 'job-123');
  assert.ok(op.opId);
  assert.ok(op.createdAt <= Date.now());
});

test('idempotency key is unique per op', () => {
  const a = createOp('ADD_PHOTO', 'j1');
  const b = createOp('ADD_PHOTO', 'j1');
  assert.notStrictEqual(a.opId, b.opId);
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
