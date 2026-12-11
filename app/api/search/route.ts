import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { search } from "@/lib/search";

export const maxDuration = 30;
export const dynamic = "force-dynamic";

/** Exposed so the app can prove search works before a run burns model tokens. */
export async function POST(req: NextRequest) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { objective, queries } = await req.json();
  if (!objective || !Array.isArray(queries)) {
    return NextResponse.json({ error: "Need an objective and queries." }, { status: 400 });
  }
  const text = await search(String(objective), queries.map(String));
  if (!text) {
    return NextResponse.json({
      error: "No search provider answered.",
      why: "Check TAVILY_API_KEY is set in your environment variables and the account has credit.",
    }, { status: 503 });
  }
  return NextResponse.json({ ok: true, text });
}
