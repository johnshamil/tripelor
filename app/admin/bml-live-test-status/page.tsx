"use client";

import { useEffect, useState } from "react";

type Result = {
  bankChecked?: boolean;
  bankState?: string;
  internalStatus?: string;
  bankRecordMatches?: boolean;
  message?: string;
  error?: string;
};

export default function BmlProductionTestStatusPage() {
  const [data, setData] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/bml-live-test-status", { cache: "no-store" });
      const body = (await response.json()) as Result;
      setData(!response.ok ? { error: body.error || "Bank status unavailable." } : body);
    } catch {
      setData({ error: "Unable to contact Tripelor. No payment was started." });
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { void check(); }, []);
  return <main className="container mx-auto max-w-xl px-4 py-14 text-white">
    <section className="rounded-xl border border-amber-400/40 bg-[#071922] p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Administrator · Read-only</p>
      <h1 className="mt-3 text-2xl font-semibold">BML USD 1.00 reconciliation</h1>
      <p className="mt-3 text-sm text-white/75">Checks the existing live BML transaction before creating any new payment request. This page does not charge a card, retry a transaction or edit payment records.</p>
      <p className="mt-5 text-sm">Reference: <strong>TRP-BML-USD1-TEST-20261130</strong></p>
      {data && <div className="mt-5 space-y-3 rounded-lg border border-white/20 p-4 text-sm" role="status">
        {data.error ? <p className="text-rose-300">{data.error}</p> : <>
          <p>Tripelor status: <strong>{data.internalStatus || "Unknown"}</strong></p>
          <p>BML bank status: <strong>{data.bankState || "Not verified"}</strong></p>
          <p>Transaction details match: <strong>{data.bankRecordMatches === true ? "Yes" : "Not verified"}</strong></p>
          <p className="text-amber-200">{data.message}</p>
        </>}
      </div>}
      <button type="button" disabled={busy} onClick={check}
        className="mt-5 w-full rounded-lg bg-amber-400 px-5 py-3 font-semibold text-black disabled:opacity-50">
        {busy ? "Checking BML…" : "Check current BML transaction"}
      </button>
      <p className="mt-4 text-xs text-white/65">No new payment is permitted from this page. A second request requires reconciliation of the first BML transaction.</p>
    </section>
  </main>;
}
