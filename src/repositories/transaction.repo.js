async function createTransaction(client, idempotencyKey, requestHash) {
  const { rows } = await client.query(
    `INSERT INTO transactions (idempotency_key, request_hash)
     VALUES ($1, $2)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [idempotencyKey, requestHash]
  );
  return rows[0];   // undefined means this key was already used
}

async function findByKey(client, idempotencyKey) {
  const { rows } = await client.query(
    'SELECT id, request_hash FROM transactions WHERE idempotency_key = $1',
    [idempotencyKey]
  );
  return rows[0];
}

module.exports = { createTransaction, findByKey };