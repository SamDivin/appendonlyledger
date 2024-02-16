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
                        </span>
                        <span>
                          <b>{j.memo}</b>
                          <small>
                            {j.actor_id} ·{" "}
                            {new Date(j.created_at).toLocaleString("en-GB")}
                          </small>
                        </span>
                        <span className="pill">
                          {j.reversed_of ? "REVERSAL" : "POSTED"}
                        </span>
                      </button>
                    ))}
                  </section>
                  {journal && (
                    <section className="card paper-ledger">
                      <div className="row">
                        <span className="eyebrow">JOURNAL / {journal.id}</span>
                        <span className="pill ok">BALANCED ✓</span>
                      </div>
                      <h2>{journal.memo}</h2>
                      <p className="muted">
                        {journal.reversed_of
                          ? "Linked reversal of " + journal.reversed_of
                          : "Original posting. Never overwritten."}
                      </p>
                      <div className="ledger-columns">
                        <span>ACCOUNT</span>
                        <span>DEBIT / +</span>
                        <span>CREDIT / −</span>
                      </div>
                      {legs.map((l: any) => (
                        <div className="ledger-columns leg" key={l.account_id}>
                          <b>
                            {data.accounts.find(
                              (a: any) => a.id === l.account_id,
                            )?.label ?? l.account_id}
                          </b>
                          <span>
                            {BigInt(l.delta_rwf) > 0n
                              ? money(l.delta_rwf)
                              : "—"}
                          </span>
                          <span>
                            {BigInt(l.delta_rwf) < 0n
                              ? money(String(-BigInt(l.delta_rwf)))
                              : "—"}
                          </span>
                        </div>
                      ))}
                      <div className="ledger-columns ledger-total">
                        <span>EXACT NET / RWF</span>
                        <span>→</span>
                        <strong>{money(String(net))}</strong>
                      </div>
                      <p className="fine">
                        Signed integer legs. Positive is debit; negative is
                        credit. No floating-point arithmetic enters the journal.
                      </p>
                    </section>
                  )}
                </>
              )}
            </main>
            <aside>
              {bookkeeper ? (
                <section className="card">
                  <span className="eyebrow">THE POSTING DESK</span>
                  <h2>
                    Make the movement
                    <br />
                    mean something.
                  </h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void s.action(async () => {
                        const r = await command("journals", {
                          kind,
                          accountId,
                          ...(kind === "TRANSFER"
                            ? { toAccountId: destination }
                            : {}),
                          amountRwf: Number(amount),
                          memo,
                        });
                        setSelected(r.id);
                        setTab("Journal");
                        s.setMessage(
                          "Balanced journal posted. Both legs committed together.",
                        );
                      });
                    }}
                  >
                    <label className="field">
                      Movement
                      <select
                        value={kind}
                        onChange={(e) => setKind(e.target.value)}
                      >
                        <option value="DEPOSIT">Member deposit</option>
                        <option value="WITHDRAWAL">Member withdrawal</option>
                        <option value="TRANSFER">
                          Member-to-member transfer
                        </option>
                      </select>
                    </label>
                    <label className="field">
                      Member account
                      <select
                        value={accountId}
                        onChange={(e) => setAccount(e.target.value)}
                      >
                        {members.map((a: any) => (
                          <option value={a.id} key={a.id}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {kind === "TRANSFER" && (
                      <label className="field">
                        Destination
                        <select
                          value={destination}
                          onChange={(e) => setDestination(e.target.value)}
                        >
                          {members.map((a: any) => (
                            <option value={a.id} key={a.id}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="field">
                      Amount · RWF
                      <input
                        type="number"
                        min="1"
                        max="1000000000"
                        required
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </label>
                    <label className="field">
                      Journal purpose
                      <textarea
                        required
                        minLength={3}
                        maxLength={220}
                        value={memo}
                        onChange={(e) => setMemo(e.target.value)}
                      />
                    </label>
                    <button className="cta" disabled={s.busy}>
                      Post balanced journal <span className="circle">↗</span>
                    </button>
                  </form>
                </section>
              ) : (
                <section className="card">
                  <h2>
                    Read everything.
                    <br />
                    Rewrite nothing.
                  </h2>
                  <p className="muted">
                    Your auditor role can inspect balances, original journals
                    and corrections, but cannot post movements.
                  </p>
                </section>
              )}
              {journal &&
                bookkeeper &&
                !journal.reversed_of &&
                !data.journals.some(
                  (j: any) => j.reversed_of === journal.id,
                ) && (
                  <section className="card warm space">
                    <span className="eyebrow">
                      A CORRECTION, NOT AN ERASURE
                    </span>
                    <h2>
                      Keep the original.
                      <br />
                      Record the reason.
                    </h2>
                    <label className="field">
                      Reversal reason
                      <textarea
                        minLength={5}
                        maxLength={220}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </label>
                    <button
                      className="cta"
                      disabled={s.busy || reason.trim().length < 5}
                      onClick={() =>
                        void s.action(async () => {
                          const r = await command(
                            "journals/" + journal.id + "/reverse",
                            { reason },
                          );
                          setSelected(r.id);
                          setTab("Journal");
                          s.setMessage(
                            "Linked reversing journal posted. Original history is unchanged.",
                          );
                        })
                      }
                    >
                      Post linked reversal <span className="circle">↶</span>
                    </button>
                    <p className="fine">
                      Exact opposite legs, linked permanently. A correction that
                      would overdraw a member is rejected.
                    </p>
                  </section>
                )}
            </aside>
          </div>
          <footer className="footer">
            <span>LEDGER / PERMANENT BY DESIGN</span>
            <span>26 / 48 · NEXT + NEST + PL/PGSQL</span>
            <span>DEMO COOPERATIVE · NOT A CORE BANKING PRODUCT</span>
          </footer>
        </>
      ) : (
        <div className="empty">Opening the permanent record…</div>
      )}
    </div>
  );
}
