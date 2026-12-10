# Headlines

Current affairs dashboard and scheduled RSS/Atom collector for UPSC and BPSC preparation.

## What is included

- Private React/Vite dashboard with headline, category, exam, source and keyword filters, bookmarks, and a local-model daily study briefing.
- Optional Node serverless endpoints for monitoring, source administration and manual runs.
- RSS/Atom collector using publisher feeds only. It stores headline metadata, dates, links and rule-based tags; it does not fetch article pages or store full article text or images.
- Supabase schema with URL uniqueness, source logs, authenticated reads and server-only writes.
- GitHub Actions schedule every 15 minutes. The collector checks the saved interval (30 minutes initially) before doing work; supported intervals are 15 minutes, 30 minutes, 1 hour, 3 hours, 6 hours, 12 hours and 24 hours.

The project has no server-side credentials in source control. Add the collector credentials as GitHub Actions secrets; keep the service-role key private.

## 1. Create the Supabase tables

In Supabase, open **Authentication → Settings** and disable new sign-ups. Create your account under **Authentication → Users**. Then open **SQL Editor** and run the migration files in timestamp order: [`202612080001_initial.sql`](supabase/migrations/202612080001_initial.sql), [`202612090001_fix_pib_feed_url.sql`](supabase/migrations/202612090001_fix_pib_feed_url.sql), and [`202612100001_private_feeds.sql`](supabase/migrations/202612100001_private_feeds.sql). The last migration limits reads to signed-in users and enables The Hindu and Indian Express feeds for personal study.

The SQL editor must be run by a project owner. The collector uses the service-role key on the server and GitHub Actions only; never put that key in `frontend/.env.local` or a `VITE_` variable.

## 2. Run the dashboard locally

1. Copy `frontend/.env.example` to `frontend/.env.local`.
2. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_ANON_KEY` to the public anon key.
3. Install [Ollama for Windows](https://ollama.com/download/windows), then run `ollama run qwen3.5:4b` once to download and start the local model.
4. From this folder, run `npm --prefix frontend ci`, then `npm run dev`. Sign in with the Supabase user you created and select **Daily briefing**. The model receives headline metadata only and runs on your computer.

The dashboard and briefing run locally; Vercel is not required. GitHub Actions collects feeds and writes to Supabase using repository secrets. Run that workflow manually after enabling the feeds, or let its schedule collect them.

## 3. Configure scheduled collection

Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as GitHub Actions repository secrets for scheduled collection. The workflow has a manual **Run workflow** option. Keep the service-role key server-side; do not put it in the frontend. Vercel and `ADMIN_SECRET` are unnecessary for the personal local dashboard.

## Optional serverless API

The local dashboard does not need Vercel. The optional `/api` endpoints require Vercel and `ADMIN_SECRET`; do not expose this personal-use configuration publicly. GitHub Actions collection runs independently of Vercel and can be delayed by GitHub.

## Sources and content use

The app uses PIB, The Hindu and The Indian Express publisher RSS feeds for the owner's personal, non-commercial study. The Hindu and Indian Express restrict broader reuse, so this configuration keeps the dashboard private and stores only headlines, attribution and original links. Google News is not included as an automated source for generated briefings; its service-specific terms restrict automated copying and derivative use. Add other sources only through permitted RSS/API terms or a license. Do not scrape article pages, bypass access controls, or add paywalled feeds.

The collector does not store RSS descriptions or images and never downloads article pages. It uses a feed description only transiently for relevance classification. News relevance and category labels come from transparent keyword rules in `lib/classify.js`; review them before relying on exam labels.

## Operations and limitations

- Duplicate URLs are ignored by a database unique constraint. Normalized headline hashes group identical headlines from different sources; differently worded versions may not be grouped.
- Collection logs are recorded per source. The dashboard reads recent status after you sign in.
- An RSS feed can omit fields or change format. Failed feeds are logged and retried on a later scheduled run.
- A source URL must be HTTPS when added through the dashboard. The server collector reads only the configured feed URL; it does not follow article links.
- The dashboard requires your Supabase sign-in. Disable new sign-ups so only your account can read the stored headlines.
- Keyword rules are a starting filter, not a substitute for editorial review. They can miss important stories or misclassify others.

