import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import * as A from "../lib/alerts.js";
import { handleApi } from "../lib/api.js";

// D1 de mentira em cima do SQLite real, com o mesmo schema de produção
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON"); db.exec(readFileSync(new URL("../db/alerts.sql", import.meta.url), "utf8"));
  return { prepare(sql) { let a = []; const st = db.prepare(sql); return {
    bind(...x) { a = x; return this; },
    async run() { const r = st.run(...a); return { meta: { changes: Number(r.changes) } }; },
    async first() { return st.get(...a) || null; },
    async all() { return { results: st.all(...a) }; } }; }, raw: db };
}
const DEALS = { meta: { updated: "2026-12-22" }, deals: [
  { x: "aaa", t: "Fralda Teste M 60", s: "Pague Menos", p: 60, ppu: 1.0, u: 60 },
  { x: "bbb", t: "Fralda <b>X</b> G", s: "Americanas", p: 40, ppu: 0.5, u: 80 } ] };
async function vapidEnv() {
  const k = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return JSON.stringify(await webcrypto.subtle.exportKey("jwk", k.privateKey));
}
function mkEnv(extra = {}) {
  const sent = [];
  const env = { DB: fakeD1(), RESEND_API_KEY: "k", SITE_URL: "https://s.test", MAIL_FROM: "R <a@s.test>",
    ASSETS: { fetch: async () => new Response(JSON.stringify(DEALS)) }, ...extra };
  globalThis.fetch = async (u, o) => { sent.push({ u: String(u), o }); return new Response("{}", { status: u.includes("gone") ? 410 : 200 }); };
  return { env, sent };
}
const post = (path, body, o = {}) => new Request("https://s.test" + path, { method: "POST", headers: { Origin: "https://s.test", "Content-Type": "application/json" }, body: JSON.stringify(body), ...o });
const get = path => new Request("https://s.test" + path);

