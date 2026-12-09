import { timingSafeEqual } from "node:crypto";

const API_ROOT = "/rest/v1";

export function credentials() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.");
  return { url: url.replace(/\/$/, ""), key };
}

export async function dbRequest(path, { method = "GET", body, headers = {}, prefer } = {}) {
  const { url, key } = credentials();
  const response = await fetch(`${url}${API_ROOT}/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase ${method} ${path} failed (${response.status}): ${text.slice(0, 300)}`);
  return { data: text ? JSON.parse(text) : null, response };
}

export function isAuthorized(request, secretName) {
  const expected = process.env[secretName];
  const supplied = request.headers.authorization?.replace(/^Bearer\s+/i, "")
    || request.headers["x-admin-secret"];
  if (!expected || typeof supplied !== "string") return false;
  const wanted = Buffer.from(expected);
  const actual = Buffer.from(supplied);
  return wanted.length === actual.length && timingSafeEqual(wanted, actual);
}
