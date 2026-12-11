import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { runStage, StageError, type Stage, STAGES } from "@/lib/stages";

export const maxDuration = 60;        // one stage per request keeps us inside this
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  let body: { runId?: string; stage?: string; extra?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Bad request body." }, { status: 400 }); }

  const stage = body.stage as Stage;
  if (!STAGES.includes(stage)) return NextResponse.json({ error: "Unknown stage." }, { status: 400 });
  if (!body.runId) return NextResponse.json({ error: "Missing runId." }, { status: 400 });

  // RLS means this only ever returns a row the signed-in person owns.
  const { data: run, error: runErr } = await sb
    .from("runs").select("*").eq("id", body.runId).single();
  if (runErr || !run) return NextResponse.json({ error: "Run not found." }, { status: 404 });

  const { data: profile } = await sb
    .from("profiles").select("*").eq("id", user.id).single();
  if (!profile?.resume) {
    return NextResponse.json({ error: "Save your background first." }, { status: 400 });
  }

  try {
    const patch = await runStage(stage, run, profile, body.extra || "");
    const { error: upErr } = await sb
      .from("runs")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", run.id);
    if (upErr) throw new Error("Could not save the result: " + upErr.message);

    const { data: fresh } = await sb.from("runs").select("*").eq("id", run.id).single();
    return NextResponse.json({ ok: true, run: fresh, stop: patch.status === "blocked" });
  } catch (e: any) {
    if (e instanceof StageError) {
      return NextResponse.json({
        error: e.message, why: e.why, ask: e.ask,
        placeholder: e.placeholder, canSkip: e.canSkip,
      }, { status: 422 });
    }
    return NextResponse.json({
      error: `Stage "${stage}" stopped: ${e?.message || "unknown error"}`,
      why: "Everything finished before this is saved. Try again, or add anything that would help.",
      ask: true, placeholder: "Anything that helps", canSkip: true,
    }, { status: 500 });
  }
}
