const pool = require('./db/pool');
const { createTransaction, findByKey } = require('./repositories/transaction.repo');

(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    console.log('first :', await createTransaction(client, 'repo-test-1', 'abc'));
    console.log('second:', await createTransaction(client, 'repo-test-1', 'abc'));
    console.log('find  :', await findByKey(client, 'repo-test-1'));
  } finally {
    await client.query('ROLLBACK');   // undo, so no test data is left behind
    client.release();
    await pool.end();
  }
})();