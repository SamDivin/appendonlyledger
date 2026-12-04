# AppendOnlyLedger

> **Current repository status:** Public personal repository [SamDivin/appendonlyledger](https://github.com/SamDivin/appendonlyledger). [Publication and timeline provenance](docs/PUBLICATION.md). Earlier pending-publication notes below are retained local-handover snapshots, superseded by this record.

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

**Demo identities:** sam/ines BOOKKEEPER; leo AUDITOR. Seeded password: `demo-progress2023`, or DEMO_PASSWORD before first bootstrap. Password setting changes do not rotate existing hashes automatically.

Scrypt password hashes, opaque one-hour sessions, HttpOnly/SameSite browser cookies, non-bearer CSRF header/Origin checks and role guards protect the showcase. Mobile login uses `channel:'mobile'` for a bearer token. Production mode refuses demo authentication unless DEMO_AUTH_ENABLED=true explicitly opts into it. That flag does not turn demo identity into a production IdP.

## Verification

```sh
npm run typecheck
npm test
ADMIN_DATABASE_URL=postgresql://admin:password@localhost:5432/postgres npm run test:postgres
npm audit --audit-level=moderate
```

**7 integration/protocol cases pass per backend.** Aggregate: **27 cases on each of PGlite and PostgreSQL, 54 backend-specific executions**. IkiminaCore includes 3 mobile protocol cases using real HTTP and a memory secure-storage test adapter; physical SecureStore is not exercised. IdempoPay's real-DB run uses actual Redis. An extra 3-check, two-runtime PostgreSQL/Redis test passes. Three production web builds, 13 browser checks, 28 HTTP checks and 4 LRU checks pass; see the aggregate handover/evidence for exact final results.

Test databases are randomly named and dropped in finally. ADMIN_DATABASE_URL requires CREATE/DROP DATABASE for tests only. Never point this runner at production.

[Architecture](docs/ARCHITECTURE.md) · [Verification](docs/TEST_EVIDENCE.md) · [Dependency advisory snapshot](docs/DEPENDENCY_AUDIT.json) · [History provenance](docs/HISTORY_PROVENANCE.md)

## Packaging and acceptance boundaries

Build the static export before using Docker/Compose. The container copies the verified export and runs the TypeScript Nest service. Docker/Compose manifests are provided but **were not executed** in this sandbox. The sample owner-backed DB startup is a demo bootstrap, not a reviewed production migration and least-privilege runtime design. Separate migration ownership from runtime access before real use.

- Triggers protect ordinary application operations, not a hostile database owner/superuser who can alter/drop protections. This quarter does not claim AuditTrail's separately restricted DB-login boundary for these services.
- The journal is an engineering demonstration, not a regulated savings deposit, core banking product, certified financial statement or payment service. RWF only; no FX, interest accrual, fees, reconciliation with an external provider or real withdrawals.
- Browser forms use bounded integer amount input, but authoritative calculations and response money fields use BigInt / SQL bigint serialized as decimal strings. No floating-point totals are posted.
- API read windows are capped at 80 records, not complete historical reporting. Balances derive from all posted legs, not just the visible journal window. No cross-client push feed is claimed.
- Owner-backed initialization, demo membership/account provisioning, production identity, secret management/TLS, backup/restore, retention, independent security/load and device review remain deployment gates.

**Publication pending authentication.** Planned personal account `SamDivin`, Public `appendonlyledger`, no organization. No historical Git graph, remote, PR or Issue was created by this batch. Retrospective provenance must remain disclosed if history is reconstructed later.
