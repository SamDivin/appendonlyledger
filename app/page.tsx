"use client";
import { useEffect, useRef, useState } from "react";
import { useStudio, Header, Login, Notice as Note, money } from "./ui";
const people = [
  { id: "sam", name: "Sam Divin", role: "BOOKKEEPER" },
  { id: "ines", name: "Inès Keza", role: "BOOKKEEPER" },
  { id: "leo", name: "Léo Mugisha", role: "AUDITOR" },
];
export default function Page() {
  const s = useStudio("appendonlyledger"),
    [data, setData] = useState<any>(null),
    [tab, setTab] = useState("Journal"),
    [selected, setSelected] = useState(""),
    [kind, setKind] = useState("DEPOSIT"),
    [accountId, setAccount] = useState("bosco"),
    [destination, setDestination] = useState("diane"),
    [amount, setAmount] = useState("20000"),
    [memo, setMemo] = useState("Weekly savings deposit"),
    [reason, setReason] = useState("Duplicate entry correction");
  const pending = useRef<{ signature: string; key: string } | null>(null);
  async function load() {
    setData(await s.api("workspace"));
  }
  useEffect(() => {
    if (s.user) void s.action(load);
    else setData(null);
  }, [s.user?.id]);
  async function command(path: string, payload: any) {
    const signature = JSON.stringify({ path, payload });
    if (pending.current?.signature !== signature)
      pending.current = { signature, key: crypto.randomUUID() };
    const r = await s.api(path, { ...payload, key: pending.current!.key });
    pending.current = null;
    await load();
    return r;
  }
  const members = data?.accounts.filter((a: any) => a.kind === "MEMBER") ?? [],
    journal =
      data?.journals.find((j: any) => j.id === selected) ?? data?.journals[0],
    total = members.reduce(
      (n: bigint, a: any) => n + BigInt(a.balance_rwf),
      0n,
    ),
    legs = journal?.legs ?? [],
    net = legs.reduce((n: bigint, l: any) => n + BigInt(l.delta_rwf), 0n),
    bookkeeper = s.user?.role === "BOOKKEEPER";
  return (
    <div className="shell">
      <Header
        name="ledger / permanent"
        caption="Nothing erased. Everything accounted for."
        user={s.user}
        tabs={["Journal", "Accounts", "Trust boundary"]}
        tab={tab}
        setTab={setTab}
        logout={() => void s.logout()}
      />
      <Note message={s.message} dismiss={() => s.setMessage("")} />
      {!s.user ? (
        <Login
          title="A record worth trusting."
          subtitle="Every debit meets a credit. Every correction leaves the original intact."
          people={people}
          onLogin={s.login}
          busy={s.busy}
        />
      ) : data ? (
        <>
          <section className="hero">
            <div>
              <span className="eyebrow">
                THE COOPERATIVE / DOUBLE-ENTRY JOURNAL
              </span>
              <h1>
                History isn’t edited.
                <br />
                <em>It’s accounted for.</em>
              </h1>
            </div>
            <div className="hero-copy">
              <span className="pill">● APPEND-ONLY BY CONSTRUCTION</span>
              <p>
                A clear record of what moved, where it went, and the correction
                that came after.
              </p>
              <small>Integer RWF · Debits + credits = zero</small>
            </div>
          </section>
          <div className="stats">
            <div className="stat">
              <span className="eyebrow">MEMBER LIABILITIES / RWF</span>
              <strong>{money(String(total))}</strong>
              <small>What the cooperative holds for its members.</small>
            </div>
            <div className="stat">
              <span className="eyebrow">POSTED IN THE LATEST WINDOW</span>
              <strong>{String(data.journals.length).padStart(2, "0")}</strong>
              <small>Up to 80 immutable journal headers.</small>
            </div>
            <div className="stat">
              <span className="eyebrow">SELECTED JOURNAL IMBALANCE</span>
              <strong>
                {money(String(net))}
                <span className="stat-symbol">=</span>
              </strong>
              <small>Non-zero postings cannot commit.</small>
            </div>
          </div>
          <div className="finance-layout">
            <aside>
              <section className="circle-card">
                <span className="eyebrow">THE ACCOUNTING EQUATION</span>
                <div className="equation">
                  <span>DEBIT</span>
                  <b>+</b>
                  <span>CREDIT</span>
                  <strong>= 0</strong>
                </div>
                <h2>
                  Two sides.
                  <br />
                  One honest story.
                </h2>
                <p>
                  No mutable balance column. Member balances are derived from
                  posted legs, every time.
                </p>
                <div className="dark-rule">
                  <span>POSTED MEANS PERMANENT</span>
                  <span>↗</span>
                </div>
                <small>
                  Corrections are linked reversing journals. Never a quiet edit.
                </small>
              </section>
              <section className="card space">
                <span className="eyebrow">CONCURRENCY, NOT CHANCE</span>
                <h2>
                  One withdrawal
                  <br />
                  cannot spend twice.
                </h2>
                <p className="muted">
                  Ordered account locks and serializable PostgreSQL transactions
                  protect simultaneous withdrawals.
                </p>
                <span className="pill">Bounded retries</span>
              </section>
            </aside>
            <main className="main-stack">
              {tab === "Accounts" ? (
                <section className="card">
                  <span className="eyebrow">
                    BALANCES WITHOUT BALANCE COLUMNS
                  </span>
                  <h2>Every figure has a trail.</h2>
                  <div className="member-grid">
                    {data.accounts.map((a: any) => (
                      <article className="member-tile" key={a.id}>
                        <span className="member-avatar">
                          {a.kind === "CASH" ? "↗" : a.label[0]}
                        </span>
                        <h3>{a.label}</h3>
                        <strong>
                          {money(
                            a.kind === "CASH"
                              ? String(-BigInt(a.balance_rwf))
                              : a.balance_rwf,
                          )}{" "}
                          <small>RWF</small>
                        </strong>
                        <p className="muted">
                          {a.kind === "CASH"
                            ? "Asset · debits less credits"
                            : "Member liability · credits less debits"}
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              ) : tab === "Trust boundary" ? (
                <section className="card">
                  <span className="eyebrow">WHAT THE DATABASE GUARANTEES</span>
                  <h2>Invariants, not intentions.</h2>
                  <div className="entry">
                    <h3>Every posted journal balances.</h3>
                    <p>
                      Deferred constraint triggers require at least two non-zero
                      legs, an exact zero sum, and no member overdraft.
                      Unfinished drafts cannot commit.
                    </p>
                  </div>
                  <div className="entry">
                    <h3>History does not mutate.</h3>
                    <p>
                      Posted header changes, all leg edits/deletions, late legs
                      and ledger truncation are blocked by triggers. Linked
                      reversals must exactly negate the source.
                    </p>
                  </div>
                  <div className="entry">
                    <h3>Not owner-proof.</h3>
                    <p>
                      A database owner can change or remove triggers. This is a
                      tested engineering demo, not a claim of regulated banking,
                      statutory accounting or production certification.
                    </p>
                  </div>
                  <code>{data.policy.isolation}</code>
                </section>
              ) : (
                <>
                  <section className="card">
                    <div className="card-head">
                      <div>
                        <span className="eyebrow">THE PERMANENT REGISTER</span>
                        <h2>A clear line for every movement.</h2>
                      </div>
                      <button
                        className="chip"
                        onClick={() => void s.action(load)}
                      >
                        Refresh ↻
                      </button>
                    </div>
                    {data.journals.map((j: any) => (
                      <button
                        className={
                          "journal-tile " +
                          (j.id === journal?.id ? "active" : "")
                        }
                        key={j.id}
                        onClick={() => setSelected(j.id)}
                      >
                        <span className="journal-symbol">
                          {j.reversed_of ? "↶" : "↗"}
