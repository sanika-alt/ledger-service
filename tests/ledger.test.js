const { test, after } = require('node:test');
const assert = require('node:assert');
const pool = require('../src/db/pool');
const { transfer } = require('../src/services/transfer.service');
const { getBalance } = require('../src/repositories/account.repo');

const SIGNED = `CASE WHEN direction = 'CREDIT' THEN amount ELSE -amount END`;
let counter = 0;
const uniqueKey = (prefix) => `${prefix}-${Date.now()}-${counter++}`;

async function createAccount(name, allowNegative = false) {
  const { rows } = await pool.query(
    'INSERT INTO accounts (name, allow_negative) VALUES ($1, $2) RETURNING id',
    [`${name}-${Date.now()}-${counter++}`, allowNegative]
  );
  return rows[0].id;
}

// money enters the system from a "bank" account that is allowed to go negative
async function fund(toId, amount) {
  const bankId = await createAccount('test-bank', true);
  await transfer({ idempotencyKey: uniqueKey('fund'), fromId: bankId, toId, amount });
}

after(async () => {
  await pool.end();
});

test('concurrency: 50 parallel transfers never overdraw an account', async () => {
  const sender = await createAccount('sender');
  const receiver = await createAccount('receiver');
  await fund(sender, 10000);                       // Rs 100.00

  const results = await Promise.allSettled(
    Array.from({ length: 50 }, () =>
      transfer({ idempotencyKey: uniqueKey('c'), fromId: sender, toId: receiver, amount: 300 })
    )
  );

  const ok = results.filter((r) => r.status === 'fulfilled');
  const failed = results.filter((r) => r.status === 'rejected');
  const unexpected = failed.filter((r) => r.reason.code !== 'INSUFFICIENT_FUNDS');
  console.log('unexpected failures:', unexpected.length,
  [...new Set(unexpected.map((r) => r.reason.code + ' ' + r.reason.message))]);
  assert.strictEqual(unexpected.length, 0);
  assert.strictEqual(ok.length, 33);                                       // 33 x 300 = 9900 fits in 10000
  assert.strictEqual(await getBalance(pool, sender), 10000 - ok.length * 300);
  assert.strictEqual(await getBalance(pool, receiver), ok.length * 300);
  assert.ok((await getBalance(pool, sender)) >= 0);                        // never negative
});

test('idempotency: the same key sent 10 times moves money once', async () => {
  const sender = await createAccount('sender');
  const receiver = await createAccount('receiver');
  await fund(sender, 10000);

  const key = uniqueKey('same');
  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      transfer({ idempotencyKey: key, fromId: sender, toId: receiver, amount: 500 })
    )
  );

  assert.strictEqual(results.filter((r) => !r.replayed).length, 1);  // exactly one real transfer
  assert.strictEqual(results.filter((r) => r.replayed).length, 9);   // nine replays
  assert.strictEqual(new Set(results.map((r) => r.transactionId)).size, 1);  // all same id
  assert.strictEqual(await getBalance(pool, sender), 9500);          // charged once
  assert.strictEqual(await getBalance(pool, receiver), 500);
});

test('every transaction sums to zero', async () => {
  const { rows } = await pool.query(
    `SELECT transaction_id, SUM(${SIGNED})::bigint AS total
     FROM ledger_entries
     GROUP BY transaction_id
     HAVING SUM(${SIGNED}) <> 0`
  );
  assert.deepStrictEqual(rows, []);
});

test('the whole ledger sums to zero', async () => {
  const { rows } = await pool.query(
    `SELECT COALESCE(SUM(${SIGNED}), 0)::bigint AS total FROM ledger_entries`
  );
  assert.strictEqual(Number(rows[0].total), 0);
});