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
