# AppendOnlyLedger: invariants and trust boundaries

- A real double-entry journal with signed integer RWF legs: debit positive, credit negative. Each POSTED journal has at least two legs and must sum **exactly zero**.
- Accounts have **no mutable balance column**. Member liability balances are derived as credits minus debits; cash assets are displayed as debits minus credits. A deferred database constraint prohibits member overdrafts.
- Journals are assembled inside one transaction and cannot remain DRAFT at commit. SQL triggers prevent edits/deletions of posted headers, all leg updates/deletions, insertion of late legs, account-identity mutation and ledger truncation.
- Corrections post a uniquely linked reversing journal; the database verifies exact account-wise negation of an original source. Neither source nor reversal is edited. Reversals that would overdraw a member reject; reversing a reversal is outside the API workflow.
- Ordered account locks plus PostgreSQL **SERIALIZABLE** isolation with bounded 40001/40P01 retries prevent simultaneous-withdrawal write skew. API tests race independent bookkeepers and verify one success, one invariant rejection and no negative balance.

## Data path

Next static export / Expo where provided → authenticated Nest routes → strict Zod validation → bound SQL → SERIALIZABLE transaction (real PostgreSQL) → deferred database checks → audit record and atomic commit. Portable PGlite serializes transaction callbacks; it is not a substitute for the separately executed real-PostgreSQL race tests.

The ledger substrate is copied into each standalone repository deliberately; no sibling-repository imports are needed for deployment. `src/server/ledger.ts` posts signed integer legs; `db/schema.sql` contains SQL constraints/triggers. `src/server/database.ts` retries serialization/deadlock failures up to five retries after the initial attempt, with jitter. Retried callbacks have DB-only side effects.

## Important limits

The SQL protections are not owner-proof. Sample service initialization owns/recreates schema objects, so a separately reviewed migration/runtime role split is a production prerequisite. Demo role strings are authenticated application assertions, not individual PostgreSQL users. No external financial provider, regulated-account guarantee, background task queue, multi-currency accounting, native-device security certification or independent load/security review is claimed.

IdempoPay uses Redis for coordination/cache, not correctness alone. A cache entry is verified against its durable database record before replay. Only final business outcomes (201 or insufficient-funds 409) are retained; authentication/validation/ownership/coordinator failures and unexpected transaction failures do not commit a claim. Transport/correlation headers are intentionally not part of replay identity.
