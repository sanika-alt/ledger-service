const pool = require('./db/pool');
const { getAccountByName, getBalance } = require('./repositories/account.repo');

(async () => {
  const account = await getAccountByName(pool, 'arshad');
  console.log(account);
  console.log('balance:', await getBalance(pool, account.id));
  await pool.end();
})();