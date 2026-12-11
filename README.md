# Role Engine

Paste a job link. It reads the posting, works out who is **really** hiring behind the recruiter
advert, checks whether you can legally be hired at all, and only then writes the application.

Built because most job applications are wasted on roles that were never open to you. The most
valuable thing this does is tell you not to apply.

## The pipeline

A run is eight stages. Each one either completes or stops the run — nothing downstream ever
executes on a failed stage's output.

| # | Stage | What it does |
|---|---|---|
| 1 | Read the posting | Fetches the URL and extracts company, role, requirements, clearance wording, deadline |
| 2 | Search the web | Three grouped searches across two providers, two attempts each |
| 3 | Research the employer | Identifies the real employer from boilerplate when the advert hides it |
| 4 | **Check you can be hired** | Clearance, sponsorship, residency, start date. **Blocks the run if you can't** |
| 5 | Score your fit | Against your resume, including matches you would not think to claim |
| 6 | Write the plan | The document you send a hiring manager. Not a cover letter |
| 7 | Find who to contact | Real names only where a search result shows them; otherwise titles and the search string |
| 8 | Draft the outreach | Email, LinkedIn note, DM, two follow-ups, in your own writing style |

### Why stage 4 exists

A UK national-security role will say "you will need to obtain eDV clearance" and nothing about
residency. DV vetting commonly needs around ten years in the country. A student three months into
a visa cannot be hired, no matter how good the application is. Stage 4 catches that in about
twenty seconds instead of a week.

## What it refuses to do

- **Invent facts.** Every claim carries a confidence level and, where search was used, a URL.
- **Invent people.** Names appear only where a search result shows that person in that role.
- **Send anything.** Drafts are drafts. You copy, edit and send them yourself.
- **Guess when search fails.** The run stops and asks for what would unblock it.

## Setup

### 1. Supabase, for auth and storage

Make a free project at [supabase.com](https://supabase.com), then run `supabase/schema.sql` in
the SQL editor. It creates two tables with row-level security, so each person can only ever read
and write their own rows.

### 2. Keys

| Variable | Where | Needed |
|---|---|---|
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) | yes |
| `ANTHROPIC_MODEL` | defaults to `claude-sonnet-5-5` | no |
| `TAVILY_API_KEY` | [tavily.com](https://tavily.com), free tier | yes |
| `PARALLEL_API_KEY` | [parallel.ai](https://parallel.ai) | no, second provider |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page | yes |

### 3. Run it

```bash
npm install
cp .env.example .env.local   # fill it in
npm run dev
```

### 4. Deploy

Import the repo at [vercel.com/new](https://vercel.com/new), add the same variables under
Settings → Environment Variables, and deploy. No other configuration is needed.

## How it's put together

```
app/
  page.tsx            the single input, the stage spine, failure recovery
  runs/               list, and one run with its five tabs
  profile/            background, proof points, writing sample, work eligibility
  login/              Supabase email and password
  api/stage/          runs one stage per request and saves the result
  api/search/         search on its own, to prove the key works before spending tokens
lib/
  stages.ts           the eight stages and their prompts
  search.ts           Parallel and Tavily behind one interface, with retries
  anthropic.ts        model calls
  md.ts               markdown rendering that escapes before it formats
supabase/schema.sql   two tables, row-level security on both
```

**One stage per HTTP request.** A whole run would exceed any serverless time limit, so the client
drives the sequence and each stage saves before the next begins. A failure costs you that stage,
not the run.

**Keys stay on the server.** Every model and search call goes through a route handler. Nothing
secret reaches the browser.
