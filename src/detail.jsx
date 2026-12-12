import React, { useCallback, useEffect, useState } from "react";
import "./api.js"; // ensures window.__opsdesk exists before destructuring
import { STATUS_STYLES } from "./queue.jsx";
import { API_BASE } from "./api.js";

const { api, inr, fmtDT, hoursSince } = window.__opsdesk;

const ALL_STATUSES = ["DOCS_PENDING", "MANUAL_REVIEW", "SENIOR_REVIEW", "FAST_TRACK_APPROVED",
  "CUSTOMER_CONFIRMATION_PENDING", "REJECT_RECOMMENDED", "APPROVED", "SETTLED", "REJECTED",
  "AUTO_CLOSED", "WITHDRAWN"];

const FLAG_EXPLAIN = {
  EARLY_CLAIM: "Incident within 15 days of policy start",
  LATE_INTIMATION: "Reported more than 7 days after the incident",
  DUPLICATE_SUSPECTED: "Another claim on this policy within 3 days of this one",
  TOTAL_LOSS_CANDIDATE: "Gross estimate above 75% of IDV",
  HIGH_VALUE: "Estimated payout above ₹1,00,000",
  ZERO_DEP_EXHAUSTED: "Zero-dep allowance (2 approved claims) already used — depreciation applies",
  NCB_ADVISORY: "Claim pays less than the NCB it would cost the customer",
  POLICY_INACTIVE: "Policy not active on the incident date (M-7)",
  EXCLUSION: "An M-6 exclusion applies (licence / alcohol / commercial use / breakdown)",
};

const TEMPLATE_COPY = {
  ACK: "Acknowledgement sent to the customer",
  DOCS_MISSING: "Documents-needed reminder sent to the customer",
  APPROVED: "Approval with amount sent to the customer",
  NCB_ADVISORY: "No-claim-bonus trade-off sent to the customer",
  REMINDER: "Document reminder sent to the customer",
  AUTO_CLOSED: "Auto-close notice sent to the customer",
  SLA_BREACH: "Breach alert sent to the ops lead",
};

function PayloadCopy({ template, payload }) {
  const p = payload || {};
  if (template === "DOCS_MISSING" && p.missing_documents)
    return <span>Missing: {p.missing_documents.join(", ").replaceAll("_", " ").toLowerCase()}</span>;
  if (template === "APPROVED" && p.amount_inr != null) return <span>Amount: {inr(p.amount_inr)}</span>;
  if (template === "NCB_ADVISORY") return <span>Payout {inr(p.payout_inr)} vs NCB at stake {inr(p.ncb_stake_inr)}</span>;
  if (template === "REMINDER" && p.reminders_sent) return <span>Reminder #{p.reminders_sent}</span>;
  return null;
}

