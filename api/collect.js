import { collect } from "../lib/collector.js";
import { isAuthorized } from "../lib/supabase.js";

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "POST") return response.status(405).json({ error: "Use POST." });
  if (!isAuthorized(request, "ADMIN_SECRET")) return response.status(401).json({ error: "Unauthorized." });
  try {
    const result = await collect({ force: true });
    return response.status(200).json(result);
  } catch (error) {
    return response.status(500).json({ error: String(error?.message || error) });
  }
}
