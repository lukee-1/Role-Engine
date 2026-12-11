# Role-Engine

Paste a job link. Role Engine reads the posting, researches who is **really** hiring behind the
advert, checks hiring constraints against your profile, and prepares an application plan and
outreach drafts.

The eligibility check surfaces likely blockers early; it is not a legal determination. Verify
important requirements with the employer or a qualified adviser.

## The pipeline

A run processes eight stages in order. A failed stage pauses the run so you can retry it with
more information or continue without that stage's result. A blocked eligibility result stops the
pipeline before fit scoring and document generation.

| # | Stage | What it does |
|---|---|---|
| 1 | Read the posting | Fetches the URL and extracts company, role, requirements, clearance wording, deadline |
| 2 | Search the web | Three grouped searches across two providers, two attempts each |
| 3 | Research the employer | Identifies the real employer from boilerplate when the advert hides it |
| 4 | **Check hiring constraints** | Clearance, sponsorship, residency, start date. A blocked result stops later stages |
| 5 | Score your fit | Against your resume, including matches you would not think to claim |
| 6 | Write the plan | The document you send a hiring manager. Not a cover letter |
| 7 | Find who to contact | Real names only where a search result shows them; otherwise titles and the search string |
| 8 | Draft the outreach | Email, LinkedIn note, DM, two follow-ups, in your own writing style |

## What it refuses to do

- **Invent facts.** Every claim carries a confidence level and, where search was used, a URL.
- **Invent people.** Names appear only where a search result shows that person in that role.
- **Send anything.** Drafts are drafts. You copy, edit and send them yourself.
- **Guess when search fails.** The run stops and asks for what would unblock it.

Generated research and recommendations can be incomplete or wrong. Check sources before acting.

## Architecture

The browser drives the pipeline one stage per request. Next.js route handlers authenticate each
request, call the model/search providers, and save stage results to Supabase. Row-level security
scopes profiles and runs to their owner. See [ARCHITECTURE.md](ARCHITECTURE.md) for the component
map, request flow, data model, and trust boundaries.

## Setup

### 1. Supabase, for auth and storage

Make a free project at [supabase.com](https://supabase.com), then run `supabase/schema.sql` in
the SQL editor. It creates two tables with row-level security, so each person can only ever read
and write their own rows. Enable the Email authentication provider in Supabase; the app uses email
and password sign-in.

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

Use Node.js 22 or newer. Open [http://localhost:3000](http://localhost:3000), create an account,
and complete your profile before starting a run. `npm run lint` and `npm run build` are available
for local checks.

### 4. Deploy

Import the repo at [vercel.com/new](https://vercel.com/new), add the same variables under
Settings → Environment Variables, and deploy. Add the deployed site to Supabase's authentication
redirect URLs. The stage route is configured for up to 60 seconds; confirm the hosting plan
supports that function duration.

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

**Provider secrets stay on the server.** Every model and search call goes through a route
handler. The Supabase anon/publishable key is used by the browser and is restricted by RLS.

Profile information and run results are stored in Supabase. Anthropic and configured search
providers receive the content needed to perform their requests. Do not enter information you do
not want processed by those providers. Outreach remains draft text and is never sent by the app.

For detailed component responsibilities, request flow, data model, and failure behavior, see
[ARCHITECTURE.md](ARCHITECTURE.md).
