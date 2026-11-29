const crypto = require('crypto');
const pool = require('../db/pool');
const accountRepo = require('../repositories/account.repo');
const txnRepo = require('../repositories/transaction.repo');
const entryRepo = require('../repositories/entry.repo');

class AppError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function transfer({ idempotencyKey, fromId, toId, amount }) {
  // rules that need no database
  if (!idempotencyKey) throw new AppError('MISSING_KEY', 'Idempotency key required');
  if (!Number.isInteger(amount) || amount <= 0) throw new AppError('BAD_AMOUNT', 'Amount must be a positive integer (paise)');
  if (fromId === toId) throw new AppError('SAME_ACCOUNT', 'Cannot transfer to the same account');

  const requestHash = crypto.createHash('sha256')
    .update(JSON.stringify({ fromId, toId, amount })).digest('hex');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. idempotency: have we seen this key?
    const created = await txnRepo.createTransaction(client, idempotencyKey, requestHash);
    if (!created) {
      const existing = await txnRepo.findByKey(client, idempotencyKey);
      if (existing.request_hash !== requestHash) {
        throw new AppError('KEY_REUSED', 'Idempotency key was used with a different request');
      }
      await client.query('COMMIT');
      return { transactionId: existing.id, replayed: true };
    }

    // 2. lock both accounts (sorted by id inside lockAccounts)
    const accounts = await accountRepo.lockAccounts(client, [fromId, toId]);
    if (accounts.length !== 2) throw new AppError('ACCOUNT_NOT_FOUND', 'Account not found');
    const sender = accounts.find((a) => a.id === fromId);

    // 3. balance check
    const balance = await accountRepo.getBalance(client, fromId);
    if (!sender.allow_negative && balance < amount) {
      throw new AppError('INSUFFICIENT_FUNDS', 'Insufficient funds');
    }

    // 4. write the two entries
    await entryRepo.insertEntry(client, created.id, fromId, 'DEBIT', amount);
    await entryRepo.insertEntry(client, created.id, toId, 'CREDIT', amount);

    await client.query('COMMIT');
    return { transactionId: created.id, replayed: false };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { transfer, AppError };