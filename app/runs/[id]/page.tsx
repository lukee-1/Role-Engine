"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-client";
import { md } from "@/lib/md";

const WORD: Record<string, string> = { blocked: "Do not apply", risky: "Apply with care", eligible: "Clear to apply" };
const CLS: Record<string, string> = { blocked: "v-blocked", risky: "v-risky", eligible: "v-eligible" };
const TABS = ["plan", "verdict", "research", "people", "outreach"] as const;
const https = (u: any) => (String(u || "").startsWith("https://") ? String(u) : "");

function Copy({ get }: { get: () => string }) {
  const [label, setLabel] = useState("Copy");
  return (
    <button onClick={async () => {
      try { await navigator.clipboard.writeText(get()); setLabel("Copied"); }
      catch { setLabel("Copy blocked"); }
      setTimeout(() => setLabel("Copy"), 1600);
    }}>{label}</button>
  );
}
const Row = ({ k, v, conf }: { k: string; v: string; conf?: string }) => (
  <div className="row"><span className="k">{k}</span>
    <span className="v">{v || "—"}{conf && <span className="conf"> {conf}</span>}</span></div>
);

export default function RunPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [r, setR] = useState<any>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("plan");

  useEffect(() => {
    (async () => {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data } = await sb.from("runs").select("*").eq("id", id).single();
      if (!data) { router.push("/runs"); return; }
      setR(data);
    })();
  }, [id, router]);

  if (!r) return <div className="wrap"><p className="status">Loading</p></div>;

  const g = r.gate, R = r.research, P = r.people, O = r.outreach;
  const bits = [
    typeof r.fit?.score === "number" ? `Fit ${r.fit.score} of 100, ${r.fit.verdict || ""}` : "",
    r.parsed?.location || "",
    R?.advertiser && R.advertiser !== r.employer ? `advertised by ${R.advertiser}` : "",
  ].filter(Boolean);

  const facts = (title: string, arr: any[], f: (x: any) => { w: string; url?: string; c?: string }) =>
    (arr || []).length ? (
      <div key={title}>
        <h2 style={{ font: "600 15px var(--sans)", margin: "26px 0 6px", color: "var(--ink2)" }}>{title}</h2>
        {arr.map((x, i) => { const o = f(x); return (
          <div className="fact" key={i}>
            <div className="w">{o.w}</div>
            <div className="src">
              {https(o.url) && <a href={https(o.url)} target="_blank" rel="noopener noreferrer">source</a>}
              {o.c && <span className="conf"> {o.c}</span>}
            </div>
          </div>); })}
      </div>
    ) : null;

  return (
    <div className="wrap">
      <Link className="linky back" href="/runs">All runs</Link>

      {g?.verdict && (
        <div className={`vstrip ${CLS[g.verdict] || ""}`}>
          <b>{WORD[g.verdict] || g.verdict}</b><span>{g.headline}</span>
        </div>
      )}

      <h2 className="pagetitle">{(r.employer || r.company || "")} — {r.parsed?.role || r.role || ""}</h2>
      <p className="sub tight">{bits.join("  ·  ")}</p>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
            {t === "plan" ? "Plan" : t === "verdict" ? "Verdict" : t === "research" ? "Research"
              : t === "people" ? "Contacts" : "Outreach"}
          </button>
        ))}
      </nav>

      <div className="panel">
        {tab === "plan" && (r.plan
          ? <><div className="doc" dangerouslySetInnerHTML={{ __html: md(r.plan) }} />
              <div className="save"><Copy get={() => r.plan} /></div></>
          : g?.verdict === "blocked"
            ? <p className="caveat">No plan was written. The run stopped at the eligibility check, which is the point — see Verdict.</p>
            : <p className="empty">No plan document yet.</p>)}

        {tab === "verdict" && (g ? <>
          {g.headline && <p className="caveat">{g.headline}</p>}
          {(g.blockers || []).map((b: any, i: number) => (
            <div className="blocker" key={i}>
              <div className={b.severity === "hard" ? "lab" : "lab soft"}>
                {b.severity === "hard" ? "Blocker" : "Risk"}</div>
              <div className="txt">{b.issue}</div>
              {b.what_to_do && <div className="fix">{b.what_to_do}</div>}
              {b.evidence && <div className="fix">{b.evidence}</div>}
            </div>
          ))}
          {(g.questions_for_recruiter || []).length > 0 && (
            <div className="alts"><h4>Ask the recruiter</h4>
              <ul>{g.questions_for_recruiter.map((q: string, i: number) => <li key={i}>{q}</li>)}</ul></div>)}
          {(g.if_blocked_try_instead || []).length > 0 && (
            <div className="alts"><h4>Spend the time here instead</h4>
              <ul>{g.if_blocked_try_instead.map((q: string, i: number) => <li key={i}>{q}</li>)}</ul></div>)}
        </> : <p className="empty">No eligibility check on this run.</p>)}

        {tab === "research" && (R ? <>
          {R.real_employer && <p className="caveat">Real employer: {R.real_employer}
            {R.advertiser && R.advertiser !== R.real_employer ? `, advertised by ${R.advertiser}` : ""}</p>}
          <div className="doc">
            {R.what_they_build && <><h2>What they build</h2>
              <div dangerouslySetInnerHTML={{ __html: md(R.what_they_build) }} /></>}
            {R.business_situation && <><h2>Where the business is</h2>
              <div dangerouslySetInnerHTML={{ __html: md(R.business_situation) }} /></>}
          </div>
          {facts("Shipped recently", R.recent_work, (x) => ({ w: `${x.what}${x.when ? ` (${x.when})` : ""}`, url: x.url, c: x.confidence }))}
          {facts("Stack", R.stack, (x) => ({ w: x.item, url: x.url, c: x.confidence }))}
          {facts("Where this role creates value", R.where_role_creates_value, (x) => ({ w: `${x.problem}${x.why_it_matters ? ` — ${x.why_it_matters}` : ""}` }))}
          {facts("Likely next", R.likely_next, (x) => ({ w: `${x.prediction}${x.reasoning ? ` — ${x.reasoning}` : ""}` }))}
          {facts("Check before sending", R.verify, (x) => ({ w: String(x) }))}
          {facts("Not known", R.unknowns, (x) => ({ w: String(x) }))}
        </> : <p className="empty">No research on this run.</p>)}

        {tab === "people" && (P ? <>
          <p className="caveat">Names appear only where a search result showed the person in that role.
            Where none did, you get the titles and the search that finds them. Verify an address before you send to it.</p>
          {(P.targets || []).map((t: any, i: number) => {
            const np = t.named_person || {};
            return (
              <div className="person" key={i}>
                <div className="nm">{np.name || (t.which === "hiring owner" ? "Hiring owner — not named" : "Practitioner — not named")}</div>
                <div className="ti">{np.title || (t.which === "hiring owner" ? "The person who owns the hire" : "Someone doing the job now")}</div>
                {https(np.url) && <div className="row"><span className="k">Profile</span>
                  <span className="v"><a href={https(np.url)} target="_blank" rel="noopener noreferrer">{np.url}</a>
                  {np.confidence && <span className="conf"> {np.confidence}</span>}</span></div>}
                {(t.titles_to_look_for || []).length > 0 && <Row k="Titles" v={t.titles_to_look_for.join(", ")} />}
                {t.linkedin_search && <div className="row"><span className="k">Search</span>
                  <span className="v">{t.linkedin_search} <Copy get={() => t.linkedin_search} /></span></div>}
                {t.how_to_verify && <Row k="Verify" v={t.how_to_verify} />}
              </div>
            );
          })}
          {(P.email_patterns || []).length > 0 && (
            <div className="person"><div className="nm">Likely email format</div>
              {P.email_domain && <Row k="Domain" v={P.email_domain} />}
              {P.email_patterns.map((x: any, i: number) => (
                <Row key={i} k={x.pattern || "pattern"} v={`${x.example || ""}${x.why ? ` — ${x.why}` : ""}`} conf={x.confidence} />))}
            </div>)}
          {(P.free_routes || []).length > 0 && (
            <div className="person"><div className="nm">Free ways to find the real address</div>
              <div className="doc"><ul>{P.free_routes.map((f: string, i: number) => <li key={i}>{f}</li>)}</ul></div></div>)}
        </> : <p className="empty">No contacts on this run.</p>)}

        {tab === "outreach" && (O ? <>
          <p className="caveat">Nothing is sent for you. Copy it, make it sound like you, send it yourself.</p>
          {([["Email to the hiring owner", O.email_to_manager, O.subject],
             ["Email to a practitioner", O.email_to_practitioner, O.subject],
             ["LinkedIn connection note", O.linkedin_note, null],
             ["LinkedIn message", O.linkedin_dm, null],
             ["Follow-up, day 4", O.followup_day4, null],
             ["Follow-up, day 11", O.followup_day11, null]] as [string, string, string | null][])
            .filter(([, body]) => body)
            .map(([label, body, subj]) => (
              <div className="draft" key={label}>
                <header>
                  <span>{label}</span>
                  {label.startsWith("LinkedIn connection") && (
                    <span className="cnt" style={body.length > 300 ? { color: "var(--bad)" } : undefined}>
                      {body.length}/300</span>)}
                  <Copy get={() => (subj ? `Subject: ${subj}\n\n` : "") + body} />
                </header>
                {subj && <div className="subj">Subject: {subj}</div>}
                <div className="body">{body}</div>
              </div>))}
        </> : <p className="empty">No drafts on this run.</p>)}
      </div>
    </div>
  );
}
