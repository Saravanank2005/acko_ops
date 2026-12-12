import React, { useMemo, useState } from "react";
import "./api.js"; // ensures window.__opsdesk exists before destructuring

const { api, inr, fmtDT, hoursSince } = window.__opsdesk;

export const STATUS_STYLES = {
  DOCS_PENDING: "bg-amber-100 text-amber-800 ring-amber-200",
  MANUAL_REVIEW: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  SENIOR_REVIEW: "bg-purple-100 text-purple-800 ring-purple-200",
  FAST_TRACK_APPROVED: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  APPROVED: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  SETTLED: "bg-emerald-600 text-white ring-emerald-600",
  CUSTOMER_CONFIRMATION_PENDING: "bg-sky-100 text-sky-800 ring-sky-200",
  REJECT_RECOMMENDED: "bg-rose-100 text-rose-800 ring-rose-200",
  REJECTED: "bg-rose-600 text-white ring-rose-600",
  AUTO_CLOSED: "bg-slate-200 text-slate-700 ring-slate-300",
  WITHDRAWN: "bg-slate-100 text-slate-500 ring-slate-200",
};

export const LANES = [
  { id: "MANUAL_REVIEW", label: "Manual review" },
  { id: "SENIOR_REVIEW", label: "Senior review" },
  { id: "REJECT_RECOMMENDED", label: "Reject → confirm" },
  { id: "DOCS_PENDING", label: "Docs pending" },
  { id: "CUSTOMER_CONFIRMATION_PENDING", label: "Awaiting customer" },
  { id: "FAST_TRACK_APPROVED", label: "Fast-tracked" },
  { id: "APPROVED", label: "Approved" },
  { id: "SETTLED", label: "Settled" },
  { id: "REJECTED", label: "Rejected" },
  { id: "AUTO_CLOSED", label: "Auto-closed" },
  { id: "ALL", label: "All" },
];

export const FLAG_EXPLAIN = {
  EARLY_CLAIM: "Incident within 15 days of policy start",
  LATE_INTIMATION: "Reported more than 7 days after the incident",
  DUPLICATE_SUSPECTED: "Another claim on this policy within 3 days",
  TOTAL_LOSS_CANDIDATE: "Estimate above 75% of IDV",
  HIGH_VALUE: "Estimated payout above ₹1,00,000",
  ZERO_DEP_EXHAUSTED: "Zero-dep allowance (2 claims) already used",
  NCB_ADVISORY: "Claim pays less than the NCB it would cost",
  POLICY_INACTIVE: "Policy not active on the incident date",
  EXCLUSION: "An M-6 exclusion applies",
};

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

export function Queue({ openClaim }) {
  const [claims, setClaims] = useState([]);
  const [lane, setLane] = useState("MANUAL_REVIEW");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("status_age");
  const [typeFilter, setTypeFilter] = useState("");

  React.useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await api.get("/api/claims");
        if (alive) setClaims(r.claims);
      } catch { /* backend restarting */ }
    };
    load();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const counts = useMemo(() => {
    const c = { ALL: claims.length };
    for (const x of claims) c[x.status] = (c[x.status] || 0) + 1;
    return c;
  }, [claims]);

  const filtered = useMemo(() => {
    let out = claims;
    if (lane !== "ALL") out = out.filter(c => c.status === lane);
    if (typeFilter) out = out.filter(c => c.claim_type === typeFilter);
    if (q.trim()) {
      const s = q.trim().toLowerCase();
      out = out.filter(c =>
        c.claim_id.toLowerCase().includes(s) || c.policy_no.toLowerCase().includes(s) ||
        (c.holder_first_name || "").toLowerCase().includes(s));
    }
    const sorters = {
      status_age: (a, b) => a.status_updated_at.localeCompare(b.status_updated_at),
      newest: (a, b) => b.reported_at.localeCompare(a.reported_at),
      payout: (a, b) => (b.estimated_payable_inr || 0) - (a.estimated_payable_inr || 0),
    };
    return [...out].sort(sorters[sort] || sorters.status_age);
  }, [claims, lane, q, sort, typeFilter]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Claims queue</h1>
          <p className="text-xs text-slate-500">{claims.length} claims · auto-refreshing · {new Date().toLocaleTimeString("en-IN")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search claim / policy / holder…"
            className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">
            <option value="">All types</option>
            {["accident", "theft", "flood", "glass"].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={sort} onChange={e => setSort(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">
            <option value="status_age">Longest waiting</option>
            <option value="newest">Newest</option>
            <option value="payout">Highest payout</option>
          </select>
        </div>
      </div>

      {/* lane tabs */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {LANES.map(l => (
          <button key={l.id} onClick={() => setLane(l.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${lane === l.id ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50"}`}>
            {l.label} <span className={lane === l.id ? "text-slate-300" : "text-slate-400"}>{counts[l.id] || 0}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <div className="text-3xl">✅</div>
          <h3 className="mt-2 font-semibold text-slate-700">This lane is clear</h3>
          <p className="mt-1 text-sm text-slate-500">Nothing waiting in "{LANES.find(l => l.id === lane)?.label}". Try another lane or search.</p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2.5 font-semibold">Claim</th>
                <th className="px-3 py-2.5 font-semibold">Policy / holder</th>
                <th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Flags</th>
                <th className="px-3 py-2.5 text-right font-semibold">Estimate</th>
                <th className="px-3 py-2.5 text-right font-semibold">Waiting</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, i) => {
                const hrs = hoursSince(c.status_updated_at);
                const stale = (c.status === "MANUAL_REVIEW" || c.status === "SENIOR_REVIEW") && hrs > 48;
                return (
                  <tr key={c.claim_id} onClick={() => openClaim(c.claim_id)} style={{ animationDelay: `${Math.min(i * 0.03, 0.25)}s` }}
                    className="row-hover rise cursor-pointer border-b border-slate-100 last:border-0">
                    <td className="px-3 py-2.5 font-semibold text-indigo-700">{c.claim_id}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-800">{c.holder_first_name}</div>
                      <div className="text-[11px] text-slate-400">{c.policy_no} · {c.policy_city}</div>
                    </td>
                    <td className="px-3 py-2.5 capitalize text-slate-600">{c.claim_type}</td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${STATUS_STYLES[c.status]}`}>
                        {c.status.replaceAll("_", " ").toLowerCase()}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {(c.flags || []).length === 0 && <span className="text-[11px] text-slate-300">—</span>}
                        {(c.flags || []).map(f => (
                          <span key={f} title={FLAG_EXPLAIN[f]} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">{flagShort(f)}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold money text-slate-900">{inr(c.estimated_payable_inr)}</td>
                    <td className={`px-3 py-2.5 text-right text-xs tabular-nums ${stale ? "font-bold text-rose-600" : "text-slate-400"}`}>
                      {stale && "⚠ "}{fmtHrs(hrs)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function flagShort(f) {
  return { EARLY_CLAIM: "EARLY", LATE_INTIMATION: "LATE", DUPLICATE_SUSPECTED: "DUP",
           TOTAL_LOSS_CANDIDATE: "TOTLOSS", HIGH_VALUE: "HIGH", ZERO_DEP_EXHAUSTED: "ZD-EXH",
           NCB_ADVISORY: "NCB", POLICY_INACTIVE: "INACTIVE", EXCLUSION: "EXCL" }[f] || f;
}

function fmtHrs(h) {
  if (h < 48) return `${Math.floor(h)}h`;
  return `${Math.floor(h / 24)}d ${Math.floor(h % 24)}h`;
}
