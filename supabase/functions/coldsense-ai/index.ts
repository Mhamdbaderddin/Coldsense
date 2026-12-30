// coldsense-ai: the website's assistant.
//   { mode: "ask", messages: [{ role, content }] }
//   { mode: "explain", alertId }
//   { mode: "brief" }
// Replies { text } or { error, code? }.
//
// It reads the database with the signed-in person's own login, so the access rules decide what it sees:
// a driver only ever gets answers about their own truck. It changes nothing in the database.
//
// Secret: OPENROUTER_API_KEY. Optional: OPENROUTER_MODEL.
// Deploy: supabase functions deploy coldsense-ai
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildFacts, plain, readTurns, TASKS, type Row, type Turn } from "./facts.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Stops one person from using up the shared key. Each running copy of the function counts on its own.
const LIMIT = 20;
const WINDOW_MS = 10 * 60_000;
const recent = new Map<string, number[]>();
function tooMany(userId: string): boolean {
  const now = Date.now();
  const times = (recent.get(userId) ?? []).filter((time) => now - time < WINDOW_MS);
  if (times.length >= LIMIT) return true;
  recent.set(userId, [...times, now]);
  return false;
}

async function askModel(key: string, system: string, turns: Turn[]): Promise<string | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 40_000);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal: stop.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("OPENROUTER_MODEL") ?? "deepseek/deepseek-v4.1-flash",
        messages: [{ role: "system", content: system }, ...turns],
        reasoning: { enabled: false },
        temperature: 0.2,
        max_tokens: 600,
      }),
    });
    if (!response.ok) {
      console.error("openrouter status", response.status);
      return null;
    }
    const body = await response.json();
    return plain(body.choices?.[0]?.message?.content) || null;
  } catch (error) {
    console.error("openrouter call failed", error instanceof Error ? error.name : "unknown");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: login } = await db.auth.getUser();
  if (!login?.user) return json({ error: "Log in, then ask again." }, 401);

  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) return json({ error: "The assistant has no key yet.", code: "not_configured" }, 503);

  const input = await req.json().catch(() => null) as { mode?: string; messages?: unknown; alertId?: unknown } | null;
  const mode = input?.mode;
  if (mode !== "ask" && mode !== "explain" && mode !== "brief") return json({ error: "Unknown request." }, 400);
  const turns = mode === "ask" ? readTurns(input?.messages) : [];
  if (!turns) return json({ error: "Write a question first." }, 400);
  if (tooMany(login.user.id)) return json({ error: "That is a lot of questions. Wait a few minutes, then ask again." }, 429);

  // For one alert, look at the hour before it. Otherwise look at the last 24 hours.
  let alert: Row | null = null;
  let until = Date.now();
  let since = until - 24 * 3600_000;
  const alertColumns = "id, location_id, device_id, kind, severity, message, status, created_at";
  if (mode === "explain") {
    const { data } = await db.from("alerts").select(alertColumns).eq("id", String(input?.alertId ?? "")).maybeSingle();
    if (!data) return json({ error: "This alert is not on your list." }, 410);
    alert = data;
    until = Date.parse(String(data.created_at)) + 10 * 60_000;
    since = until - 70 * 60_000;
  }

  let places = db.from("locations").select("id, name, type");
  let alertRows = db.from("alerts").select(alertColumns).order("created_at", { ascending: false }).limit(20);
  if (alert) {
    places = places.eq("id", String(alert.location_id));
    alertRows = alertRows.eq("id", String(alert.id));
  }
  const [locations, storage, devices, readings, alerts] = await Promise.all([
    places,
    db.from("storage_records")
      .select("location_id, item_type_id, quantity, temp_min, temp_max, humidity_min, humidity_max")
      .eq("status", "active"),
    db.from("devices").select("id, location_id").not("location_id", "is", null),
    db.from("sensor_readings").select("device_id, recorded_at, temperature, humidity, is_simulated")
      .gte("recorded_at", new Date(since).toISOString())
      .lte("recorded_at", new Date(until).toISOString())
      .order("recorded_at", { ascending: false }).limit(1000),
    alertRows,
  ]);
  if ([locations, storage, devices, readings, alerts].some((result) => result.error)) {
    return json({ error: "The assistant could not read your data. Try again in a moment." }, 502);
  }
  const typeIds = [...new Set((storage.data ?? []).map((row) => row.item_type_id).filter(Boolean))];
  const itemTypes = typeIds.length
    ? await db.from("item_types")
      .select("id, name, limit_temp_min, limit_temp_max, limit_humidity_min, limit_humidity_max").in("id", typeIds)
    : { data: [] };

  const facts = buildFacts({
    locations: locations.data ?? [],
    storage: storage.data ?? [],
    itemTypes: itemTypes.data ?? [],
    devices: devices.data ?? [],
    readings: readings.data ?? [],
    alerts: alerts.data ?? [],
  }, until);

  const period = alert ? "the hour around this alert" : "the last 24 hours";
  const system = `${TASKS[mode]}\n\nFacts from the system for ${period}, as JSON:\n${JSON.stringify(facts)}`;
  const question: Turn[] = mode === "ask"
    ? turns
    : [{ role: "user", content: mode === "explain" ? "Explain this alert." : "Summarise the last 24 hours." }];

  const text = await askModel(key, system, question);
  return text ? json({ text }) : json({ error: "The assistant did not answer. Try again in a moment." }, 502);
});
