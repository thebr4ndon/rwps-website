const RECIPIENT = "contact@rwp-llc.org";
const HOST = "rwp-llc.org";
const ORIGIN = "https://" + HOST;
const SERVICES = new Set(["Property monitoring","Drive-by property check","Exterior walk-around check","Comprehensive property check","Lawn mowing and outdoor maintenance","Property cleanup","Brush cutting and field mowing","Driveway grading and gravel spreading","Trail maintenance","Stump grinding (availability inquiry)","Custom tractor work","Arrival or departure service","Custom property services"]);
const FREQUENCIES = new Set(["One-time visit","Weekly","Biweekly","Twice monthly","Monthly","Seasonal plan","Not sure yet"]);
const FIELDS = { name: 100, email: 254, phone: 40, location: 250, frequency: 50, details: 2000 };
const REQUIRED = ["name", "email", "location", "frequency"];
const BODY_LIMIT = 16384;
const VALID_EMAIL = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

function reply(status, body) {
  return Response.json(body, {status, headers: {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}});
}
async function readBoundedJSON(request) {
  const length = request.headers.get("content-length");
  if (length && Number(length) > BODY_LIMIT) throw new Error("large");
  if (!request.body) throw new Error("empty");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BODY_LIMIT) { await reader.cancel(); throw new Error("large"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", {fatal:true,ignoreBOM:false}).decode(bytes));
}
function validate(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  if (typeof data.website !== "string" || data.website !== "") return null;
  if (typeof data.token !== "string" || !data.token.length || data.token.length > 2048) return null;
  if (Object.keys(data).some(k => !(k === "token" || k === "website" || k === "services" || Object.hasOwn(FIELDS,k)))) return null;
  const clean = {};
  for (const [field, limit] of Object.entries(FIELDS)) {
    if (typeof data[field] !== "string" || data[field].length > limit) return null;
    clean[field] = data[field].trim();
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(clean[field])) return null;
    if (field !== "details" && /[\r\n]/.test(clean[field])) return null;
  }
  if (REQUIRED.some(field => !clean[field])) return null;
  if (!Array.isArray(data.services) || data.services.length < 1 || data.services.length > SERVICES.size || new Set(data.services).size !== data.services.length || data.services.some(s => typeof s !== "string" || !SERVICES.has(s))) return null;
  clean.services = data.services;
  if (!VALID_EMAIL.test(clean.email) || !FREQUENCIES.has(clean.frequency)) return null;
  return clean;
}
async function verify(token, ip, env, fetcher) {
  const response = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({secret:env.TURNSTILE_SECRET,response:token,remoteip:ip})
  });
  if (!response.ok) throw new Error("captcha upstream");
  const result = await response.json();
  return result.success === true && result.hostname === HOST && result.action === "quote";
}

export async function handle(request, env, fetcher = fetch) {
  const url = new URL(request.url);
  if (url.origin !== ORIGIN || url.pathname !== "/api/quote") return reply(404, {error:"Not found"});
  const configured = Boolean(env.EMAIL?.send && env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET && env.QUOTE_FROM && env.QUOTE_RATE?.limit);
  if (!configured) return reply(503, {error:"Online quote service is temporarily unavailable. Please contact us directly."});
  if (request.method === "GET") return reply(200, {siteKey:env.TURNSTILE_SITE_KEY});
  if (request.method !== "POST") return reply(405, {error:"Method not allowed"});
  if (request.headers.get("origin") !== ORIGIN) return reply(403, {error:"Request not allowed"});
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) return reply(415, {error:"Invalid request"});
  try {
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip) return reply(403, {error:"Request not allowed"});
    if (!(await env.QUOTE_RATE.limit({key:ip})).success) return reply(429, {error:"Too many attempts. Please wait a minute and try again."});
    let data;
    try { data = await readBoundedJSON(request); } catch { return reply(400, {error:"Invalid or oversized request."}); }
    const clean = validate(data);
    if (!clean) return reply(400, {error:"Please review the information entered and complete verification."});
    if (!await verify(data.token, ip, env, fetcher)) return reply(400, {error:"Verification expired or failed. Please try again."});
    const body = [
      "River Wild Property Services quote request",
      "", "Name: " + clean.name, "Email: " + clean.email,
      "Phone: " + (clean.phone || "Not provided"),
      "Property location: " + clean.location,
      "Services requested: " + clean.services.join(", "),
      "Preferred visit frequency: " + clean.frequency,
      "", "Additional details:", clean.details || "Not provided"
    ].join("\n");
    const result = await env.EMAIL.send({
      to: RECIPIENT,
      from: {email:env.QUOTE_FROM,name:"River Wild Website"},
      replyTo:clean.email,
      subject:"New River Wild website quote request",
      text:body
    });
    if (!result?.messageId) return reply(502, {error:"Unable to deliver your request. Please try again or contact us directly."});
    return reply(200, {ok:true});
  } catch {
    // Never log names, contact information, property locations, tokens, or email contents.
    return reply(503, {error:"Unable to send your request right now. Please try again or contact us directly."});
  }
}
export default {fetch: (request, env) => handle(request, env)};
