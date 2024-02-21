# AppendOnlyLedger: invariants and trust boundaries

- A real double-entry journal with signed integer RWF legs: debit positive, credit negative. Each POSTED journal has at least two legs and must sum **exactly zero**.
- Accounts have **no mutable balance column**. Member liability balances are derived as credits minus debits; cash assets are displayed as debits minus credits. A deferred database constraint prohibits member overdrafts.
- Journals are assembled inside one transaction and cannot remain DRAFT at commit. SQL triggers prevent edits/deletions of posted headers, all leg updates/deletions, insertion of late legs, account-identity mutation and ledger truncation.
- Corrections post a uniquely linked reversing journal; the database verifies exact account-wise negation of an original source. Neither source nor reversal is edited. Reversals that would overdraw a member reject; reversing a reversal is outside the API workflow.
- Ordered account locks plus PostgreSQL **SERIALIZABLE** isolation with bounded 40001/40P01 retries prevent simultaneous-withdrawal write skew. API tests race independent bookkeepers and verify one success, one invariant rejection and no negative balance.

## Data path

Next static export / Expo where provided → authenticated Nest routes → strict Zod validation → bound SQL → SERIALIZABLE transaction (real PostgreSQL) → deferred database checks → audit record and atomic commit. Portable PGlite serializes transaction callbacks; it is not a substitute for the separately executed real-PostgreSQL race tests.

The ledger substrate is copied into each standalone repository deliberately; no sibling-repository imports are needed for deployment. `src/server/ledger.ts` posts signed integer legs; `db/schema.sql` contains SQL constraints/triggers. `src/server/database.ts` retries serialization/deadlock failures up to five retries after the initial attempt, with jitter. Retried callbacks have DB-only side effects.

