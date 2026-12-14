// UpLIST Automation — envio de playlists para Duplecast e FunPlay Pro.
// Projeto separado; não compartilha nada com outros serviços da VPS.
import http from "node:http";
import crypto from "node:crypto";
import { chromium } from "patchright";

const PORT = Number(process.env.PORT || 8790);
const SECRET = process.env.AUTOMATION_SECRET || "";
const MAX_CONCURRENCY = Math.max(1, Number(process.env.MAX_CONCURRENCY || 2));
const JOB_TIMEOUT_MS = 90_000;
if (SECRET.length < 24) { console.error("Defina AUTOMATION_SECRET (24+ caracteres)."); process.exit(1); }

// ---------- browser ----------
let browserPromise = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({ headless: false, channel: process.env.CHROME_CHANNEL || "chrome", args: ["--no-sandbox"] })
      .catch(() => chromium.launch({ headless: false, args: ["--no-sandbox"] }));
    browserPromise.then((b) => b.on("disconnected", () => { browserPromise = null; }));
  }
  return browserPromise;
}

// ---------- fila ----------
let running = 0; const waiting = [];
function withSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => { running++; try { resolve(await fn()); } catch (e) { reject(e); } finally { running--; waiting.shift()?.(); } };
    running < MAX_CONCURRENCY ? run() : waiting.push(run);
  });
}

// ---------- turnstile ----------
async function solveTurnstile(page, timeoutMs = 45_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const token = await page.evaluate(() => document.querySelector('input[name="cf-turnstile-response"]')?.value || "").catch(() => "");
    if (token) return token;
    for (const frame of page.frames()) {
      if (!frame.url().includes("challenges.cloudflare.com")) continue;
      const el = await frame.frameElement().catch(() => null);
      const box = el && await el.boundingBox().catch(() => null);
      if (box) await page.mouse.click(box.x + 28 + Math.random() * 4, box.y + box.height / 2 + Math.random() * 4).catch(() => {});
    }
    await page.waitForTimeout(1500);
  }
  throw new Error("turnstile_timeout");
}

async function fillFirst(page, selectors, value) {
  for (const s of selectors) {
    const loc = page.locator(s).first();
    if (await loc.count().catch(() => 0)) { await loc.fill(""); await loc.type(value, { delay: 40 }); return; }
  }
  throw new Error("field_not_found:" + selectors[0]);
}

// ---------- Duplecast ----------
async function duplecast(ctx, { deviceId, deviceKey, playlistName, playlistUrl }) {
  const page = await ctx.newPage();
  await page.goto("https://duplecast.com/plugin/duplecast/device_login/", { waitUntil: "domcontentloaded" });
  await fillFirst(page, ['input[name="device_id"]', 'input[name="mac"]', 'input[name*="device" i]:not([name*="key" i])', 'input[type="text"]'], deviceId);
  await fillFirst(page, ['input[name="device_key"]', 'input[name*="key" i]', 'input[type="password"]'], deviceKey);
  await solveTurnstile(page);
  await Promise.all([page.waitForURL(/device_main/, { timeout: 30_000 }).catch(() => {}), page.getByRole("button", { name: /manage device/i }).first().click()]);
  if (!/device_main/.test(page.url())) {
    const msg = (await page.locator(".alert").first().innerText().catch(() => "")).trim();
    throw new Error("login_failed" + (msg ? ": " + msg : ""));
  }
  await page.goto("https://duplecast.com/plugin/duplecast/device_main/add/", { waitUntil: "domcontentloaded" });
  const csrf = await page.locator('input[name="_csrf_token"]').first().inputValue();
  // Envio único, sem retry (a escrita pode já ter acontecido).
  const result = await page.evaluate(async ({ csrf, playlistName, playlistUrl }) => {
    const body = new URLSearchParams({ _csrf_token: csrf, form_action: "generate_m3u_playlist", m3u_name: playlistName, m3u_playlist: playlistUrl, epg_url: "", note: "" });
    const r = await fetch("/plugin/duplecast/device_main/add/", { method: "POST", body, credentials: "include" });
    return { status: r.status, html: await r.text() };
  }, { csrf, playlistName, playlistUrl });
  const ok = /Playlist Successfully Added/i.test(result.html);
  if (!ok) throw new Error("upload_unconfirmed:" + result.status);
  await page.goto("https://duplecast.com/plugin/duplecast/device_logout/").catch(() => {});
  return { ok: true };
}

