# Architecture

## Overview

Role Engine is a Next.js App Router application. The browser owns the workflow and advances an
eight-stage job-research pipeline. Each stage is a separate HTTP request so progress can be saved
between stages and a failed stage can be retried without repeating completed work.

```mermaid
flowchart LR
  Browser[Browser UI] -->|Supabase session| Auth[Supabase Auth]
  Browser -->|Read/write owned data| DB[(Supabase Postgres + RLS)]
  Browser -->|POST stage| StageRoute[POST /api/stage]
  Browser -->|Test search| SearchRoute[POST /api/search]
  StageRoute --> Pipeline[lib/stages.ts]
  Pipeline --> Model[Anthropic API]
  Pipeline --> Search[lib/search.ts]
  SearchRoute --> Search
  Search --> Tavily[Tavily]
  Search --> Parallel[Parallel, optional]
  Pipeline -->|Persist stage patch| DB
```

## Components

| Area | Responsibility |
|---|---|
| `app/page.tsx` | Checks sign-in/profile prerequisites, creates a run, and calls the stage endpoint sequentially. Provides retry and continue-with-unverified controls. |
| `app/profile/page.tsx` | Captures the candidate profile and saves it to Supabase. |
| `app/runs/` | Lists saved runs and displays plan, eligibility, research, contacts, and outreach results. |
| `app/login/page.tsx` | Email/password authentication through Supabase Auth. |
| `app/api/stage/route.ts` | Authenticates, validates the requested stage, loads the owned run and profile, runs one stage, and persists its patch. |
| `app/api/search/route.ts` | Authenticated search-provider check for the UI. |
| `lib/stages.ts` | Defines stage order, prompts, and result/error handling. |
| `lib/anthropic.ts` | Server-side Anthropic client and text/JSON response helpers. |
| `lib/search.ts` | Search-provider fallback, retries, and job-page extraction. |
| `lib/supabase-client.ts` | Browser Supabase client using the user's session. |
| `lib/supabase-server.ts` and `middleware.ts` | Server Supabase client and session-cookie refresh. |
| `supabase/schema.sql` | `profiles` and `runs` tables, index, and row-level security policies. |

## Run lifecycle

1. The browser checks that a user is signed in and has saved a resume/profile.
2. The browser inserts a `runs` row with the job URL and any manual inputs. RLS scopes that row
   to the signed-in user through `user_id`.
3. The browser posts the run ID and current stage to `/api/stage`.
4. The route verifies the Supabase user, reads the run and profile through the session-scoped
   Supabase client, then calls `runStage`.
5. A stage may call Anthropic, search providers, or page extraction. On success, the route stores
   that stage's result and returns the updated run.
6. The browser advances to the next stage. A `StageError` pauses the sequence and returns recovery
   guidance; the user can retry with additional context or skip where allowed.
7. The eligibility stage can set the run status to `blocked`. The route returns a stop signal and
   the browser does not call downstream stages. A successful outreach stage sets status to `ready`.

Stage order is `read` → `search` → `research` → `gate` → `fit` → `plan` → `people` → `outreach`.
The client contains the matching order for orchestration; keep it aligned with `STAGES` in
`lib/stages.ts` when adding or reordering stages.

## Data model

### `profiles`

One row per Supabase Auth user. Stores candidate details, work eligibility, resume/background,
verified proof points, writing sample, and target preferences. The primary key is the auth user ID.

### `runs`

One row per job workflow. Stores the input URL and job details, current status, and outputs from
each stage (`parsed`, `research`, `gate`, `fit`, `plan`, `people`, and `outreach`). `user_id`
associates the run with its owner; `created_at` supports the run history.

## Trust and security boundaries

- Middleware refreshes Supabase session cookies. Route handlers independently call
  `auth.getUser()` and reject unauthenticated requests.
- Database reads and writes use the session-aware Supabase client and rely on RLS policies that
  compare `auth.uid()` with the profile ID or run `user_id`. Do not bypass these policies with a
  service-role key in user-facing request paths.
- Anthropic, Tavily, and Parallel credentials are server-side environment variables. Only the
  Supabase URL and anon/publishable key use the `NEXT_PUBLIC_` prefix.
- Job postings, profile content, search results, and model output are external or user-provided
  data. Model-generated conclusions are not guaranteed to be correct; users should check cited
  sources and confirm consequential eligibility decisions.
- Outreach is generated as draft text. The application does not send email or messages.

## Failure behavior

- Invalid stage or missing run ID: request rejected with `400`.
- Missing session: request rejected with `401`.
- Run not visible to the current user: request rejected with `404`; RLS prevents cross-user reads.
- Stage cannot proceed: structured `StageError` response with recovery instructions; prior stage
  results remain saved.
- Provider or persistence error: stage fails and can be retried. Search exhaustion does not
  silently fabricate research.

## Local configuration

See [README.md](README.md#setup) for prerequisites, environment variables, database setup, and
development commands. Apply `supabase/schema.sql` to a new Supabase project before using the app.
