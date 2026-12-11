/* Web search behind one interface, so a dead provider is a fallback and not a
   dead run. Keys live here on the server and never reach the browser. */

export type Finding = { objective: string; text: string };

const TAVILY = "https://api.tavily.com/search";
const PARALLEL = "https://api.parallel.ai/v1beta/search";

async function tavily(objective: string, queries: string[]): Promise<string | null> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return null;
  const parts: string[] = [];
  for (const q of queries.slice(0, 3)) {
    try {
      const r = await fetch(TAVILY, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ query: q, max_results: 8, search_depth: "advanced" }),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const rows = (j.results || []).map(
        (x: any) => `- ${x.title}\n  ${x.url}\n  ${String(x.content || "").slice(0, 700)}`
      );
      if (rows.length) parts.push(`QUERY: ${q}\n${rows.join("\n")}`);
    } catch { /* try the next query */ }
  }
  return parts.length ? parts.join("\n\n") : null;
}

async function parallel(objective: string, queries: string[]): Promise<string | null> {
  const key = process.env.PARALLEL_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch(PARALLEL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key },
      body: JSON.stringify({
        objective: objective.slice(0, 400),
        search_queries: queries.slice(0, 5).map((q) => q.slice(0, 90)),
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const rows = (j.results || []).map(
      (x: any) => `- ${x.title}\n  ${x.url}\n  ${(x.excerpts || []).join("\n  ").slice(0, 1200)}`
    );
    return rows.length ? rows.join("\n\n") : null;
  } catch {
    return null;
  }
}

/** Two providers, two attempts each. Returns null only when all four fail. */
export async function search(objective: string, queries: string[]): Promise<string | null> {
  for (const run of [parallel, tavily]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await run(objective, queries.filter(Boolean));
      if (out) return out.slice(0, 30000);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  return null;
}

/** Read one page. Used when the only input is a job URL. */
export async function readPage(url: string, objective: string): Promise<string | null> {
  const key = process.env.TAVILY_API_KEY;
  if (key) {
    try {
      const r = await fetch("https://api.tavily.com/extract", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ urls: [url], extract_depth: "advanced" }),
      });
      if (r.ok) {
        const j = await r.json();
        const txt = (j.results || []).map((x: any) => x.raw_content || "").join("\n");
        if (txt.trim().length > 200) return txt.slice(0, 40000);
      }
    } catch { /* fall through */ }
  }
  // Last resort: fetch it directly and strip the tags.
  try {
    const r = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; RoleEngine/1.0)" },
      redirect: "follow",
    });
    if (!r.ok) return null;
    const html = await r.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return text.length > 200 ? text.slice(0, 40000) : null;
  } catch {
    return null;
  }
}
