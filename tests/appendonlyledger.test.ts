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
