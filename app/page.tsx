"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-client";

const STAGES = [
  ["read", "Read the posting"], ["search", "Search the web"],
  ["research", "Research the employer"], ["gate", "Check you can be hired"],
  ["fit", "Score your fit"], ["plan", "Write the plan"],
  ["people", "Find who to contact"], ["outreach", "Draft the outreach"],
] as const;

type Mark = "wait" | "doing" | "done" | "fail";
type Problem = { error: string; why?: string; ask?: boolean; placeholder?: string; canSkip?: boolean };

export default function Start() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [url, setUrl] = useState("");
  const [manual, setManual] = useState(false);
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [jd, setJd] = useState("");
  const [err, setErr] = useState("");
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [running, setRunning] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [from, setFrom] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [help, setHelp] = useState("");

  useEffect(() => {
    (async () => {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data } = await sb.from("profiles").select("resume").eq("id", user.id).single();
      if (!data?.resume) { router.push("/profile"); return; }
      setReady(true);
    })();
  }, [router]);

  async function begin() {
    setErr("");
    if (!url.trim() && !(company.trim() && role.trim())) {
      setErr("Give a job link, or open the manual fields and type a company and role.");
      return;
    }
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { router.push("/login"); return; }
    const { data, error } = await sb.from("runs").insert({
      user_id: user.id, url: url.trim(), company: company.trim(), role: role.trim(),
      jd: jd.trim(), status: "running",
    }).select().single();
    if (error || !data) { setErr("Could not start the run: " + (error?.message || "unknown")); return; }
    setRunId(data.id); setMarks({}); setFrom(0); setProblem(null);
    await drive(data.id, 0, "");
  }

  async function drive(id: string, start: number, extra: string) {
    setRunning(true); setProblem(null);
    try {
      for (let i = start; i < STAGES.length; i++) {
        const [key] = STAGES[i];
        setFrom(i);
        setMarks((m) => ({ ...m, [key]: "doing" }));
        const res = await fetch("/api/stage", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId: id, stage: key, extra: i === start ? extra : "" }),
        });
        const body = await res.json();
        if (!res.ok) {
          setMarks((m) => ({ ...m, [key]: "fail" }));
          setProblem(body as Problem);
          return;
        }
        setMarks((m) => ({ ...m, [key]: "done" }));
        if (body.stop) break;
      }
      router.push(`/runs/${id}`);
    } catch (e: any) {
      setMarks((m) => ({ ...m, [STAGES[start][0]]: "fail" }));
      setProblem({ error: "The request failed: " + (e?.message || "unknown"),
        why: "Everything finished before this is saved. Try again.", ask: true, canSkip: true });
    } finally {
      setRunning(false);
    }
  }

  if (!ready) return <div className="wrap narrow"><p className="status">Loading</p></div>;

  return (
    <div className="wrap narrow">
      <h1 className="display">Paste a job link.</h1>
      <p className="sub">That is the whole input. It reads the posting, finds who is really hiring,
        and tells you whether you can be hired at all before writing a word.</p>

      <form className="bigfield" onSubmit={(e) => { e.preventDefault(); begin(); }}>
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)}
               placeholder="https://company.com/careers/ai-engineer" disabled={running} />
        <button className="go" disabled={running}>{running ? "Running" : "Run"}</button>
      </form>

      <button className="linky" onClick={() => setManual(!manual)}>
        {manual ? "Hide the manual fields" : "No link? Type the company and role instead"}
      </button>

      {manual && (
        <div style={{ marginTop: 24, paddingTop: 24, borderTop: "1px solid var(--line)" }}>
          <div className="pair">
            <label>Company<input value={company} onChange={(e) => setCompany(e.target.value)} /></label>
            <label>Role<input value={role} onChange={(e) => setRole(e.target.value)} /></label>
          </div>
          <label className="full">Job description, if you have it
            <textarea rows={6} value={jd} onChange={(e) => setJd(e.target.value)}
              placeholder="Paste the posting text. Optional — it sharpens everything." /></label>
          <button className="go wide" onClick={begin} disabled={running}>Run</button>
        </div>
      )}

      {err && <p className="note err" style={{ marginTop: 14 }}>{err}</p>}

      <ol className="spine">
        {STAGES.map(([k, label], i) => {
          const st = marks[k] || "wait";
          return (
            <li key={k} className={st === "wait" ? "" : st}>
              <span className="n">{String(i + 1).padStart(2, "0")}</span>
              <span className="t">{label}</span>
              <span className="m">{st === "done" ? "done" : st === "fail" ? "failed" : ""}</span>
            </li>
          );
        })}
      </ol>

      {problem && (
        <div className="recover">
          <h3>{problem.error}</h3>
          <p>{problem.why}</p>
          {problem.ask && (
            <div className="bigfield small">
              <input value={help} onChange={(e) => setHelp(e.target.value)}
                     placeholder={problem.placeholder || ""} />
              <button className="go" onClick={() => runId && drive(runId, from, help)}>Try again</button>
            </div>
          )}
          {!problem.ask && (
            <button className="go" style={{ marginTop: 14 }}
                    onClick={() => runId && drive(runId, from, "")}>Try again</button>
          )}
          {problem.canSkip && (
            <button className="linky" onClick={() => runId && drive(runId, from + 1, "")}>
              Continue without it, and mark the run unverified
            </button>
          )}
        </div>
      )}
    </div>
  );
}