// ---------- FunPlay Pro ----------
async function funplay(ctx, { deviceId, deviceKey, playlistName, playlistUrl }) {
  const page = await ctx.newPage();
  await page.goto("https://funpro.my/#gerenciar", { waitUntil: "domcontentloaded" });
  const loginResp = page.waitForResponse((r) => r.url().startsWith("https://api.funpro.my/web/login") && r.request().method() === "POST", { timeout: 60_000 });
  await fillFirst(page, ['input[name="mac"]', 'input[placeholder*="MAC" i]', 'input[type="text"]'], deviceId);
  await fillFirst(page, ['input[name="device_key"]', 'input[placeholder*="chave" i]', 'input[inputmode="numeric"]', 'input[type="password"]'], deviceKey);
  await solveTurnstile(page);
  await page.getByRole("button", { name: /entrar/i }).first().click();
  const resp = await loginResp;
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok() || !data.token) throw new Error("login_failed:" + resp.status());
  const auth = String(data.token).startsWith("Bearer ") ? data.token : "Bearer " + data.token;
  const result = await page.evaluate(async ({ auth, playlistName, playlistUrl }) => {
    const r = await fetch("https://api.funpro.my/tv/playlists", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify({ type: "m3u", name: playlistName, m3u_url: playlistUrl }),
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  }, { auth, playlistName, playlistUrl });
  if (result.status !== 200 && result.status !== 201) throw new Error("upload_failed:" + result.status);
  return { ok: true, playlistId: result.json?.id ?? null };
}

const DRIVERS = { duplecast, funplay };

// ---------- http ----------
function safeEqual(a, b) { const x = Buffer.from(a || ""), y = Buffer.from(b || ""); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function send(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); }
function validate(b) {
  if (!DRIVERS[b.app]) return "app_invalido";
  for (const k of ["deviceId", "deviceKey", "playlistName", "playlistUrl"]) if (typeof b[k] !== "string" || !b[k].trim() || b[k].length > 2048) return k + "_invalido";
  if (!/^https?:\/\//i.test(b.playlistUrl)) return "playlistUrl_invalido";
  return null;
}

http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") return send(res, 200, { ok: true, running, queued: waiting.length });
  if (req.method !== "POST" || req.url !== "/upload-playlist") return send(res, 404, { ok: false, error: "not_found" });
  if (!safeEqual(req.headers["x-automation-secret"], SECRET)) return send(res, 401, { ok: false, error: "unauthorized" });
  let raw = ""; for await (const c of req) { raw += c; if (raw.length > 10_000) return send(res, 413, { ok: false, error: "too_large" }); }
  let body; try { body = JSON.parse(raw); } catch { return send(res, 400, { ok: false, error: "json_invalido" }); }
  const err = validate(body); if (err) return send(res, 400, { ok: false, error: err });
  const started = Date.now();
  try {
    const out = await withSlot(async () => {
      const ctx = await (await getBrowser()).newContext({ locale: "pt-BR", viewport: { width: 1366, height: 768 } });
      const timer = setTimeout(() => ctx.close().catch(() => {}), JOB_TIMEOUT_MS);
      try { return await DRIVERS[body.app](ctx, body); } finally { clearTimeout(timer); await ctx.close().catch(() => {}); }
    });
    console.log(`[ok] ${body.app} ${Date.now() - started}ms`);
    send(res, 200, out);
  } catch (e) {
    console.log(`[erro] ${body.app} ${e.message}`);
    send(res, 502, { ok: false, error: String(e.message || e).slice(0, 200) });
  }
}).listen(PORT, () => console.log("UpLIST Automation na porta " + PORT));