test("validações", () => {
  assert.equal(A.validEmail(" A@B.com "), "a@b.com");
  for (const bad of ["x", "a@b", "a b@c.de", "a@b.c", "<a>@b.com", "a@b.com,c@d.com"]) assert.equal(A.validEmail(bad), null, bad);
  assert.equal(A.validTarget("0,9", 1.0).value, 0.9);
  for (const v of ["abc", 0, "30", "1,0", 2]) assert.ok(A.validTarget(v, 1.0).error, String(v));
  assert.ok(A.pushEndpointOk("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(A.pushEndpointOk("https://web.push.apple.com/Q123"));
  assert.ok(A.pushEndpointOk("https://updates.push.services.mozilla.com/wpush/v2/x"));
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com.evil.com/x", "https://u:p@fcm.googleapis.com/x", "javascript:1", "https://169.254.169.254/"]) assert.ok(!A.pushEndpointOk(bad), bad);
});
test("quais alertas disparam", () => {
  const row = (o = {}) => ({ pid: "aaa", target: 1.0, notified_on: null, notified_price: null, ...o });
  assert.equal(A.findHits([row()], DEALS.deals, "2026-12-22").length, 1);
  assert.equal(A.findHits([row({ target: 0.9 })], DEALS.deals, "2026-12-22").length, 0);
  assert.equal(A.findHits([row({ pid: "zzz" })], DEALS.deals, "2026-12-22").length, 0);
  assert.equal(A.findHits([row({ notified_on: "2026-12-21", notified_price: 1.0 })], DEALS.deals, "2026-12-22").length, 0, "não repete no dia seguinte");
  assert.equal(A.findHits([row({ notified_on: "2026-12-21", notified_price: 1.2 })], DEALS.deals, "2026-12-22").length, 1, "preço caiu mais");
  assert.equal(A.findHits([row({ notified_on: "2026-12-14", notified_price: 1.0 })], DEALS.deals, "2026-12-22").length, 1, "lembrete após 7 dias");
});
test("e-mail escapa HTML e traz link de cancelar", () => {
  const m = A.digest([{ pid: "bbb", target: 0.6, deal: DEALS.deals[1] }], "https://s.test", "https://s.test/api/unsub?c=1&t=2");
  assert.ok(!m.html.includes("<b>X</b>") && m.html.includes("&lt;b&gt;X"));
  assert.ok(m.text.includes("/api/unsub?c=1&t=2") && m.text.includes("https://s.test/#p=bbb"));
});
test("fluxo e-mail: pede, confirma, recebe, cancela e apaga tudo", async () => {
  const { env, sent } = mkEnv();
  let r = await handleApi(post("/api/alert/email", { email: "Mae@Ex.com", pid: "aaa", target: "0,9", consent: true }), env);
  assert.equal(r.status, 200);
  const mail = JSON.parse(sent[0].o.body); assert.equal(mail.to[0], "mae@ex.com");
  assert.ok(sent[0].o.headers.Authorization === "Bearer k" && mail.headers["List-Unsubscribe-Post"]);
  const confirm = mail.text.match(/https:\/\/s\.test\/api\/confirm\?a=\w+&t=\w+/)[0];
  // antes de confirmar nada é enviado
  let out = await A.runDaily(env, [{ ...DEALS.deals[0], ppu: 0.8 }], DEALS.meta, Date.parse("2026-12-22T15:00:00Z"));
  assert.equal(out.sent, 0);
  assert.equal((await handleApi(get(confirm.slice(14)), env)).status, 200);
  assert.equal((await handleApi(get(confirm.slice(14) + "x"), env)).status, 404, "token errado");
  sent.length = 0;
  out = await A.runDaily(env, [{ ...DEALS.deals[0], ppu: 0.8 }], DEALS.meta, Date.parse("2026-12-22T15:00:00Z"));
  assert.equal(out.sent, 1);
  assert.match(JSON.parse(sent[0].o.body).subject, /Baixou de preço/);
  out = await A.runDaily(env, [{ ...DEALS.deals[0], ppu: 0.8 }], DEALS.meta, Date.parse("2026-12-22T18:00:00Z"));
  assert.equal(out.sent, 0, "segundo disparo no mesmo dia não duplica");
  const unsub = mail.text.match(/\/api\/unsub\?c=\w+&t=\w+/)[0];
  assert.equal((await handleApi(get(unsub), env)).status, 200);                       // GET só mostra o botão
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM contacts").get().n, 1);
  assert.equal((await handleApi(new Request("https://s.test" + unsub, { method: "POST" }), env)).status, 200);
  for (const t of ["contacts", "alerts", "outbox"]) assert.equal(env.DB.raw.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, 0, t);
});
test("e-mail: recusa dados inválidos, isca de robô e excesso", async () => {
  const { env, sent } = mkEnv(); const ok = { email: "a@b.com", pid: "aaa", target: "0,9", consent: true };
  const code = async b => (await handleApi(post("/api/alert/email", b), env)).status;
  assert.equal(await code({ ...ok, consent: false }), 400);
  assert.equal(await code({ ...ok, email: "x" }), 400);
  assert.equal(await code({ ...ok, pid: "nope" }), 404);
  assert.equal(await code({ ...ok, target: "1,5" }), 400);
  assert.equal(await code({ ...ok, website: "http://spam" }), 200); assert.equal(sent.length, 0, "isca não envia e-mail");
  assert.equal(await code(ok), 200); assert.equal(await code(ok), 200); assert.equal(await code(ok), 200);
  assert.equal(await code(ok), 429, "teto de 3 por endereço por dia");
  const r = await handleApi(new Request("https://s.test/api/alert/email", { method: "POST", headers: { Origin: "https://evil.test" }, body: "{}" }), env);
  assert.equal(r.status, 403);
  assert.equal(new Set(env.DB.raw.prepare("SELECT pid FROM alerts").all().map(x => x.pid)).size, 1, "mesmo produto não duplica alerta");
});
test("sem banco ou sem chave: desativado", async () => {
  const off = await handleApi(get("/api/config"), { ASSETS: {} });
  assert.deepEqual(await off.json(), { enabled: false, email: false, push: false, vapid: null });
  assert.equal((await handleApi(post("/api/alert/email", {}), { ASSETS: {} })).status, 503);
  const { env } = mkEnv({ RESEND_API_KEY: undefined });
  assert.equal((await handleApi(post("/api/alert/email", { email: "a@b.com", pid: "aaa", target: 0.9, consent: true }), env)).status, 503);
});
test("dados de ontem não disparam alerta", async () => {
  const { env } = mkEnv();
  const out = await A.runDaily(env, DEALS.deals, { updated: "2026-12-21" }, Date.parse("2026-12-22T15:00:00Z"));
  assert.match(out.skipped, /dados de 2026-12-21/);
});
test("push: assinatura, VAPID válido, fila, expirada apagada", async () => {
  const jwk = await vapidEnv(); const { env, sent } = mkEnv({ VAPID_PRIVATE_JWK: jwk });
  const cfg = await (await handleApi(get("/api/config"), env)).json();
  assert.ok(cfg.push && /^[\w-]{87}$/.test(cfg.vapid));
  const ep = "https://fcm.googleapis.com/fcm/send/abc123";
  assert.equal((await handleApi(post("/api/push/subscribe", { endpoint: "https://evil.com/x", pid: "aaa", target: 0.9 }), env)).status, 400);
  assert.equal((await handleApi(post("/api/push/subscribe", { endpoint: ep, pid: "aaa", target: "0,9" }), env)).status, 200);
  const out = await A.runDaily(env, [{ ...DEALS.deals[0], ppu: 0.8 }], DEALS.meta, Date.parse("2026-12-22T15:00:00Z"));
  assert.equal(out.push, 1);
  const h = sent.at(-1); assert.equal(h.u, ep); assert.equal(h.o.headers["Content-Length"], "0");
  const [, t, k] = h.o.headers.Authorization.match(/^vapid t=([\w.-]+), k=([\w-]+)$/);
  // a assinatura do JWT confere com a chave pública divulgada
  const [hd, cl, sg] = t.split("."), pub = await webcrypto.subtle.importKey("raw", A.unb64u(k), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, A.unb64u(sg), new TextEncoder().encode(hd + "." + cl)));
  assert.equal(JSON.parse(new TextDecoder().decode(A.unb64u(cl))).aud, "https://fcm.googleapis.com");
  const pop = await (await handleApi(post("/api/push/pop", { endpoint: ep }), env)).json();
  assert.equal(pop.items.length, 1); assert.match(pop.items[0].body, /0,800 por fralda/);
  assert.equal((await (await handleApi(post("/api/push/pop", { endpoint: ep }), env)).json()).items.length, 0, "fila esvazia");
  assert.equal((await handleApi(post("/api/push/unsubscribe", { endpoint: ep, pid: "aaa" }), env)).status, 200);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM contacts").get().n, 0);
  // endpoint que responde 410: contato apagado
  const gone = "https://fcm.googleapis.com/gone/1";
  await handleApi(post("/api/push/subscribe", { endpoint: gone, pid: "bbb", target: 0.4 }), env);
  await A.runDaily(env, [{ ...DEALS.deals[1], ppu: 0.3 }], { updated: "2026-12-23" }, Date.parse("2026-12-23T15:00:00Z"));
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM contacts").get().n, 0);
});
test("teto semanal de mensagens", async () => {
  const { env } = mkEnv(); const db = env.DB.raw;
  db.prepare("INSERT INTO contacts(id,kind,addr,utoken) VALUES('c1','email','a@b.com','u')").run();
  db.prepare("INSERT INTO alerts(id,contact_id,pid,target,confirmed,ctoken) VALUES('a1','c1','aaa',1.0,1,'t')").run();
  db.prepare("INSERT INTO limits(k,day,n) VALUES('sent:c1','2026-12-20',4)").run();
  const out = await A.runDaily(env, DEALS.deals, DEALS.meta, Date.parse("2026-12-22T15:00:00Z"));
  assert.equal(out.sent, 0);
});
