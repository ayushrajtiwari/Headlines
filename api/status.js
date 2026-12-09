import { dbRequest } from "../lib/supabase.js";

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") return response.status(405).json({ error: "Use GET." });
  try {
    const [{ data: latest }, countResult, { data: sources }, { data: settings }] = await Promise.all([
      dbRequest("scraping_logs?select=completed_at,status,error_message&order=completed_at.desc&limit=20"),
      dbRequest("news_articles?select=id", { headers: { Prefer: "count=exact" }, }),
      dbRequest("news_sources?select=id,enabled"),
      dbRequest("app_settings?select=key,value"),
    ]);
    const total = Number(countResult.response.headers.get("content-range")?.split("/")[1] ?? countResult.data?.length ?? 0);
    const done = latest?.filter((row) => row.completed_at) || [];
    return response.status(200).json({
      totalArticles: total,
      lastSuccessfulAt: done.find((row) => row.status === "success")?.completed_at || null,
      lastError: done.find((row) => row.status === "error")?.error_message || null,
      enabledSources: sources?.filter((s) => s.enabled).length || 0,
      intervalMinutes: Number(settings?.find((row) => row.key === "scrape_interval_minutes")?.value ?? 30),
    });
  } catch (error) {
    return response.status(500).json({ error: String(error?.message || error) });
  }
}
