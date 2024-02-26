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
