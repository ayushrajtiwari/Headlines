import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { dbRequest } from "./supabase.js";
import { classifyArticle } from "./classify.js";

const MAX_FEED_BYTES = 2_000_000;
const MAX_ITEMS = 80;

function decode(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (all, entity) => {
      const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
      if (entity[0] !== "#") return named[entity.toLowerCase()] ?? all;
      const n = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }).trim();
}

function tag(block, names) {
  for (const name of names) {
    const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = block.match(new RegExp(`<${safe}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${safe}\\s*>`, "i"));
    if (match) return decode(match[1]);
  }
  return "";
}

function cleanText(value) {
  return decode(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function parseFeed(xml) {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)].slice(0, MAX_ITEMS);
  return blocks.map(([, , block]) => {
    let link = tag(block, ["link"]);
    if (!link) link = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i)?.[1] || "";
    const enclosure = block.match(/<(?:enclosure|media:content)\b[^>]*(?:url|href)=["']([^"']+)["'][^>]*>/i)?.[1] || "";
    const content = tag(block, ["content:encoded", "content", "description", "summary"]);
    return {
      title: cleanText(tag(block, ["title"])),
      link: decode(link),
      date: tag(block, ["pubDate", "published", "updated", "dc:date"]),
      author: cleanText(tag(block, ["dc:creator", "author", "creator"])),
      description: cleanText(content).slice(0, 360),
      image: enclosure,
    };
  }).filter((item) => item.title && item.link);
}

function normalizeUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|source$)/i.test(key)) url.searchParams.delete(key);
    return url.toString();
  } catch { return ""; }
}

function storyKey(title) {
  const normalized = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ").replace(/\b(the|a|an|of|for|to|in|on|and)\b/g, " ").replace(/\s+/g, " ").trim();
  return createHash("sha256").update(normalized).digest("hex").slice(0, 24);
}

function normalizedHeadline(title) {
  return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
}

function titleSimilarity(left, right) {
  const stop = new Set(["the", "a", "an", "of", "for", "to", "in", "on", "and", "from", "with", "as", "by", "is"]);
  const words = (value) => new Set(value.split(/\s+/).filter((word) => word.length > 2 && !stop.has(word)));
  const a = words(left); const b = words(right);
  if (a.size < 4 || b.size < 4) return left === right ? 1 : 0;
  const overlap = [...a].filter((word) => b.has(word)).length;
  return overlap / new Set([...a, ...b]).size;
}

function safeDate(value, now) {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : now;
}

function publicAddress(address) {
  let value = address.toLowerCase();
  if (value.startsWith("::ffff:")) value = value.slice(7);
  if (isIP(value) === 4) {
    const [a, b, c] = value.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2) || (a === 198 && (b === 18 || b === 19 || b === 51 && c === 100)) || (a === 203 && b === 0 && c === 113) || (a === 100 && b >= 64 && b <= 127));
  }
  if (isIP(value) === 6) {
    const first = parseInt(value.split(":")[0] || "0", 16);
    return first >= 0x2000 && first <= 0x3fff && !value.startsWith("2001:db8:") && !value.startsWith("2002:");
  }
  return false;
}

async function fetchFeed(source, redirects = 0) {
  if (redirects > 3) throw new Error("Feed redirected too many times.");
  const feedUrl = new URL(source.feed_url);
  if (feedUrl.protocol !== "https:" || feedUrl.username || feedUrl.password) throw new Error("Only public HTTPS feed URLs are accepted.");
  const addresses = isIP(feedUrl.hostname)
    ? [{ address: feedUrl.hostname }]
    : await lookup(feedUrl.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => !publicAddress(address))) throw new Error("Feed host resolves to a non-public network address.");
  const response = await fetch(source.feed_url, {
    headers: { "User-Agent": "HeadlinesCurrentAffairs/1.0 (RSS reader; contact: site administrator)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(15000),
    redirect: "manual",
  });
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) throw new Error("Feed redirected without a destination URL.");
    return fetchFeed({ ...source, feed_url: new URL(location, feedUrl).toString() }, redirects + 1);
  }
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
  const xml = await response.text();
  if (xml.length > MAX_FEED_BYTES) throw new Error("Feed exceeded the 2 MB size limit");
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml)) throw new Error("Response does not look like an RSS or Atom feed");
  return parseFeed(xml);
}

