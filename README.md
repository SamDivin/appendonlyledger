# AppendOnlyLedger

**Month 26 / 48 · Q1 2024 retrospective curriculum · verified local implementation**

Real **Next.js 16.4.6** App Router frontend and **NestJS 11.2.12** API; PostgreSQL 17.12 and portable PGlite adapters. The historical month is a curriculum label, not the date of implementation. No Year 3 remote publication is claimed.

## Delivered

- A real double-entry journal with signed integer RWF legs: debit positive, credit negative. Each POSTED journal has at least two legs and must sum **exactly zero**.
- Accounts have **no mutable balance column**. Member liability balances are derived as credits minus debits; cash assets are displayed as debits minus credits. A deferred database constraint prohibits member overdrafts.
- Journals are assembled inside one transaction and cannot remain DRAFT at commit. SQL triggers prevent edits/deletions of posted headers, all leg updates/deletions, insertion of late legs, account-identity mutation and ledger truncation.
- Corrections post a uniquely linked reversing journal; the database verifies exact account-wise negation of an original source. Neither source nor reversal is edited. Reversals that would overdraw a member reject; reversing a reversal is outside the API workflow.
- Ordered account locks plus PostgreSQL **SERIALIZABLE** isolation with bounded 40001/40P01 retries prevent simultaneous-withdrawal write skew. API tests race independent bookkeepers and verify one success, one invariant rejection and no negative balance.

## Run

Node 22.13+ recommended (required for IkiminaCore's Expo tools). Python is not needed for this quarter's domain code.

```sh
npm ci
npm run build
npm start
# http://localhost:4026/apps/appendonlyledger/
```

The server binds `0.0.0.0` on PORT or `4026` and uses same-origin relative browser APIs. Without DATABASE_URL it starts an in-memory PGlite demo. DATABASE_PATH may point to a writable portable data directory. The shared Workbench holds only **two** heavy DB demos; LRU eviction resets in-memory records/sessions. Do not mistake that for durable hosting.

```sh
DATABASE_URL=postgresql://app:password@localhost:5432/appendonlyledger npm start
# Use a dedicated database; schema bootstrapping is performed at startup.
```
