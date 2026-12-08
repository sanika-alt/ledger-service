# Ledger Service

A double-entry wallet ledger backend in Node.js, Express and PostgreSQL. It moves
money between accounts safely: no double charges on retries, no overdrafts under
concurrent requests, and no money created or lost.

## Why this project
Payment apps never overwrite a balance. They append entries and work out the
balance from them. This project builds that core, including the two things that
make it hard: retried requests and concurrent requests.

## Stack
Node.js, Express, PostgreSQL (hosted on Supabase), `pg`, Node's built-in test runner.

## How it works
- **Append-only, double-entry.** Every transfer writes a debit and a credit that
  cancel out. Entries are never edited. An account's balance is the sum of its entries.
- **Amounts are integers in paise.** Floats can't store most decimals exactly, which
  would break the rule that everything sums to zero.
- **Atomic transfers.** A transfer runs inside one database transaction. If any step
  fails, everything is rolled back.
- **Idempotency.** Each transfer needs an `Idempotency-Key` header. The key is UNIQUE
  in the database, so a retry returns the original result and moves no money. A hash
  of the request is stored too, so the same key with a different request is rejected (409).
- **Row locking.** A transfer locks both accounts with `SELECT ... FOR UPDATE`, always
  in id order so two opposite transfers can't deadlock. Without the lock, two
  concurrent requests can read the same balance and both pass the check.
- **Layers.** Routes handle HTTP, the service holds the business rules, the repository
  holds the SQL.
- **The database enforces rules too.** Foreign keys, CHECK constraints and NOT NULL
  reject bad data even if application code has a bug.

## Proof
Run `node --test tests/ledger.test.js`:
- Every transaction sums to zero, and so does the whole ledger.
- 50 parallel transfers from one account never overdraw it. With the lock removed,
  36 transfers were approved where only 33 could fit, so the test caught the race.
- The same idempotency key sent 10 times moves money once.

`src/race_test.js` is a small script that reproduces the race condition with and
without the lock.

## API
**POST /transfers**
- Header: `Idempotency-Key: <unique string>`
- Body: `{ "fromId": "<uuid>", "toId": "<uuid>", "amount": 1000 }` (amount in paise)
- Responses: `201` new transfer, `200` replay of an earlier request, `400` bad input,
  `404` account not found, `409` key reused with a different request,
  `422` insufficient funds

**GET /accounts/:id/balance**
- Response: `{ "accountId": "...", "name": "...", "balance": 4000 }`
- Responses: `200`, `400` id is not a UUID, `404` account not found

## Run it locally
1. `npm install`
2. Create a PostgreSQL database and run `src/db/schema.sql` in it.
3. Create a `.env` file with `DATABASE_URL=<your connection string>`.
   If you use Supabase, use the session pooler string. A transfer needs one
   connection for its whole transaction.
4. Start the server with `node src/app.js` (it listens on port 3000).
5. Create accounts with SQL. A "bank" account that is allowed to go negative is
   the source of money:
   ```sql
   INSERT INTO accounts (name, allow_negative) VALUES ('bank', true), ('alice', false), ('bob', false);
   SELECT id, name FROM accounts;
   ```
6. Fund an account by transferring from the bank, then check balances with the endpoints above.

**Running the tests** needs your own database set up as above. The tests create
their own accounts and leave their data behind, so use a throwaway database.
If you use a free-tier database, it may pause after inactivity, so restore it
before running anything.

## Known limitations
- No authentication, so don't expose it publicly with real money.
- No endpoints yet to create accounts or deposit (done with SQL).
- No transaction history endpoint and no reversals yet.
- Tests run against the real database instead of a separate test database.