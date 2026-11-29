# Ledger Service

A double-entry ledger backend in Node.js, Express and PostgreSQL. It moves money
between accounts safely: no double charges, no overdrafts, no lost money.

## Why this project
Wallets and payment apps never overwrite a balance. They append entries and
derive the balance from them. This project implements that core, with the
problems that make it hard: retries and concurrent requests.

## Stack
Node.js, Express, PostgreSQL (hosted on Supabase), `pg`, Node's built-in test runner.

## Design decisions
- **Append-only, double-entry.** Every transfer writes a debit and a credit that
  cancel out. Entries are never edited. The balance is the sum of an account's entries.
- **Amounts are integers in paise.** Floats lose precision, which breaks the
  "sums to zero" guarantee.
- **Idempotency.** Each transfer needs an `Idempotency-Key`. The key is UNIQUE in
  the database. A retry returns the original result instead of moving money again,
  and the same key with a different request is rejected (409).
- **Row locking.** A transfer locks both accounts with `SELECT ... FOR UPDATE`,
  always in id order so opposite transfers cannot deadlock. Without the lock, two
  requests can read the same balance and both pass the check.
- **Layers.** Routes handle HTTP, the service holds the business rules, the
  repository holds the SQL.
- **The database enforces rules too.** Foreign keys and CHECK constraints
  reject bad data even if application code has a bug.

## Proof
Tests (`node --test tests/ledger.test.js`):
- Every transaction sums to zero, and so does the whole ledger.
- 50 parallel transfers from one account never overdraw it. With the lock removed,
  36 transfers succeeded when only 33 could fit, so the test caught the race.
- The same idempotency key sent 10 times moves money once.

## API
- `POST /transfers` with header `Idempotency-Key` and body `{ fromId, toId, amount }`.
  Returns 201 (new), 200 (replayed), 400, 404, 409, or 422.
- `GET /accounts/:id/balance`

## Run it
1. `npm install`
2. Run `src/db/schema.sql` in a Postgres database.
3. Create `.env` with `DATABASE_URL=...` (use a session-mode connection string).
4. `node src/app.js`

## Known limitations
- No authentication.
- No endpoints yet to create accounts or deposit (done with SQL).
- No transaction history endpoint or reversals yet.
- Tests run against the same database and leave their data behind.