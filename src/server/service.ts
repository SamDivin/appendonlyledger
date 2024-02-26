import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { openDatabase, type Database, type Tx } from "./database.js";
import {
  runtime,
  audit,
  hash,
  uid,
  fail,
  type Principal,
  type Route,
} from "./runtime.js";
import { canonical, postJournal, accounts, journals } from "./ledger.js";
const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const USERS: Principal[] = [
  { id: "sam", name: "Sam Divin", role: "BOOKKEEPER" },
  { id: "ines", name: "Inès Keza", role: "BOOKKEEPER" },
  { id: "leo", name: "Léo Mugisha", role: "AUDITOR" },
];
const Amount = z.number().int().min(1).max(1000000000);
export async function createService(injected?: Database) {
  const db = injected ?? (await openDatabase());
  await db.exec(fs.readFileSync(path.join(ROOT, "db/schema.sql"), "utf8"));
  await db.exec(
    "CREATE TABLE IF NOT EXISTS commands(actor_id TEXT NOT NULL,key TEXT NOT NULL,digest TEXT NOT NULL,response JSONB NOT NULL,PRIMARY KEY(actor_id,key));",
  );
  for (const [id, label, kind] of [
    ["cash", "Settlement cash", "CASH"],
    ["aline", "Aline Mukamana", "MEMBER"],
    ["bosco", "Bosco Niyonzima", "MEMBER"],
    ["diane", "Diane Ingabire", "MEMBER"],
  ])
    await db.query(
      "INSERT INTO accounts(id,group_id,label,kind) VALUES($1,'coop',$2,$3) ON CONFLICT DO NOTHING",
      [id, label, kind],
    );
  await db.transaction(async (tx) => {
    if (
      !(await tx.query("SELECT id FROM journals WHERE id='opening-aline'")).rows
        .length
    )
      await postJournal(tx, {
        id: "opening-aline",
        groupId: "coop",
        memo: "Verified opening deposit",
        actorId: "system:bootstrap",
        legs: [
          { accountId: "cash", delta: "100000" },
          { accountId: "aline", delta: "-100000" },
        ],
      });
  });
  async function command(
    u: Principal,
    key: string,
    d: any,
    fn: (tx: Tx) => Promise<any>,
  ) {
    return db.transaction(async (tx) => {
      await tx.query("SELECT id FROM demo_users WHERE id=$1 FOR UPDATE", [
        u.id,
      ]);
      const digest = hash(canonical(d)),
        old = (
          await tx.query<any>(
            "SELECT * FROM commands WHERE actor_id=$1 AND key=$2",
            [u.id, key],
          )
        ).rows[0];
      if (old) {
        if (old.digest !== digest) fail(422, "IDEMPOTENCY_PAYLOAD_MISMATCH");
        return old.response;
      }
      const response = await fn(tx);
      await tx.query("INSERT INTO commands VALUES($1,$2,$3,$4)", [
        u.id,
        key,
        digest,
        JSON.stringify(response),
      ]);
      return response;
    });
  }
  const routes: Route[] = [
    {
      method: "GET",
      path: "workspace",
      handle: async () => ({
        accounts: await accounts(db, "coop"),
        journals: await journals(db, "coop"),
        policy: {
          currency: "RWF",
          balanced: true,
          appendOnly: true,
          isolation: process.env.DATABASE_URL
            ? "SERIALIZABLE with bounded retry"
            : "PGlite serialized transactions",
        },
      }),
    },
    {
      method: "POST",
      path: "journals",
      roles: ["BOOKKEEPER"],
      handle: async ({ req, user }) => {
        const d = z
          .object({
            key: z.string().uuid(),
            kind: z.enum(["DEPOSIT", "WITHDRAWAL", "TRANSFER"]),
            accountId: z.string().max(60),
            toAccountId: z.string().max(60).optional(),
            amountRwf: Amount,
            memo: z.string().trim().min(3).max(220),
          })
          .strict()
          .parse(req.body);
        return command(user, d.key, d, async (tx) => {
          const a = (
            await tx.query<any>(
              "SELECT * FROM accounts WHERE id=$1 AND kind='MEMBER'",
              [d.accountId],
            )
          ).rows[0];
          if (!a) fail(400, "MEMBER_ACCOUNT_REQUIRED");
          let destination = "cash";
          if (d.kind === "TRANSFER") {
            if (!d.toAccountId || d.toAccountId === d.accountId)
              fail(400, "DISTINCT_DESTINATION_REQUIRED");
            const b = (
              await tx.query<any>(
                "SELECT * FROM accounts WHERE id=$1 AND kind='MEMBER'",
                [d.toAccountId],
              )
            ).rows[0];
            if (!b) fail(400, "MEMBER_ACCOUNT_REQUIRED");
            destination = b.id;
          }
          const amount = BigInt(d.amountRwf),
            delta = d.kind === "DEPOSIT" ? -amount : amount;
          const id = await postJournal(tx, {
            groupId: "coop",
            memo: d.memo,
            actorId: user.id,
            legs: [
              { accountId: a.id, delta: String(delta) },
              { accountId: destination, delta: String(-delta) },
            ],
          });
          await audit(tx, user, "JOURNAL_POSTED", { id, kind: d.kind });
          return { id, state: "POSTED", kind: d.kind };
        });
      },
    },
    {
      method: "POST",
      path: "journals/:id/reverse",
      roles: ["BOOKKEEPER"],
      handle: async ({ req, user }) => {
        const d = z
          .object({
            key: z.string().uuid(),
            reason: z.string().trim().min(5).max(220),
          })
          .strict()
          .parse(req.body);
        return command(user, d.key, { ...d, id: req.params.id }, async (tx) => {
          const source = (
            await tx.query<any>(
              "SELECT * FROM journals WHERE id=$1 FOR UPDATE",
              [req.params.id],
            )
          ).rows[0];
          if (!source) fail(404, "JOURNAL_NOT_FOUND");
          if (source.reversed_of) fail(409, "REVERSAL_OF_REVERSAL_FORBIDDEN");
          if (
            (
              await tx.query("SELECT id FROM journals WHERE reversed_of=$1", [
                source.id,
              ])
            ).rows.length
          )
            fail(409, "ALREADY_REVERSED");
          const legs = (
            await tx.query<any>(
              "SELECT account_id,delta_rwf::text FROM legs WHERE journal_id=$1 ORDER BY id",
              [source.id],
            )
          ).rows;
          const id = await postJournal(tx, {
            groupId: "coop",
            memo: d.reason,
            actorId: user.id,
            reversedOf: source.id,
            legs: legs.map((l) => ({
              accountId: l.account_id,
              delta: String(-BigInt(l.delta_rwf)),
            })),
          });
          await audit(tx, user, "JOURNAL_REVERSED", {
            id,
            source: source.id,
            reason: d.reason,
          });
          return { id, state: "POSTED", reversedOf: source.id };
        });
      },
    },
  ];
  const api = await runtime({
    db,
    root: ROOT,
    slug: "appendonlyledger",
    users: USERS,
    routes,
  });
  return { ...api, db };
}
