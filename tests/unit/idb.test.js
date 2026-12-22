/**
 * Lightweight structural tests for data model
 * (Full IndexedDB tests require browser or fake-indexeddb)
 */

import assert from 'assert';

function validateJob(job) {
  const required = ['id', 'title', 'status', 'syncStatus', 'createdAt', 'updatedAt'];
  for (const k of required) {
    if (!(k in job)) throw new Error(`Missing field: ${k}`);
  }
  if (!Array.isArray(job.checklist)) throw new Error('checklist must be array');
  if (typeof job.form !== 'object') throw new Error('form must be object');
  return true;
}

function validateOutboxOp(op) {
  const required = ['opId', 'type', 'status', 'createdAt'];
  for (const k of required) {
    if (!(k in op)) throw new Error(`Missing field: ${k}`);
  }
  if (!['pending', 'synced', 'failed'].includes(op.status)) {
    throw new Error('invalid status');
  }
  return true;
}

let passed = 0, failed = 0;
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

console.log('\nPocketOffline · Data model validation tests\n');

test('valid job passes', () => {
  validateJob({
    id: 'x', title: 'T', status: 'open', syncStatus: 'local',
    checklist: [], form: {}, createdAt: 1, updatedAt: 1
  });
});

test('job missing id fails', () => {
  assert.throws(() => validateJob({ title: 'T', status: 'open', syncStatus: 'local', checklist: [], form: {}, createdAt: 1, updatedAt: 1 }));
});

test('valid outbox op passes', () => {
  validateOutboxOp({ opId: 'a', type: 'COMPLETE_JOB', status: 'pending', createdAt: 1 });
});

test('invalid status fails', () => {
  assert.throws(() => validateOutboxOp({ opId: 'a', type: 'X', status: 'weird', createdAt: 1 }));
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
