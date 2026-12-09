const baseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export function hasDatabaseConfig() {
  return Boolean(baseUrl && anonKey);
}

async function request(path) {
  if (!hasDatabaseConfig()) throw new Error("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.local, then restart the dev server.");
  const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
  });
  if (!response.ok) throw new Error(`Supabase returned ${response.status}. Check the project URL, public key, and migration.`);
  return response.json();
}

export async function loadArticles({ category, exam, source, query, publishedFrom, publishedTo, ids } = {}) {
  const relation = source ? "news_article_sources!inner" : "news_article_sources";
  const params = new URLSearchParams({ select: `*,${relation}(source_name)`, order: "published_at.desc", limit: "120" });
  if (category) params.set("category", `eq.${category}`);
  if (exam) params.set("exam_relevance", `cs.{${exam}}`);
  if (source) params.set("news_article_sources.source_name", `eq.${source}`);
  if (ids?.length) params.set("id", `in.(${ids.join(",")})`);
  const dateFilters = [];
  if (publishedFrom) dateFilters.push(`published_at.gte.${new Date(`${publishedFrom}T00:00:00`).toISOString()}`);
  if (publishedTo) dateFilters.push(`published_at.lt.${new Date(new Date(`${publishedTo}T00:00:00`).getTime() + 86400000).toISOString()}`);
  if (dateFilters.length) params.set("and", `(${dateFilters.join(",")})`);
  if (query) {
    const term = query.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
    if (term) {
      const words = [...new Set(term.split(" ").filter((word) => word.length > 2))].slice(0, 6);
      params.set("or", words.length ? `(headline.ilike.*${term}*,keywords.ov.{${words.join(",")}})` : `(headline.ilike.*${term}*)`);
    }
  }
  return request(`news_articles?${params}`);
}

export async function loadSources() {
  return request("news_sources?select=name&enabled=eq.true&order=name.asc");
}

export async function loadStatus() {
  const response = await fetch("/api/status");
  if (!response.ok) throw new Error("The monitoring API is unavailable. Deploy the project API and configure its Supabase secrets.");
  return response.json();
}

export async function adminRequest(secret, body, method = "POST") {
  const response = await fetch("/api/admin", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Admin request failed (${response.status}).`);
  return payload;
}

export async function triggerCollection(secret) {
  const response = await fetch("/api/collect", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}` },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Collection failed (${response.status}).`);
  return payload;
}