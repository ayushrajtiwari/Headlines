-- Headlines is configured as a personal dashboard. Disable public reads and
-- require a signed-in Supabase user. Disable public sign-ups in Supabase Auth
-- and create only the owner's account before using the dashboard.
drop policy if exists "Public can read enabled sources" on public.news_sources;
drop policy if exists "Public can read news articles" on public.news_articles;
drop policy if exists "Public can read article source attribution" on public.news_article_sources;
drop policy if exists "Private users can read enabled sources" on public.news_sources;
drop policy if exists "Private users can read news articles" on public.news_articles;
drop policy if exists "Private users can read article source attribution" on public.news_article_sources;
drop policy if exists "Private users can read collector logs" on public.scraping_logs;
drop policy if exists "Private users can read app settings" on public.app_settings;

create policy "Private users can read enabled sources"
  on public.news_sources for select to authenticated
  using (auth.uid() is not null and enabled);
create policy "Private users can read news articles"
  on public.news_articles for select to authenticated
  using (auth.uid() is not null);
create policy "Private users can read article source attribution"
  on public.news_article_sources for select to authenticated
  using (auth.uid() is not null);
create policy "Private users can read collector logs"
  on public.scraping_logs for select to authenticated
  using (auth.uid() is not null);
create policy "Private users can read app settings"
  on public.app_settings for select to authenticated
  using (auth.uid() is not null);
grant select on public.scraping_logs, public.app_settings to authenticated;

-- These feeds are for the owner's private, non-commercial study use. The
-- collector continues to save headline metadata and original links only.
update public.news_sources
set enabled = true, updated_at = now()
where name in ('The Hindu – National', 'The Indian Express – India', 'The Indian Express – Explained');