export function ClaimDetail({ claimId, back }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [amount, setAmount] = useState("");

  const load = useCallback(() => {
    api.get(`/api/claims/${claimId}`).then(setData).catch(e => setErr(e.message));
  }, [claimId]);
  useEffect(() => { load(); }, [load]);

  if (err) return <div className="mx-auto max-w-5xl px-4 py-8"><button onClick={back} className="text-sm text-indigo-600">← back to queue</button><p className="mt-4 text-sm text-rose-600">{err}</p></div>;
  if (!data) return <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-slate-400">Loading…</div>;

  const { claim, policy, garage, estimate, events, photos, notifications } = data;
  const stale = (claim.status === "MANUAL_REVIEW" || claim.status === "SENIOR_REVIEW") && hoursSince(claim.status_updated_at) > 48;

  async function setStatus(status, extra = {}) {
    setBusy(true); setActionErr("");
    try {
      await api.post(`/api/claims/${claimId}/status`, { status, ...extra });
      setConfirmReject(false);
      load();
    } catch (e) { setActionErr(e.message); } finally { setBusy(false); }
  }

  async function addNote() {
    if (!note.trim()) return;
    setBusy(true); setActionErr("");
    try { await api.post(`/api/claims/${claimId}/notes`, { text: note.trim() }); setNote(""); load(); }
    catch (e) { setActionErr(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <button onClick={back} className="text-sm text-indigo-600 hover:underline">← back to queue</button>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{claim.claim_id}
            <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">{claim.claim_type}</span>
          </h1>
          <p className="text-xs text-slate-500">{policy.holder_first_name} · {policy.vehicle_make_model} · {policy.vehicle_reg_no} · incident {fmtDT(claim.incident_date)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${STATUS_STYLES[claim.status]}`}>{claim.status}</span>
      </div>
      {stale && (
        <div className="mt-3 rounded-lg bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800 ring-1 ring-rose-200">
          ⚠ SLA: this claim has been in {claim.status.replaceAll("_", " ").toLowerCase()} for {Math.floor(hoursSince(claim.status_updated_at))}h — past the 48h playbook limit.
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* left: policy + estimate + docs + photos */}
        <div className="space-y-4 lg:col-span-2">
          <Card title="Policy & vehicle">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
              <Info k="Policy" v={policy.policy_no} />
              <Info k="Holder" v={policy.holder_first_name} />
              <Info k="City" v={policy.city} />
              <Info k="Vehicle" v={policy.vehicle_make_model} />
              <Info k="Reg" v={policy.vehicle_reg_no} />
              <Info k="First reg" v={policy.first_registration_date} />
              <Info k="IDV" v={inr(policy.idv_inr)} />
              <Info k="Cover" v={`${policy.start_date} → ${policy.end_date}`} />
              <Info k="Zero-dep" v={policy.zero_dep_addon ? "Yes" : "No"} />
              <Info k="NCB" v={`${policy.ncb_percent}% (${inr(Math.round(policy.ncb_percent * policy.base_od_premium_inr / 100))} at stake)`} />
              <Info k="Garage" v={`${garage.name}${garage.network ? " · network" : " · OUT of network"}`} />
              <Info k="Reported" v={fmtDT(claim.reported_at)} />
            </dl>
          </Card>

          <Card title="Engine decision">
            <div className="space-y-1.5">
              {(claim.engine_reasons || []).length === 0 && (
                <p className="text-sm italic text-slate-400">Filed before automation — no engine record (seed claim).</p>
              )}
              {(claim.engine_reasons || []).map((r, i) => (
                <div key={i} className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-900 ring-1 ring-indigo-100">{r}</div>
              ))}
            </div>
            {(claim.flags || []).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {claim.flags.map(f => (
                  <span key={f} title={FLAG_EXPLAIN[f]} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                    {f.replaceAll("_", " ")}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
              Payout basis: {claim.estimated_payable_inr != null ? `estimate ${inr(claim.estimated_payable_inr)} · deductible ₹1,000 · clamped to IDV ${inr(policy.idv_inr)}` : "—"}
              {policy.zero_dep_addon ? " · zero-dep add-on (first 2 approved claims only)" : " · no zero-dep add-on"}
            </div>
          </Card>

          <Card title={`Estimate lines (${estimate.length})`}>
            {estimate.length === 0 ? <p className="text-sm text-slate-400">No estimate lines submitted.</p> : (
              <table className="min-w-full text-sm">
                <thead><tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-400">
                  <th className="py-1.5 pr-3 font-semibold">Item</th><th className="py-1.5 pr-3 font-semibold">Type</th>
                  <th className="py-1.5 pr-3 text-right font-semibold">Amount</th><th className="py-1.5 pr-3 text-right font-semibold">Dep.</th>
                  <th className="py-1.5 text-right font-semibold">Net</th></tr></thead>
                <tbody>
                  {estimate.map((l, i) => (
                    <tr key={i} className="border-b border-slate-50 last:border-0">
                      <td className="py-1.5 pr-3 text-slate-700">{l.item}</td>
                      <td className="py-1.5 pr-3 capitalize text-slate-500">{l.part_type}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-700">{inr(l.amount_inr)}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-slate-400">{l.dep_rate != null ? `−${Math.round(l.dep_rate * 100)}%` : "—"}</td>
                      <td className="py-1.5 text-right font-medium tabular-nums text-slate-800">{l.net_inr != null ? inr(l.net_inr) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card title={`Documents & photos`}>
            <div className="flex flex-wrap gap-1.5">
              {(claim.documents_submitted || []).map(d => (
                <span key={d} className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">✓ {d.replaceAll("_", " ")}</span>
              ))}
              {(claim.missing_documents || []).map(d => (
                <span key={d} className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">✕ {d.replaceAll("_", " ")}</span>
              ))}
            </div>
            {photos.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {photos.map(p => (
                  <a key={p.id} href={`${API_BASE}/api/claims/${claim.claim_id}/photos/${p.id}`} target="_blank" rel="noreferrer">
                    <img src={`${API_BASE}/api/claims/${claim.claim_id}/photos/${p.id}`} alt="damage" className="h-24 w-24 rounded-lg object-cover ring-1 ring-slate-200 hover:ring-indigo-400" />
                  </a>
                ))}
              </div>
            )}
            {photos.length === 0 && <p className="mt-2 text-xs italic text-slate-400">No photos attached yet.</p>}
          </Card>

          <Card title="Audit trail">
            <div className="space-y-3">
              {events.map((e, i) => (
                <div key={i} className="flex gap-2.5 text-sm">
                  <span className={`mt-1 h-2 w-2 flex-none rounded-full ${e.actor === "ENGINE" ? "bg-indigo-500" : e.actor === "SLA" ? "bg-amber-500" : e.actor === "OPS" ? "bg-slate-600" : "bg-emerald-500"}`} />
                  <div>
                    <span className="font-medium text-slate-800">{e.event_type.replaceAll("_", " ").toLowerCase()}</span>
                    <span className="text-slate-400"> · {e.actor} · {fmtDT(e.created_at)}</span>
                    {e.event_type === "STATUS_CHANGED" && <div className="text-xs text-slate-500">{e.detail.from} → {e.detail.to}</div>}
                    {e.event_type === "NOTE" && <div className="text-slate-600">"{e.detail.text}"</div>}
                    {e.event_type === "ENGINE_DECISION" && e.detail.reasons && <div className="text-xs text-indigo-700">{e.detail.reasons.join(" · ")}</div>}
                  </div>
                </div>
              ))}
              {events.length === 0 && <p className="text-sm text-slate-400">No events recorded (seed claim).</p>}
            </div>
          </Card>
        </div>

        {/* right: actions + outbox */}
        <div className="space-y-4">
          {actionErr && (
            <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200">
              {actionErr}
            </div>
          )}
          <Card title="Actions">
            <label className="text-xs font-semibold text-slate-500">Change status</label>
            <select value="" onChange={e => { if (e.target.value) { if (e.target.value === "REJECTED") setConfirmReject(true); else setStatus(e.target.value, e.target.value === "APPROVED" || e.target.value === "SETTLED" ? { approved_amount_inr: amount ? +amount : claim.estimated_payable_inr } : {}); } }}
              disabled={busy} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">Move to…</option>
              {ALL_STATUSES.filter(s => s !== claim.status).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {(claim.status === "APPROVED" || claim.status === "SETTLED" || true) && (
              <div className="mt-2">
                <label className="text-xs font-semibold text-slate-500">Approved amount (₹)</label>
                <input type="number" min="0" value={amount} onChange={e => setAmount(e.target.value)} placeholder={claim.estimated_payable_inr ?? ""}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums" />
              </div>
            )}
            <div className="mt-3 border-t border-slate-100 pt-3">
              <label className="text-xs font-semibold text-slate-500">Add a note</label>
              <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="Context for the next person — and the customer timeline…"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <button onClick={addNote} disabled={busy || !note.trim()} className="mt-2 w-full rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-40">Add note</button>
            </div>
          </Card>

          {claim.status === "REJECT_RECOMMENDED" && <RejectDesk claim={claim} policy={policy} onConfirm={() => setStatus("REJECTED")} busy={busy} open={confirmReject} setOpen={setConfirmReject} />}

          <Card title={`Outbox for this claim (${notifications.length})`}>
            <div className="space-y-2">
              {notifications.map((n, i) => (
                <div key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200">
                  <div className="font-semibold text-slate-700">{n.template} <span className="font-normal text-slate-400">→ {n.recipient_role.replaceAll("_", " ").toLowerCase()}</span></div>
                  <div className="text-slate-500">{TEMPLATE_COPY[n.template] || <PayloadCopy template={n.template} payload={n.payload} /> || "Sent"}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">{fmtDT(n.created_at)}</div>
                </div>
              ))}
              {notifications.length === 0 && <p className="text-sm text-slate-400">Nothing sent — rejections are never automatic.</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Info({ k, v }) {
  return <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">{k}</dt><dd className="font-medium text-slate-800">{v}</dd></div>;
}

function Card({ title, children }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h2>
    {children}
  </section>;
}

function RejectDesk({ claim, policy, onConfirm, busy, open, setOpen }) {
  const reason = (claim.engine_reasons || [])[0] || "";
  const clause = (claim.flags || []).includes("POLICY_INACTIVE") ? "M-7 — policy not active on the incident date"
    : "M-6 — exclusion (licence / alcohol / commercial use / breakdown)";
  return (
    <Card title="⚖ Rejection desk — human confirmation required">
      <div className="rounded-lg bg-rose-50 p-3 text-xs leading-relaxed text-rose-900 ring-1 ring-rose-200">
        <div className="font-bold">Clause: {clause}</div>
        <div className="mt-1">{reason}</div>
        <div className="mt-2 border-t border-rose-200 pt-2">
          <b>The customer sees:</b> "Specialist reviewing your claim." Nothing has been sent — a machine never delivers a rejection.
        </div>
      </div>
      {!open ? (
        <button onClick={() => setOpen(true)} disabled={busy}
          className="mt-3 w-full rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40">
          Review rejection…
        </button>
      ) : (
        <div className="mt-3 rounded-lg border border-rose-300 bg-white p-3">
          <div className="text-sm font-bold text-slate-900">Confirm rejection of {claim.claim_id}?</div>
          <p className="mt-1 text-xs text-slate-600">This records the decision under {clause} and attributes it to you in the audit trail.</p>
          <div className="mt-3 flex gap-2">
            <button onClick={onConfirm} disabled={busy} className="flex-1 rounded-lg bg-rose-600 px-3 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-40">Confirm rejection</button>
            <button onClick={() => setOpen(false)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button>
          </div>
        </div>
      )}
    </Card>
  );
}
