const pool = require('../db/pool');
const accountRepo = require('../repositories/account.repo');
const { AppError } = require('./transfer.service');

async function getAccountBalance(accountId) {
  const account = await accountRepo.getAccountById(pool, accountId);
  if (!account) throw new AppError('ACCOUNT_NOT_FOUND', 'Account not found');
  const balance = await accountRepo.getBalance(pool, accountId);
  return { accountId: account.id, name: account.name, balance };
}

module.exports = { getAccountBalance };