async function getAccountByName(client, name) {
  const { rows } = await client.query(
    'SELECT id, name, allow_negative FROM accounts WHERE name = $1',
    [name]
  );
  return rows[0];
}

async function getAccountById(client, id) {
  const { rows } = await client.query(
    'SELECT id, name, allow_negative FROM accounts WHERE id = $1',
    [id]
  );
  return rows[0];
}


async function getBalance(client, accountId) {
  const { rows } = await client.query(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE -amount END), 0)::bigint AS balance
     FROM ledger_entries WHERE account_id = $1`,
    [accountId]
  );
  return Number(rows[0].balance);
}

// Locks the given accounts, always in the same order (by id),
// so two opposite transfers can never deadlock each other.
async function lockAccounts(client, ids) {
  const { rows } = await client.query(
    `SELECT id, allow_negative FROM accounts
     WHERE id = ANY($1) ORDER BY id FOR UPDATE`,
    [ids]
  );
  return rows;
}

module.exports = { getAccountByName, getAccountById, getBalance, lockAccounts };