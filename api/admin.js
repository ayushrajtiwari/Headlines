import { dbRequest, isAuthorized } from "../lib/supabase.js";

const INTERVALS = new Set([15, 30, 60, 180, 360, 720, 1440]);
const json = (response, status, body) => response.status(status).json(body);

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (!isAuthorized(request, "ADMIN_SECRET")) return json(response, 401, { error: "Admin access is not configured or the secret is incorrect." });
  try {
    if (request.method === "GET") {
      const [{ data: sources }, { data: settings }, { data: logs }] = await Promise.all([
        dbRequest("news_sources?select=id,name,feed_url,site_url,enabled,created_at&order=name.asc"),
        dbRequest("app_settings?select=key,value"),
        dbRequest("scraping_logs?select=id,source_id,started_at,completed_at,status,articles_seen,articles_added,error_message&order=started_at.desc&limit=40"),
      ]);
      return json(response, 200, { sources, logs, intervalMinutes: Number(settings?.find((s) => s.key === "scrape_interval_minutes")?.value ?? 30) });
    }
    if (request.method !== "POST") return json(response, 405, { error: "Use GET or POST." });
    const { action } = request.body || {};
    if (action === "setInterval") {
      const minutes = Number(request.body?.minutes);
      if (!INTERVALS.has(minutes)) return json(response, 400, { error: "Choose one of the supported intervals." });
      await dbRequest("app_settings?on_conflict=key", { method: "POST", body: { key: "scrape_interval_minutes", value: String(minutes), updated_at: new Date().toISOString() }, prefer: "resolution=merge-duplicates,return=minimal" });
      return json(response, 200, { ok: true, intervalMinutes: minutes });
    }
    if (action === "addSource") {
      const name = String(request.body?.name || "").trim().slice(0, 100);
      let feed;
      try { feed = new URL(String(request.body?.feedUrl || "")); } catch { return json(response, 400, { error: "Enter a valid feed URL." }); }
      if (!name || feed.protocol !== "https:" || !feed.hostname.includes(".")) return json(response, 400, { error: "A name and public HTTPS feed URL are required." });
      const { data } = await dbRequest("news_sources?on_conflict=feed_url", { method: "POST", body: { name, feed_url: feed.toString(), site_url: feed.origin, enabled: true }, prefer: "resolution=merge-duplicates,return=representation" });
      return json(response, 200, { source: data?.[0] });
    }
    if (action === "toggleSource") {
      const id = String(request.body?.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json(response, 400, { error: "Invalid source." });
      const { data } = await dbRequest(`news_sources?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { enabled: Boolean(request.body?.enabled), updated_at: new Date().toISOString() }, prefer: "return=representation" });
      return json(response, 200, { source: data?.[0] });
    }
    if (action === "deleteSource") {
      const id = String(request.body?.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json(response, 400, { error: "Invalid source." });
      await dbRequest(`news_sources?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { enabled: false, updated_at: new Date().toISOString() } });
      return json(response, 200, { ok: true, message: "Source disabled. Existing article history is retained." });
    }
    return json(response, 400, { error: "Unknown admin action." });
  } catch (error) {
    return json(response, 500, { error: String(error?.message || error) });
  }
}
