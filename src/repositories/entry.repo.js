async function insertEntry(client, transactionId, accountId, direction, amount) {
  await client.query(
    `INSERT INTO ledger_entries (transaction_id, account_id, direction, amount)
     VALUES ($1, $2, $3, $4)`,
    [transactionId, accountId, direction, amount]
  );
}

module.exports = { insertEntry };