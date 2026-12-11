/* The pipeline. Each stage either returns its patch or throws StageError, which
   stops the run. Nothing downstream ever runs on a failed stage's output. */

import { askJson, askText } from "./anthropic";
import { search, readPage } from "./search";

export class StageError extends Error {
  why: string;
  ask: boolean;
  placeholder: string;
  canSkip: boolean;
  constructor(message: string, o: { why: string; ask?: boolean; placeholder?: string; canSkip?: boolean }) {
    super(message);
    this.why = o.why;
    this.ask = o.ask ?? false;
    this.placeholder = o.placeholder ?? "";
    this.canSkip = o.canSkip ?? false;
  }
}

export const STAGES = [
  "read", "search", "research", "gate", "fit", "plan", "people", "outreach",
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  read: "Read the posting",
  search: "Search the web",
  research: "Research the employer",
  gate: "Check you can be hired",
  fit: "Score your fit",
  plan: "Write the plan",
  people: "Find who to contact",
  outreach: "Draft the outreach",
};

const RULES = `
Rules:
- Where search results are given below, answer only from them and cite the URL on each claim.
- Mark every factual claim "high", "medium" or "low" confidence.
- Never invent numbers, customers, funding, internal details, or the name of a private person.
  A fabricated fact sent to someone who works there ends the application.
- Recruiters and job boards repost adverts without naming the client. If the advert describes the
  employer instead of naming it, identify the real employer from the search results: distinctive
  phrasing, headcount figures and office locations appear verbatim on their own careers site.
- Put anything that still needs checking into "verify".`;

export type Run = Record<string, any>;
export type Profile = Record<string, any>;