export async function collect({ force = false } = {}) {
  const started = new Date().toISOString();
  const [{ data: settings }, { data: sources }] = await Promise.all([
    dbRequest("app_settings?select=key,value"),
    dbRequest("news_sources?select=id,name,feed_url,enabled&enabled=eq.true"),
  ]);
  const interval = Number(settings?.find((row) => row.key === "scrape_interval_minutes")?.value ?? 30);
  const { data: lastRuns } = await dbRequest("scraping_logs?select=started_at&order=started_at.desc&limit=1");
  const lastRun = Date.parse(lastRuns?.[0]?.started_at || "");
  if (!force && Number.isFinite(lastRun) && Date.now() - lastRun < interval * 60_000) {
    return { skipped: true, reason: `Next scheduled run is due in ${Math.ceil((interval * 60_000 - (Date.now() - lastRun)) / 60_000)} minutes.`, collected: 0, errors: 0 };
  }
  const recentCutoff = new Date(Date.now() - 3 * 86400_000).toISOString();
  const { data: recentArticles } = await dbRequest(`news_articles?select=id,source_id,normalized_headline,story_key,published_at&published_at=gte.${encodeURIComponent(recentCutoff)}&order=published_at.desc&limit=300`);
  const knownArticles = recentArticles || [];
  let collected = 0;
  const errors = [];
  for (const source of sources || []) {
    const log = { source_id: source.id, started_at: new Date().toISOString(), status: "running", articles_seen: 0, articles_added: 0, error_message: null };
    let logId;
    let sourceAdded = 0;
    try {
      const { data: logs } = await dbRequest("scraping_logs", { method: "POST", body: log, prefer: "return=representation" });
      logId = logs?.[0]?.id;
      const entries = await fetchFeed(source);
      log.articles_seen = entries.length;
      const now = new Date().toISOString();
      for (const entry of entries) {
        const url = normalizeUrl(entry.link);
        if (!url || new URL(url).protocol !== "https:" && new URL(url).protocol !== "http:") continue;
        const analysis = classifyArticle(entry.title, entry.description, source.name);
        if (!analysis) continue;
        const normalized = normalizedHeadline(entry.title);
        const similar = knownArticles
          .map((candidate) => ({ candidate, score: titleSimilarity(normalized, candidate.normalized_headline) }))
          .filter(({ score }) => score >= 0.8)
          .sort((a, b) => b.score - a.score)[0];
        const sameSourceDuplicate = similar?.candidate.source_id === source.id
          && similar.score >= 0.85
          && Math.abs(Date.parse(safeDate(entry.date, now)) - Date.parse(similar.candidate.published_at)) <= 86400_000;
        const article = {
          source_id: source.id,
          source_name: source.name,
          headline: entry.title.slice(0, 500),
          normalized_headline: normalized,
          story_key: similar?.candidate.story_key || storyKey(entry.title),
          published_at: safeDate(entry.date, now),
          source_url: url,
          author: entry.author || null,
          category: analysis.category,
          categories: analysis.categories,
          exam_relevance: analysis.exams,
          keywords: analysis.keywords,
          description: null,
          image_url: null,
          collected_at: now,
        };
        let inserted = [];
        let articleId = sameSourceDuplicate ? similar.candidate.id : null;
        if (!articleId) {
          const result = await dbRequest("news_articles?on_conflict=source_url", { method: "POST", body: article, prefer: "resolution=ignore-duplicates,return=representation" });
          inserted = result.data || [];
          articleId = inserted[0]?.id || (await dbRequest(`news_articles?select=id&source_url=eq.${encodeURIComponent(url)}&limit=1`)).data?.[0]?.id;
          if (inserted[0]) knownArticles.push({ id: inserted[0].id, source_id: source.id, normalized_headline: normalized, story_key: article.story_key, published_at: article.published_at });
        }
        if (!articleId) throw new Error("Could not resolve article record after de-duplication.");
        await dbRequest("news_article_sources?on_conflict=article_id,source_id", {
          method: "POST",
          body: { article_id: articleId, source_id: source.id, source_name: source.name },
          prefer: "resolution=ignore-duplicates,return=minimal",
        });
        if (inserted.length) { collected++; sourceAdded++; }
        log.articles_added = sourceAdded;
      }
      log.status = "success";
    } catch (error) {
      log.status = "error";
      log.error_message = String(error?.message || error).slice(0, 1000);
      errors.push({ source: source.name, error: log.error_message });
    }
    if (logId) await dbRequest(`scraping_logs?id=eq.${encodeURIComponent(logId)}`, { method: "PATCH", body: { completed_at: new Date().toISOString(), status: log.status, articles_seen: log.articles_seen, articles_added: log.articles_added, error_message: log.error_message } });
  }
  return { skipped: false, started, completed: new Date().toISOString(), sources: sources?.length || 0, collected, errors: errors.length, details: errors };
}
