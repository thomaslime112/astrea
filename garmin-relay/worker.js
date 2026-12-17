/* Astrea Garmin relay: a Cloudflare Worker.
   Garmin's Personal API refuses calls from web pages (CORS), so Astrea asks this relay instead.
   The relay keeps your Garmin key as a secret, swaps it for a 24-hour access token, and returns
   only last night's sleep score. Nothing is stored here.

   Secrets / variables (Cloudflare dashboard > your Worker > Settings > Variables and Secrets):
     GARMIN_KEY      secret: your Garmin Personal API key (Garmin Connect web > Settings > Personal API Key)
     ASTREA_KEY      secret: the access code shown in Astrea > settings > Garmin sleep sync
     ALLOWED_ORIGIN  optional: the site allowed to call this relay (default https://thomaslime112.github.io)

   GET /sleep?date=YYYY-MM-DD  (header x-astrea-key: <ASTREA_KEY>)
     -> {date, score, qualifier, sleepSeconds, scoreKeys}
*/
const GARMIN = "https://personal.connectapi.garmin.com";
const TOKEN_URL = GARMIN + "/personalapitoken-service/personal-api/personal-api-key/token";
let cached = null;   // {token, until}: lives as long as this Worker instance does

export default {
  async fetch(req, env) {
    const allow = env.ALLOWED_ORIGIN || "https://thomaslime112.github.io";
    const cors = {"Access-Control-Allow-Origin": allow, "Access-Control-Allow-Methods": "GET, OPTIONS",
                  "Access-Control-Allow-Headers": "x-astrea-key", "Access-Control-Max-Age": "86400", "Vary": "Origin"};
    const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {...cors, "Content-Type": "application/json", "Cache-Control": "no-store"}});
    if (req.method === "OPTIONS") return new Response(null, {status: 204, headers: cors});
    if (req.method !== "GET") return json({error: "use GET"}, 405);

    if (!env.GARMIN_KEY || !env.ASTREA_KEY) return json({error: "relay not set up: add the GARMIN_KEY and ASTREA_KEY secrets"}, 500);
    if (!safeEqual(req.headers.get("x-astrea-key") || "", env.ASTREA_KEY)) return json({error: "wrong access code"}, 401);

    const url = new URL(req.url);
    if (url.pathname.replace(/\/+$/, "") !== "/sleep") return json({error: "not found"}, 404);
    const date = url.searchParams.get("date") || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({error: "date must be YYYY-MM-DD"}, 400);

    try {
      let r = await garmin(`/sleep-service/sleep/dailySleep?date=${date}`, env);
      if (r.status === 401) { cached = null; r = await garmin(`/sleep-service/sleep/dailySleep?date=${date}`, env); }   // token expired early
      if (r.status === 204 || r.status === 404) return json({date, score: null, qualifier: null, sleepSeconds: null});
      if (!r.ok) return json({error: `Garmin answered ${r.status}`}, 502);
      const raw = await r.json();
      const d = raw.dailySleepDTO || raw;
      const scores = d.sleepScores || {};
      const overall = scores.overall || scores.OVERALL || Object.entries(scores).find(([k]) => /overall/i.test(k))?.[1] || null;
      return json({date, score: overall && Number.isFinite(overall.value) ? overall.value : null,
                   qualifier: overall ? overall.qualifierKey || null : null,
                   sleepSeconds: Number.isFinite(d.sleepTimeSeconds) ? d.sleepTimeSeconds : null,
                   scoreKeys: Object.keys(scores)});   // shown only to help debug the first setup
    } catch (e) {
      return json({error: String(e && e.message || e)}, 502);
    }
  }
};

async function token(env) {
  if (cached && cached.until > Date.now()) return cached.token;
  const r = await fetch(TOKEN_URL, {method: "POST", headers: {Authorization: `ApiKey ${env.GARMIN_KEY}`, Accept: "application/json"}});
  const text = await r.text();
  if (!r.ok) throw new Error(`Garmin key rejected (${r.status}). Check GARMIN_KEY or make a new key.`);
  let j; try { j = JSON.parse(text); } catch { j = {access_token: text.trim()}; }
  const t = j.access_token || j.accessToken || j.token;
  if (!t) throw new Error("Garmin's token reply had no access token");
  const life = Number(j.expires_in || j.expiresIn) || 24 * 3600;
  cached = {token: t, until: Date.now() + Math.max(60, life - 600) * 1000};
  return t;
}

async function garmin(path, env) {
  return fetch(GARMIN + path, {headers: {Authorization: `Bearer ${await token(env)}`, Accept: "application/json"}});
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
