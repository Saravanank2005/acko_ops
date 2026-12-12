import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { api, inr, fmtDT, hoursSince } from "./api.js";
import { Queue } from "./queue.jsx";
import { ClaimDetail } from "./detail.jsx";
import "./index.css";

function App() {
  const [route, setRoute] = useState(window.location.hash || "#/queue");
  const [claimId, setClaimId] = useState(null);

  window.addEventListener("hashchange", () => setRoute(window.location.hash));

  const go = (hash) => { window.location.hash = hash; setRoute(hash); };
  const openClaim = (id) => { setClaimId(id); go(`#/claim/${id}`); };
  const back = () => go("#/queue");

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-10 border-b border-white/60 bg-white/70 shadow-[0_1px_0_rgb(15_23_42/0.04)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <button onClick={back} className="group flex items-center gap-2.5 font-extrabold tracking-tight text-slate-900">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-sm text-white shadow-lg shadow-slate-900/25 transition-transform group-hover:scale-105">CD</span>
            <span className="text-lg">ClaimDesk <span className="font-bold text-slate-400">Ops</span></span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 ring-1 ring-amber-200">Claims desk</span>
          </button>
          <div className="flex items-center gap-3 text-xs font-medium text-slate-400">
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700 ring-1 ring-emerald-200">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"></span></span>
              live
            </span>
          </div>
        </div>
      </header>
      {route.startsWith("#/claim/")
        ? <ClaimDetail claimId={claimId || route.split("/")[2]} back={back} />
        : <Queue openClaim={openClaim} />}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
