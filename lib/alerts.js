// Alertas de preço: validação, mensagens, e-mail (Resend), Web Push (VAPID) e rotina diária.
// Só usa APIs do Worker (fetch, WebCrypto); a lógica de banco recebe o D1 (ou um equivalente) por parâmetro.

export const MAX_ALERTS = 20;          // por contato
export const WEEK_CAP = 4;             // mensagens por contato a cada 7 dias
export const DAY_MAIL_CAP = 400;       // confirmações de e-mail por dia no site todo (protege a reputação do remetente)
export const ADDR_DAY_CAP = 3;         // confirmações por e-mail por dia

const enc = new TextEncoder();
export const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
export const rid = (n = 16) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, "0")).join("");
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const brl3 = n => "R$ " + n.toFixed(3).replace(".", ",");
export const brl2 = n => "R$ " + n.toFixed(2).replace(".", ",");
export const todayBRT = (now = Date.now()) => new Date(now - 3 * 3600e3).toISOString().slice(0, 10);

export function validEmail(s) {
  s = String(s || "").trim().toLowerCase();
  return s.length <= 120 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(s) ? s : null;
}
/** Preço-alvo por fralda: número finito, entre 0,05 e 20, e abaixo do preço de hoje. */
export function validTarget(v, current) {
  const n = typeof v === "number" ? v : parseFloat(String(v || "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0.05 || n > 20) return { error: "Informe um valor por fralda entre R$ 0,05 e R$ 20." };
  const t = Math.round(n * 1000) / 1000;
  if (current != null && t >= current) return { error: "Escolha um valor abaixo do preço de hoje (" + brl3(current) + ")." };
  return { value: t };
}
// Só serviços de push dos navegadores: o Worker faz POST nesse endereço, então nada de URL arbitrária (SSRF).
const PUSH_HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com", "push.apple.com", "notify.windows.com"];
export function pushEndpointOk(u) {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && u.length <= 600 && !x.username && !x.password && PUSH_HOSTS.some(h => x.hostname === h || x.hostname.endsWith("." + h));
  } catch (_) { return false; }
}

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Quais alertas confirmados disparam hoje. Reavisa só se o preço caiu de novo ou passou 7 dias. */
export function findHits(rows, deals, today) {
  const by = new Map(deals.map(d => [d.x, d]));
  return rows.filter(a => {
    const d = by.get(a.pid);
    if (!d || !(d.ppu <= a.target)) return false;
    if (a.notified_price == null) return true;
    return d.ppu < a.notified_price - 0.0005 || daysBetween(a.notified_on, today) >= 7;
  }).map(a => ({ ...a, deal: by.get(a.pid) }));
}

export function digest(items, site, unsubUrl) {
  const n = items.length;
  const subject = n === 1 ? "Baixou de preço: " + items[0].deal.t.slice(0, 70) : n + " fraldas baixaram de preço";
  const lines = items.map(i => ({ t: i.deal.t, s: i.deal.s, ppu: brl3(i.deal.ppu), p: brl2(i.deal.p), alvo: brl3(i.target), url: site + "/#p=" + i.pid }));
  const text = lines.map(l => `${l.t} (${l.s})\n${l.ppu} por fralda, pacote ${l.p} — seu alvo: ${l.alvo}\n${l.url}`).join("\n\n")
    + "\n\nPreços mudam durante o dia: confira na loja antes de comprar. Podemos receber comissão por compras feitas pelos links do site.\n\nPara parar de receber ou apagar seus dados: " + unsubUrl;
  const html = `<div style="font:16px/1.5 system-ui,sans-serif;color:#15304A;max-width:560px">`
    + lines.map(l => `<p style="margin:0 0 18px"><b>${esc(l.t)}</b><br>${esc(l.s)} · <b>${esc(l.ppu)}</b> por fralda (pacote ${esc(l.p)})<br><span style="color:#5b7189">seu alvo: ${esc(l.alvo)}</span><br><a href="${esc(l.url)}" style="color:#15304A;font-weight:700">Ver preço e histórico</a></p>`).join("")
    + `<p style="font-size:13px;color:#5b7189">Preços mudam durante o dia: confira na loja antes de comprar. Podemos receber comissão por compras feitas pelos links do site.<br><a href="${esc(unsubUrl)}">Parar de receber e apagar meus dados</a></p></div>`;
  return { subject, text, html };
}

export function confirmMail(deal, target, confirmUrl, unsubUrl) {
  const t = brl3(target), now = brl3(deal.ppu);
  return {
    subject: "Confirme seu alerta de preço — Radar de Fraldas",
    text: `Você pediu para ser avisado quando "${deal.t}" (${deal.s}) custar até ${t} por fralda (hoje: ${now}).\n\nPara ativar o alerta, confirme: ${confirmUrl}\n\nSe não foi você, ignore este e-mail: nada será enviado. Para apagar qualquer dado seu: ${unsubUrl}`,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#15304A;max-width:560px"><p>Você pediu para ser avisado quando <b>${esc(deal.t)}</b> (${esc(deal.s)}) custar até <b>${esc(t)}</b> por fralda (hoje: ${esc(now)}).</p><p><a href="${esc(confirmUrl)}" style="display:inline-block;background:#FF6B4A;color:#fff;font-weight:700;padding:12px 22px;border-radius:99px;text-decoration:none">Confirmar alerta</a></p><p style="font-size:13px;color:#5b7189">Se não foi você, ignore: nada será enviado. <a href="${esc(unsubUrl)}">Apagar meus dados</a></p></div>`
  };
}

export async function sendMail(env, { to, subject, text, html, unsub }) {
  if (!env.RESEND_API_KEY) return false;
  const body = { from: env.MAIL_FROM || "Radar de Fraldas <alertas@etomic.com.br>", to: [to], subject, text, html, reply_to: env.MAIL_REPLY_TO || "contato@etomic.com.br" };
  if (unsub) body.headers = { "List-Unsubscribe": "<" + unsub + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok;
  } catch (_) { return false; }
}

/* ---------- Web Push (VAPID, sem payload: o service worker busca a mensagem em /api/push/pop) ---------- */
let vk = null;
export async function vapid(env) {
  if (!env.VAPID_PRIVATE_JWK) return null;
  if (vk && vk.src === env.VAPID_PRIVATE_JWK) return vk;
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const raw = new Uint8Array(65); raw[0] = 4; raw.set(unb64u(jwk.x), 1); raw.set(unb64u(jwk.y), 33);
  return (vk = { src: env.VAPID_PRIVATE_JWK, key, pub: b64u(raw) });
}
export async function vapidAuth(env, endpoint, now = Date.now()) {
  const v = await vapid(env); if (!v) return null;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claim = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "mailto:contato@etomic.com.br" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, v.key, enc.encode(head + "." + claim));
  return `vapid t=${head}.${claim}.${b64u(sig)}, k=${v.pub}`;
}
/** @returns "ok" | "gone" (assinatura expirou: apagar) | "fail" */
export async function sendPush(env, endpoint) {
  try {
    const auth = await vapidAuth(env, endpoint); if (!auth) return "fail";
    const r = await fetch(endpoint, { method: "POST", headers: { Authorization: auth, TTL: "86400", Urgency: "normal", "Content-Length": "0" } });
    return r.status === 404 || r.status === 410 ? "gone" : r.ok ? "ok" : "fail";
  } catch (_) { return "fail"; }
}

