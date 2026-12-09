-- The legacy PIB URL can return a valid but empty RSS shell unless `reg` is
-- supplied in addition to `Regid`. Update the existing seeded source in place.
update public.news_sources
set feed_url = 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1&reg=1',
    site_url = 'https://www.pib.gov.in/',
    updated_at = now()
where name = 'PIB'
  and feed_url = 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1';
