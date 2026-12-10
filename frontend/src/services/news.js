const baseUrl = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const SESSION_KEY = "headlines:session";

function storedSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
  catch { return null; }
}

function saveSession(session) {
  if (session) {
    session.expires_at ||= Math.floor(Date.now() / 1000) + session.expires_in;
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else localStorage.removeItem(SESSION_KEY);
  return session;
}

async function authRequest(path, body) {
  const response = await fetch(`${baseUrl}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: anonKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.msg || payload.message || payload.error_description || payload.error || "Sign-in failed.");
  return payload;
}

export async function restoreSession() {
  if (!hasDatabaseConfig()) return null;
  const session = storedSession();
  if (!session?.refresh_token) return null;
  if (session.expires_at > Math.floor(Date.now() / 1000) + 60) return session;
  try { return saveSession(await authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token })); }
  catch { saveSession(null); return null; }
}

export async function signIn(email, password) {
  if (!hasDatabaseConfig()) throw new Error("Supabase is not configured.");
  return saveSession(await authRequest("token?grant_type=password", { email, password }));
}

export async function signOut() {
  const session = storedSession();
  saveSession(null);
  if (session?.access_token) {
    await fetch(`${baseUrl}/auth/v1/logout`, { method: "POST", headers: { apikey: anonKey, Authorization: `Bearer ${session.access_token}` } });
  }
}

export function hasDatabaseConfig() {
  return Boolean(baseUrl && anonKey);
}

async function request(path) {
  if (!hasDatabaseConfig()) throw new Error("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.local, then restart the dev server.");
  const session = await restoreSession();
  if (!session?.access_token) throw new Error("Sign in to read your private Headlines feed.");
  const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${session.access_token}` },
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
  const session = await restoreSession();
  if (!session?.access_token) throw new Error("Sign in to view collection status.");
  const headers = { apikey: anonKey, Authorization: `Bearer ${session.access_token}`, Prefer: "count=exact" };
  const [articleResponse, logsResponse, settingsResponse, sourcesResponse] = await Promise.all([
    fetch(`${baseUrl}/rest/v1/news_articles?select=id&limit=1`, { headers }),
    fetch(`${baseUrl}/rest/v1/scraping_logs?select=completed_at,status,error_message&order=completed_at.desc&limit=20`, { headers }),
    fetch(`${baseUrl}/rest/v1/app_settings?select=key,value`, { headers }),
    fetch(`${baseUrl}/rest/v1/news_sources?select=id,enabled`, { headers }),
  ]);
  if (![articleResponse, logsResponse, settingsResponse, sourcesResponse].every((response) => response.ok)) {
    throw new Error("Could not read private collection status. Run the latest Supabase migration.");
  }
  const [logs, settings, sources] = await Promise.all([logsResponse.json(), settingsResponse.json(), sourcesResponse.json()]);
  const done = logs.filter((row) => row.completed_at);
  return {
    totalArticles: Number(articleResponse.headers.get("content-range")?.split("/")[1] ?? 0),
    lastSuccessfulAt: done.find((row) => row.status === "success")?.completed_at || null,
    lastError: done.find((row) => row.status === "error")?.error_message || null,
    enabledSources: sources.filter((row) => row.enabled).length,
    intervalMinutes: Number(settings.find((row) => row.key === "scrape_interval_minutes")?.value ?? 30),
  };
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

export async function generateDailyBriefing(articles) {
  const response = await fetch("/api/daily-briefing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ articles }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Briefing failed (${response.status}).`);
  return payload.briefing;
}