/* ---------- banco ---------- */
export async function bump(db, k, day, max) {
  await db.prepare("INSERT INTO limits(k,day,n) VALUES(?,?,1) ON CONFLICT(k,day) DO UPDATE SET n=n+1").bind(k, day).run();
  const r = await db.prepare("SELECT n FROM limits WHERE k=? AND day=?").bind(k, day).first();
  return r.n <= max;
}
export async function upsertContact(db, kind, addr) {
  const c = await db.prepare("SELECT id, utoken FROM contacts WHERE kind=? AND addr=?").bind(kind, addr).first();
  if (c) return c;
  const n = { id: rid(12), utoken: rid(16) };
  await db.prepare("INSERT INTO contacts(id,kind,addr,utoken) VALUES(?,?,?,?)").bind(n.id, kind, addr, n.utoken).run();
  return n;
}
export async function eraseContact(db, id) {
  for (const t of ["outbox", "alerts"]) await db.prepare(`DELETE FROM ${t} WHERE contact_id=?`).bind(id).run();
  await db.prepare("DELETE FROM contacts WHERE id=?").bind(id).run();
}

/** Rotina diária (cron). Só envia se os dados do site são de hoje (BRT); reenvios no mesmo dia não duplicam. */
export async function runDaily(env, deals, meta, now = Date.now()) {
  const db = env.DB, today = todayBRT(now), out = { sent: 0, push: 0, skipped: null };
  if (!db) return { ...out, skipped: "sem banco" };
  if (meta.updated !== today) return { ...out, skipped: "dados de " + meta.updated + ", hoje é " + today };
  const site = (env.SITE_URL || "").replace(/\/$/, "");
  const rows = (await db.prepare("SELECT a.id, a.contact_id, a.pid, a.target, a.notified_on, a.notified_price, c.kind, c.addr, c.utoken FROM alerts a JOIN contacts c ON c.id=a.contact_id WHERE a.confirmed=1").all()).results;
  const groups = new Map();
  for (const h of findHits(rows, deals, today)) (groups.get(h.contact_id) || groups.set(h.contact_id, []).get(h.contact_id)).push(h);
  for (const [cid, items] of groups) {
    const c = items[0], wk = await db.prepare("SELECT COALESCE(SUM(n),0) n FROM limits WHERE k=? AND day>=date(?, '-6 day')").bind("sent:" + cid, today).first();
    if (wk.n >= WEEK_CAP) continue;
    let ok = false;
    if (c.kind === "email") {
      const unsub = `${site}/api/unsub?c=${cid}&t=${c.utoken}`, m = digest(items, site, unsub);
      ok = await sendMail(env, { to: c.addr, ...m, unsub }); if (ok) out.sent++;
    } else {
      for (const i of items) await db.prepare("INSERT INTO outbox(contact_id,title,body,url) VALUES(?,?,?,?)")
        .bind(cid, "Baixou de preço", `${i.deal.t.slice(0, 80)} — ${brl3(i.deal.ppu)} por fralda (${i.deal.s})`, "/#p=" + i.pid).run();
      const r = await sendPush(env, c.addr);
      if (r === "gone") { await eraseContact(db, cid); continue; }
      ok = r === "ok"; if (ok) out.push++; else await db.prepare("DELETE FROM outbox WHERE contact_id=?").bind(cid).run();
    }
    if (!ok) continue;
    for (const i of items) await db.prepare("UPDATE alerts SET notified_on=?, notified_price=? WHERE id=?").bind(today, i.deal.ppu, i.id).run();
    await bump(db, "sent:" + cid, today, 1e9);
  }
  // limpeza: confirmações não atendidas, mensagens antigas e contadores velhos
  await db.prepare("DELETE FROM alerts WHERE confirmed=0 AND created < date(?, '-3 day')").bind(today).run();
  await db.prepare("DELETE FROM contacts WHERE id NOT IN (SELECT contact_id FROM alerts)").run();
  await db.prepare("DELETE FROM outbox WHERE created < date(?, '-3 day')").bind(today).run();
  await db.prepare("DELETE FROM limits WHERE day < date(?, '-14 day')").bind(today).run();
  return out;
}
