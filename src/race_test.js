require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function safeTransfer(label, from, to, amount) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // THE FIX: lock the sender's account. The second request waits here.
    await client.query('SELECT id FROM accounts WHERE name = $1 FOR UPDATE', [from]);

    const { rows } = await client.query(
      `SELECT COALESCE(SUM(CASE WHEN e.direction='CREDIT' THEN e.amount ELSE -e.amount END),0)::bigint AS bal
       FROM ledger_entries e JOIN accounts a ON a.id = e.account_id WHERE a.name = $1`, [from]);
    const bal = Number(rows[0].bal);
    console.log(label, 'saw balance', bal);

    await sleep(2000);

    if (bal >= amount) {
      const t = await client.query(
        `INSERT INTO transactions (idempotency_key, request_hash) VALUES ($1,'x') RETURNING id`,
        [`race-${label}-${Date.now()}`]);
      await client.query(
        `INSERT INTO ledger_entries (transaction_id, account_id, direction, amount)
         VALUES ($1,(SELECT id FROM accounts WHERE name=$2),'DEBIT',$4),
                ($1,(SELECT id FROM accounts WHERE name=$3),'CREDIT',$4)`,
        [t.rows[0].id, from, to, amount]);
      console.log(label, 'transferred');
    } else {
      console.log(label, 'rejected');
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

(async () => {
  await Promise.all([
    safeTransfer('A', 'arshad', 'Sanika', 30000),
    safeTransfer('B', 'arshad', 'Sanika', 30000),
  ]);
  await pool.end();
})();