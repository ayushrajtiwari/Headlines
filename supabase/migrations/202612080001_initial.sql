-- Headlines: RSS metadata and operational state. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.news_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  feed_url text not null unique,
  site_url text,
  source_type text not null default 'rss' check (source_type in ('rss','atom')),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.news_articles (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.news_sources(id) on delete restrict,
  source_name text not null,
  headline text not null,
  normalized_headline text not null,
  story_key text not null,
  published_at timestamptz not null,
  source_url text not null unique,
  author text,
  category text not null,
  categories text[] not null default '{}',
  exam_relevance text[] not null default '{}',
  keywords text[] not null default '{}',
  description text,
  image_url text,
  collected_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists news_articles_published_idx on public.news_articles (published_at desc);
create index if not exists news_articles_story_key_idx on public.news_articles (story_key);
create index if not exists news_articles_category_idx on public.news_articles (category);
create index if not exists news_articles_exam_relevance_idx on public.news_articles using gin (exam_relevance);
create index if not exists news_articles_keywords_idx on public.news_articles using gin (keywords);

create table if not exists public.news_article_sources (
  article_id uuid not null references public.news_articles(id) on delete cascade,
  source_id uuid not null references public.news_sources(id) on delete cascade,
  source_name text not null,
  first_seen_at timestamptz not null default now(),
  primary key (article_id, source_id)
);
create index if not exists news_article_sources_source_idx on public.news_article_sources (source_id);

create table if not exists public.scraping_logs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.news_sources(id) on delete set null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'running' check (status in ('running','success','error')),
  articles_seen integer not null default 0,
  articles_added integer not null default 0,
  error_message text
);
create index if not exists scraping_logs_completed_idx on public.scraping_logs (completed_at desc);

create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings(key, value) values ('scrape_interval_minutes', '30') on conflict (key) do nothing;

alter table public.news_sources enable row level security;
alter table public.news_articles enable row level security;
alter table public.news_article_sources enable row level security;
alter table public.scraping_logs enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Public can read enabled sources" on public.news_sources;
create policy "Public can read enabled sources" on public.news_sources for select to anon, authenticated using (enabled);
drop policy if exists "Public can read news articles" on public.news_articles;
create policy "Public can read news articles" on public.news_articles for select to anon, authenticated using (true);
drop policy if exists "Public can read article source attribution" on public.news_article_sources;
create policy "Public can read article source attribution" on public.news_article_sources for select to anon, authenticated using (true);
-- Writes, settings, and scraper logs are available only through trusted server code using the service-role key.

grant select on public.news_sources, public.news_articles, public.news_article_sources to anon, authenticated;
grant select, insert, update, delete on public.news_sources, public.news_articles, public.news_article_sources, public.scraping_logs, public.app_settings to service_role;

insert into public.news_sources(name, feed_url, site_url, enabled) values
 ('PIB', 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1&reg=1', 'https://www.pib.gov.in/', true),
 ('The Indian Express – India', 'https://indianexpress.com/section/india/feed/', 'https://indianexpress.com/', false),
 ('The Indian Express – Explained', 'https://indianexpress.com/section/explained/feed/', 'https://indianexpress.com/', false),
 ('BBC News – World', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'https://www.bbc.com/news', false),
 ('NDTV', 'https://feeds.feedburner.com/ndtvnews-top-stories', 'https://www.ndtv.com/', false),
 ('Times of India', 'https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms', 'https://timesofindia.indiatimes.com/', false),
 ('The Hindu – National', 'https://www.thehindu.com/news/national/feeder/default.rss', 'https://www.thehindu.com/', false)
on conflict (feed_url) do nothing;
