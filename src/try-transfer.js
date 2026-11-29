const pool = require('./db/pool');
const { getAccountByName } = require('./repositories/account.repo');
const { transfer } = require('./services/transfer.service');

(async () => {
  const a = await getAccountByName(pool, 'arshad');
  const s = await getAccountByName(pool, 'Sanika');
  const key = 'svc-' + Date.now();

  const run = async (label, args) => {
    try {
      console.log(label, await transfer(args));
    } catch (e) {
      console.log(label, 'ERROR', e.code, '-', e.message);
    }
  };

  await run('1 normal    ', { idempotencyKey: key, fromId: a.id, toId: s.id, amount: 5000 });
  await run('2 same key  ', { idempotencyKey: key, fromId: a.id, toId: s.id, amount: 5000 });
  await run('3 key reused', { idempotencyKey: key, fromId: a.id, toId: s.id, amount: 9999 });
  await run('4 too much  ', { idempotencyKey: key + 'b', fromId: a.id, toId: s.id, amount: 99999999 });
  await run('5 bad amount', { idempotencyKey: key + 'c', fromId: a.id, toId: s.id, amount: -5 });

  await pool.end();
})();