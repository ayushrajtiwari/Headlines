# Headlines

Current affairs dashboard and scheduled RSS/Atom collector for UPSC and BPSC preparation.

## What is included

- React/Vite dashboard with headline, category, exam, source and keyword filters, bookmarks, latest-article badges, and collection status.
- Node serverless endpoints for read-only monitoring, protected source administration and manual runs.
- RSS/Atom collector using publisher feeds only. It stores headline metadata, dates, links and rule-based tags; it does not fetch article pages or store full article text or images.
- Supabase schema with URL uniqueness, source logs, public read-only RLS policies and server-only writes.
- GitHub Actions schedule every 15 minutes. The collector checks the saved interval (30 minutes initially) before doing work; supported intervals are 15 minutes, 30 minutes, 1 hour, 3 hours, 6 hours, 12 hours and 24 hours.

Server-side Supabase credentials and GitHub/Vercel deployment configuration are not included. Set those values in the relevant deployment environments before enabling collection or administration.

## 1. Create the Supabase tables

In Supabase, open **SQL Editor** and run the SQL migration files in timestamp order. Start with [`supabase/migrations/202612080001_initial.sql`](supabase/migrations/202612080001_initial.sql) to create the tables and seed RSS feeds, then run [`supabase/migrations/202612090001_fix_pib_feed_url.sql`](supabase/migrations/202612090001_fix_pib_feed_url.sql) to correct the PIB feed URL for existing installations.

The SQL editor must be run by a project owner. The collector uses the service-role key on the server and GitHub Actions only; never put that key in `frontend/.env.local` or a `VITE_` variable.

## 2. Run the dashboard locally

1. Copy `frontend/.env.example` to `frontend/.env.local`.
2. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_ANON_KEY` to the public anon/publishable key.
3. From this folder, run `npm --prefix frontend ci`, then `npm run dev`.

The Vite page can load public headlines directly from Supabase. The `/api` status and admin controls run in a Vercel deployment; to use them locally, link this folder with the Vercel CLI, set the server environment variables below in the linked project, and run `vercel dev` from the project root.

## 3. Configure the collector and admin API

Set these server-only environment variables in Vercel:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ADMIN_SECRET` — use a long random value; the browser admin panel keeps it in memory only.

The same `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required as GitHub Actions repository secrets for scheduled collection. The workflow has a manual **Run workflow** option. A default branch and an enabled Actions workflow are required for scheduled runs. GitHub scheduled workflows support this 15-minute cadence; Vercel Hobby Cron only supports once daily, so it cannot meet this project's interval. GitHub-hosted Actions are free for public repositories; private repositories use the plan's included compute allowance, so check the account's current quota before selecting a 15-minute schedule.

## 4. Deploy the app

Connect the repository to Vercel with the Headlines project folder as the project root. `vercel.json` builds the Vite frontend from `frontend/`, publishes `frontend/dist`, and exposes the root `api/` serverless functions. Add the frontend public variables and server-only variables in Vercel Project Settings, then deploy.

This folder did not include a Git repository or remote. The workflow will start running after these files are committed to a GitHub repository and Actions secrets have been added. Scheduled GitHub runs can be delayed by GitHub.

## Sources and content use

The initial feed list uses publisher-provided RSS URLs, including PIB, The Hindu, BBC News, NDTV, Times of India and The Indian Express. PIB is enabled; all media publisher feeds are disabled by default until their current terms and permission for a hosted dashboard have been reviewed. For example, NDTV describes RSS as for individual personal, non-commercial use and requires attribution; Times of India restricts aggregation and redistribution; The Indian Express states its feeds are for personal, non-commercial use. Review the applicable terms and obtain any needed permission before enabling a feed. Sources can be enabled or added in **Manage sources** after the server admin secret is configured. Do not use page scraping, bypass access controls, or add paywalled feeds.

The collector does not store RSS descriptions or images and never downloads article pages. It uses a feed description only transiently for relevance classification. News relevance and category labels come from transparent keyword rules in `lib/classify.js`; review them before relying on exam labels.

## Operations and limitations

- Duplicate URLs are ignored by a database unique constraint. Normalized headline hashes group identical headlines from different sources; differently worded versions may not be grouped.
- Collection logs are recorded per source. Errors appear in the dashboard's admin panel and API status.
- An RSS feed can omit fields or change format. Failed feeds are logged and retried on a later scheduled run.
- A source URL must be HTTPS when added through the dashboard. The server collector reads only the configured feed URL; it does not follow article links.
- The app has no user authentication yet. Anyone with the deployed URL can read the public headline metadata. Keep the service-role key and admin secret private.
- Keyword rules are a starting filter, not a substitute for editorial review. They can miss important stories or misclassify others.

