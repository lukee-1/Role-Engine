"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-client";

const WORD: Record<string, string> = { blocked: "Do not apply", risky: "Apply with care", eligible: "Clear to apply" };
const HUE: Record<string, string> = { blocked: "var(--bad)", risky: "var(--warn)", eligible: "var(--good)" };

export default function Runs() {
  const router = useRouter();
  const [runs, setRuns] = useState<any[] | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { router.push("/login"); return; }
      const { data } = await sb.from("runs").select("*").order("created_at", { ascending: false });
      setRuns(data ?? []);
    })();
  }, [router]);

  if (!runs) return <div className="wrap"><p className="status">Loading</p></div>;

  const count = (f: (r: any) => boolean) => runs.filter(f).length;
  const stats: [string, number][] = [
    ["Runs", runs.length],
    ["Clear", count((r) => r.gate?.verdict === "eligible")],
    ["Blocked", count((r) => r.gate?.verdict === "blocked")],
  ];

  return (
    <div className="wrap">
      <h2 className="pagetitle">Runs</h2>
      <div className="stats">
        {stats.map(([k, v]) => (
          <div className="stat" key={k}><div className="v">{v}</div><div className="k">{k}</div></div>
        ))}
      </div>
      {runs.length === 0 ? (
        <p className="empty">Nothing yet. <Link href="/">Paste a job link</Link>.</p>
      ) : (
        <div className="runs">
          {runs.map((r) => {
            const v = r.gate?.verdict;
            return (
              <button className="run" key={r.id} onClick={() => router.push(`/runs/${r.id}`)}>
                <div className="mark" style={v ? { background: HUE[v] } : undefined} />
                <div>
                  <div className="co">{r.employer || r.company || "Untitled"}</div>
                  <div className="ro">{r.parsed?.role || r.role || ""}</div>
                </div>
                <div className="right">
                  <div className="score">
                    {typeof r.fit?.score === "number" ? r.fit.score : v ? WORD[v] : "—"}
                  </div>
                  <div className="when">{String(r.created_at || "").slice(0, 10)}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