export async function runStage(
  stage: Stage, run: Run, profile: Profile, extra = ""
): Promise<Partial<Run>> {
  switch (stage) {

    /* 1 ─ read the posting, from a URL alone if that is all there is */
    case "read": {
      let page: string = run.page || "";
      if (run.url && (!run.company || !run.role) && !page) {
        const got = await readPage(
          run.url,
          "The full job posting: title, employer, location, responsibilities, requirements, clearance and visa wording."
        );
        if (!got) {
          throw new StageError("Could not read that link.", {
            why: "The page did not come back. It may need a login or block automated readers. Paste the job text instead, or try the posting on the employer's own careers site.",
            ask: true, placeholder: "Paste the job description text, or another URL",
          });
        }
        page = got;
      }
      const source = page || run.jd || "";
      const parsed = await askJson(`Read this job posting and return JSON.
${RULES}
${run.company ? "Advertised company: " + run.company : ""}
${run.role ? "Role as given: " + run.role : ""}
${run.url ? "URL: " + run.url : ""}
${extra ? "The person added: " + extra : ""}

POSTING:
${source || "(nothing beyond the fields above)"}

JSON shape: {"company":"the employer named on the advert","role":"exact job title","location":"",
"role_family":"swe-backend|swe-frontend|swe-fullstack|ai-ml|ai-application|data|platform-infra|security|mobile|qa-sdet|fde-solutions|research-eng|other",
"seniority":"intern|junior|mid|senior|staff|lead","must_have":[{"skill":"","quote":""}],
"nice_to_have":[{"skill":""}],"stack":[""],"responsibilities":[""],
"clearance_wording":"any text about clearance, vetting, nationality or right to work, quoted; empty if none",
"deadline":"","signals":[{"signal":"","implication":""}],"open_questions":[""]}`, 3000);

      if (!parsed?.company || !parsed?.role) {
        throw new StageError("Could not work out the company and role.", {
          why: "The posting did not give enough to go on. Type the company and role, or paste the job text.",
          ask: true, placeholder: "Company and role, or the job text",
        });
      }
      return { page: page.slice(0, 24000), parsed, company: run.company || parsed.company, role: run.role || parsed.role };
    }

    /* 2 ─ search. A failure here stops the run rather than guessing. */
    case "search": {
      const p = run.parsed || {};
      const groups = [
        { o: "Identify the real employer behind this advert and what they build. Recruiters repost adverts without naming the client; the advert's distinctive phrasing and headcount figures appear verbatim on the real employer's careers site.",
          q: [`${p.company} ${p.role}`, String(p.responsibilities?.[0] || `${p.company} company`).slice(0, 70), `${p.company} careers`] },
        { o: "What this employer has built and shipped in the last 18 months, and their engineering and AI stack.",
          q: [`${p.company} AI machine learning 2026`, `${p.company} engineering blog stack`, `${p.company} news 2026`] },
        { o: "Eligibility: security clearance level, visa sponsorship, residency or nationality requirements, start date.",
          q: [`${p.company} ${p.role} security clearance`, `${p.company} visa sponsorship skilled worker`, `${p.company} graduate eligibility`] },
      ];
      const found: string[] = [];
      for (const g of groups) {
        const t = await search(g.o, g.q);
        if (t) found.push(`### ${g.o}\n${t}`);
      }
      if (extra && /^https:\/\//.test(extra)) {
        const t = await readPage(extra, "Who this employer is and what they build.");
        if (t) found.push(`### Page you supplied\n${t}`);
      }
      if (!found.length) {
        throw new StageError("Search returned nothing.", {
          why: "Both providers were tried twice and neither answered. Check TAVILY_API_KEY is set and has credit, or paste the employer's careers page URL and the run will use that instead.",
          ask: true, placeholder: "Employer careers page URL", canSkip: true,
        });
      }
      return { evidence: found.join("\n\n").slice(0, 60000), searched: found.length };
    }

    case "research": {
      const p = run.parsed || {};
      const research = await askJson(`Research the employer behind this role.
${RULES}
Advertised as: ${p.company} — ${p.role}
${run.evidence ? "SEARCH RESULTS:\n" + run.evidence : "No search results. Say what you do not know."}

JSON shape: {"real_employer":"","employer_evidence":"url proving it","advertiser":"the board or recruiter, if different",
"what_they_build":"","recent_work":[{"what":"","when":"","url":"","confidence":""}],
"stack":[{"item":"","url":"","confidence":""}],"business_situation":"",
"where_role_creates_value":[{"problem":"","why_it_matters":""}],
"likely_next":[{"prediction":"","reasoning":""}],"verify":[""],"unknowns":[""]}`, 4000);
      return { research, employer: research.real_employer || p.company };
    }

    case "gate": {
      const p = run.parsed || {};
      const gate = await askJson(`Decide whether this person can realistically be hired for this role.
${RULES}
ROLE: ${p.role} at ${run.employer}
CLEARANCE WORDING FROM THE ADVERT: ${p.clearance_wording || "(none found)"}
${run.evidence ? "SEARCH RESULTS:\n" + String(run.evidence).slice(0, 30000) : ""}
THEIR SITUATION: ${profile.eligibility || "not stated"}
THEIR BACKGROUND: ${String(profile.resume || "").slice(0, 2000)}

Check: security clearance; right to work and sponsorship; residency, nationality or export-control
limits; start date against their availability; location and on-site demands.
Be blunt. A polite maybe wastes their week.

JSON shape: {"verdict":"eligible|risky|blocked","headline":"one sentence they can act on",
"blockers":[{"issue":"","evidence":"","severity":"hard|soft","what_to_do":""}],
"questions_for_recruiter":[""],"if_blocked_try_instead":[""]}`, 3000);
      return { gate, status: gate?.verdict === "blocked" ? "blocked" : "running" };
    }

    case "fit": {
      const p = run.parsed || {};
      const fit = await askJson(`Score this candidate against this role, honestly.
${RULES}
ROLE: ${p.role} at ${run.employer}
REQUIREMENTS: ${JSON.stringify(p.must_have || [])}
STACK: ${JSON.stringify(p.stack || [])}
RESUME:
${profile.resume}
VERIFIED CLAIMS, the only ones that may be quoted:
${profile.proof || "none"}

Find matches they would not think to claim: their work that meets a requirement in different words.

JSON shape: {"score":0,"verdict":"strong|stretch|reach|skip","reasoning":"",
"covered":[{"requirement":"","evidence":"","strength":"direct|adjacent|transferable"}],
"gaps":[{"gap":"","why_it_matters":"","how_to_close":""}],
"hidden_strengths":[{"requirement":"","their_work":"","why_it_counts":""}]}`, 4000);
      return { fit };
    }

    case "plan": {
      const p = run.parsed || {};
      const plan = await askText(`Write the document this candidate sends the hiring manager.
${RULES}
Not a cover letter. An outside-in plan proving they understand the company's problem. The best
outcome is the reader thinking "this is wrong about point two, let me explain" — that starts a
conversation.

ROLE: ${p.role} at ${run.employer}
RESEARCH: ${JSON.stringify(run.research)}
FIT: ${JSON.stringify(run.fit)}
QUOTE THESE EXACTLY, never embellish: ${profile.proof || "none"}

Markdown, 700-1000 words, first person, plain and direct. No "passionate", no "leverage", no
exclamation marks. Never claim experience the resume does not show. Sections:
# a title naming the company and role
## What I understand you're building  (specific and cited; mark guesses as guesses)
## Three problems I'd want to own
## How I'd approach the first one  (the approach, the tradeoff taken, the one rejected, how it is
   measured, what would make you abandon it)
## First ninety days  (30 diagnose, 60 ship one narrow thing, 90 compound — say what you'd find out)
## What I'd need to learn  (the real gaps with a closing plan; do not soften)
## Where I'm probably wrong  (3-4 things only an insider could know)`, 6000);
      return { plan };
    }

    case "people": {
      const p = run.parsed || {};
      const ev = await search(
        `People who currently work at ${run.employer} in or near this role, and the company's email address format.`,
        [`site:linkedin.com/in ${run.employer} ${p.role}`, `${run.employer} head of engineering AI`, `${run.employer} email format`]
      );
      const people = await askJson(`Who should this candidate contact at ${run.employer}?
${RULES}
${ev ? "SEARCH RESULTS — name real people only where these clearly show them in that role, with the URL:\n" + ev.slice(0, 26000) : "No search results: do not name anyone."}

Where the results do not show a person, give the titles to look for and the search string that
finds them. Infer the email format and say how confident you are and why.

JSON shape: {"email_domain":"","email_patterns":[{"pattern":"","example":"","confidence":"","why":""}],
"targets":[{"which":"hiring owner|practitioner","named_person":{"name":"","title":"","url":"","confidence":""},
"titles_to_look_for":[""],"linkedin_search":"","how_to_verify":""}],
"free_routes":[""],"verify":[""]}`, 3000);
      return { people };
    }

    case "outreach": {
      const p = run.parsed || {};
      const outreach = await askJson(`Write the outreach.
${RULES}
ROLE: ${p.role} at ${run.employer}
WHAT THEY SHIPPED RECENTLY: ${JSON.stringify((run.research?.recent_work || []).slice(0, 4))}
FIT SUMMARY: ${String(run.fit?.reasoning || "").slice(0, 900)}
${profile.voice ? "WRITE IN THIS PERSON'S STYLE:\n" + profile.voice : "No writing sample — keep it short and plain."}

Email: 5-9 sentences. One specific thing about their work from the research, not the careers page;
the connection to the role in one line; the plan document framed as something made, not admired;
one ask. Banned: "I hope this finds you well", "I came across your profile", "passionate about",
"leverage", "reaching out", exclamation marks, any mention of AI or a tool doing the research.
Never use a bracketed placeholder for a fact — if you do not have it, leave that sentence out.

JSON shape: {"subject":"lowercase, specific, six words max",
"email_to_manager":"","email_to_practitioner":"","linkedin_note":"under 300 characters",
"linkedin_dm":"","followup_day4":"","followup_day11":""}`, 3000);
      return { outreach, status: "ready" };
    }
  }
}
