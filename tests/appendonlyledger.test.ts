import { beforeAll, afterAll, it, expect } from "vitest";
import request from "supertest";
import express from "express";
import crypto from "node:crypto";
import { createService } from "../src/server/service.js";
import { postJournal } from "../src/server/ledger.js";
let s: Awaited<ReturnType<typeof createService>>, app: express.Express;
const tokens: Record<string, string> = {},
  base = "/apps/appendonlyledger/api",
  key = () => crypto.randomUUID();
const get = () =>
  request(app)
    .get(base + "/workspace")
    .set("Authorization", "Bearer " + tokens.sam);
const post = (p: string, d: any, u = "sam") =>
  request(app)
    .post(base + "/" + p)
    .set("Authorization", "Bearer " + tokens[u])
    .send(d);
const body = (kind = "DEPOSIT", accountId = "bosco", amountRwf = 20000) => ({
  key: key(),
  kind,
  accountId,
  amountRwf,
  memo: "Recorded cooperative movement",
});
let depositId: string;
beforeAll(async () => {
  s = await createService();
  app = express();
  app.use("/apps/appendonlyledger", s.app);
  for (const userId of ["sam", "ines", "leo"])
    tokens[userId] = (
      await request(app)
        .post(base + "/session")
        .set("X-Requested-With", "progression")
        .send({ userId, password: "demo-progress2023", channel: "mobile" })
    ).body.token;
}, 30000);
afterAll(async () => {
  await s?.dispose();
});
it("derives balances entirely from balanced immutable legs, with no mutable balance column", async () => {
  const r = await post("journals", body());
  expect(r.status).toBe(201);
  depositId = r.body.id;
  const w = (await get()).body;
  expect(w.accounts.find((a: any) => a.id === "bosco").balance_rwf).toBe(
    "20000",
  );
  for (const j of w.journals)
    expect(
      j.legs.reduce((n: bigint, l: any) => n + BigInt(l.delta_rwf), 0n),
    ).toBe(0n);
  const columns = await s.db.query<any>(
    "SELECT column_name FROM information_schema.columns WHERE table_name='accounts'",
  );
  expect(columns.rows.some((c) => c.column_name.includes("balance"))).toBe(
    false,
  );
});
it("database rejects unbalanced journals, unfinished drafts and late legs", async () => {
  await expect(
    s.db.transaction(async (tx) => {
      await tx.query(
        "INSERT INTO journals(id,group_id,memo,actor_id) VALUES('bad','coop','Unbalanced','sam')",
      );
      await tx.query(
        "INSERT INTO legs VALUES('bad-leg','bad','cash','coop',100)",
      );
      await tx.query("UPDATE journals SET state='POSTED' WHERE id='bad'");
    }),
  ).rejects.toThrow(/UNBALANCED/);
  await expect(
    s.db.query(
      "INSERT INTO journals(id,group_id,memo,actor_id) VALUES('draft','coop','Unfinished','sam')",
    ),
  ).rejects.toThrow(/DRAFT_CANNOT_COMMIT/);
  await expect(
    s.db.query("INSERT INTO legs VALUES('late',$1,'cash','coop',1)", [
      depositId,
    ]),
  ).rejects.toThrow(/IMMUTABLE/);
  expect(
    (await s.db.query("SELECT * FROM journals WHERE id IN('bad','draft')"))
      .rows,
  ).toHaveLength(0);
});
it("blocks every posted mutation and truncate path through database triggers", async () => {
  await expect(
    s.db.query("UPDATE legs SET delta_rwf=1 WHERE journal_id=$1", [depositId]),
  ).rejects.toThrow(/IMMUTABLE/);
  await expect(
    s.db.query("DELETE FROM legs WHERE journal_id=$1", [depositId]),
  ).rejects.toThrow(/IMMUTABLE/);
  await expect(
    s.db.query("UPDATE journals SET memo='Tampered' WHERE id=$1", [depositId]),
  ).rejects.toThrow(/IMMUTABLE/);
  await expect(
    s.db.query("DELETE FROM journals WHERE id=$1", [depositId]),
  ).rejects.toThrow(/IMMUTABLE/);
  await expect(s.db.exec("TRUNCATE journals,legs")).rejects.toThrow(
    /TRUNCATE_FORBIDDEN/,
  );
});
it("corrections use a uniquely linked exact reversal; original entries remain readable", async () => {
  const r = await post("journals/" + depositId + "/reverse", {
    key: key(),
    reason: "Duplicate deposit correction",
  });
  expect(r.status).toBe(201);
  const w = (await get()).body,
    original = w.journals.find((j: any) => j.id === depositId),
    reversal = w.journals.find((j: any) => j.id === r.body.id);
  expect(reversal.reversed_of).toBe(depositId);
  expect(original.memo).toBe("Recorded cooperative movement");
  expect(w.accounts.find((a: any) => a.id === "bosco").balance_rwf).toBe("0");
  expect(
    (
      await post("journals/" + depositId + "/reverse", {
        key: key(),
        reason: "Second invalid reversal",
      })
    ).status,
  ).toBe(409);
  await expect(
    s.db.transaction((tx) =>
      postJournal(tx, {
        groupId: "coop",
        memo: "Wrong reversal",
        actorId: "sam",
        reversedOf: "opening-aline",
        legs: [
          { accountId: "cash", delta: "-1" },
          { accountId: "aline", delta: "1" },
        ],
      }),
    ),
  ).rejects.toThrow(/REVERSAL_MUST_EXACTLY/);
});
it("simultaneous withdrawals are serializable and cannot overdraw a member", async () => {
  const responses = await Promise.all([
    post("journals", body("WITHDRAWAL", "aline", 70000), "sam"),
    post("journals", body("WITHDRAWAL", "aline", 70000), "ines"),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  const w = (await get()).body;
  expect(w.accounts.find((a: any) => a.id === "aline").balance_rwf).toBe(
    "30000",
  );
  expect(
    w.journals.filter(
      (j: any) =>
        j.memo === "Recorded cooperative movement" &&
        j.legs.some((l: any) => l.account_id === "aline"),
    ),
  ).toHaveLength(1);
});
it("rejects direct SQL overdrafts, cross-group legs and mismatched request keys", async () => {
  await expect(
    s.db.transaction((tx) =>
      postJournal(tx, {
        groupId: "coop",
        memo: "Raw overdraft",
        actorId: "sam",
        legs: [
          { accountId: "aline", delta: "999999" },
          { accountId: "cash", delta: "-999999" },
        ],
      }),
    ),
  ).rejects.toThrow(/INSUFFICIENT_FUNDS/);
  const d = body("TRANSFER", "aline", 5000),
    p = { ...d, toAccountId: "diane" },
    r = await Promise.all([post("journals", p), post("journals", p)]);
  expect(r[0].body).toEqual(r[1].body);
  expect((await post("journals", { ...p, amountRwf: 6000 })).status).toBe(422);
  await expect(
    s.db.transaction((tx) =>
      postJournal(tx, {
        groupId: "other",
        memo: "Cross scope",
        actorId: "sam",
        legs: [
          { accountId: "aline", delta: "1" },
          { accountId: "cash", delta: "-1" },
        ],
      }),
    ),
  ).rejects.toThrow(/ACCOUNT_SCOPE/);
});
it("enforces auditor read-only, strict money, authentication and audit immutability", async () => {
  expect((await post("journals", body(), "leo")).status).toBe(403);
  expect((await post("journals", { ...body(), amountRwf: 0 })).status).toBe(
    400,
  );
  expect((await post("journals", { ...body(), balance: 999999 })).status).toBe(
    400,
  );
  expect((await request(app).get(base + "/workspace")).status).toBe(401);
  await expect(s.db.query("DELETE FROM activity")).rejects.toThrow(
    /AUDIT_IMMUTABLE/,
  );
});
