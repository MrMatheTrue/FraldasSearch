// Rotas /api/* do Worker (alertas de preço). Sem banco configurado, tudo responde "desativado" e o site esconde o recurso.
import { MAX_ALERTS, DAY_MAIL_CAP, ADDR_DAY_CAP, rid, esc, todayBRT, validEmail, validTarget, pushEndpointOk,
  confirmMail, sendMail, vapid, bump, upsertContact, eraseContact, runDaily } from "./alerts.js";

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const PAGE_CSP = "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const page = (title, body, status = 200) => new Response(
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} — Radar de Fraldas</title><link rel="stylesheet" href="/app.css"><style>body{max-width:560px;margin:auto;padding:32px 18px;line-height:1.6}a{color:var(--ink);font-weight:800}</style></head><body><h1>${esc(title)}</h1>${body}<p><a href="/">Voltar ao Radar de Fraldas</a></p></body></html>`,
  { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": PAGE_CSP, "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" } });

let cache = { at: 0, v: null };
export async function loadDeals(env) {   // deals.json publicado (preço de hoje e catálogo válido); cache curto por instância
  if (cache.v && Date.now() - cache.at < 600e3) return cache.v;
  const r = await env.ASSETS.fetch("https://assets.invalid/data/deals.json");
  if (!r.ok) throw new Error("deals.json " + r.status);
  const j = await r.json(); cache = { at: Date.now(), v: j }; return j;
}
async function readBody(request) {
  const t = await request.text();
  if (t.length > 2000) return null;
  try { const o = JSON.parse(t); return o && typeof o === "object" ? o : null; } catch (_) { return null; }
}
const sameOrigin = request => { const o = request.headers.get("Origin"); return !o || o === new URL(request.url).origin; };
const flags = env => ({ enabled: !!env.DB, email: !!(env.DB && env.RESEND_API_KEY), push: !!(env.DB && env.VAPID_PRIVATE_JWK) });

async function addAlert(env, contact, pid, target, confirmed) {
  const db = env.DB;
  const n = await db.prepare("SELECT COUNT(*) n FROM alerts WHERE contact_id=?").bind(contact.id).first();
  const had = await db.prepare("SELECT id FROM alerts WHERE contact_id=? AND pid=?").bind(contact.id, pid).first();
  if (!had && n.n >= MAX_ALERTS) return null;
  const ctoken = rid(16), id = had ? had.id : rid(12);
  if (had) await db.prepare("UPDATE alerts SET target=?, confirmed=?, ctoken=?, notified_on=NULL, notified_price=NULL WHERE id=?").bind(target, confirmed, ctoken, id).run();
  else await db.prepare("INSERT INTO alerts(id,contact_id,pid,target,confirmed,ctoken) VALUES(?,?,?,?,?,?)").bind(id, contact.id, pid, target, confirmed, ctoken).run();
  return { id, ctoken };
}

export async function handleApi(request, env) {
  const url = new URL(request.url), p = url.pathname, m = request.method, f = flags(env);
  if (p === "/api/config" && m === "GET") {
    const v = f.push ? await vapid(env).catch(() => null) : null;
    return json({ enabled: f.enabled, email: f.email, push: !!v, vapid: v ? v.pub : null });
  }
  if (!f.enabled) return json({ error: "Alertas ainda não estão ativos." }, 503);
  if (m === "POST" && !sameOrigin(request) && !(p === "/api/unsub")) return json({ error: "origem inválida" }, 403);
  const db = env.DB, today = todayBRT();

  try {
    if (p === "/api/alert/email" && m === "POST") {
      if (!f.email) return json({ error: "Alertas por e-mail ainda não estão ativos." }, 503);
      const b = await readBody(request); if (!b) return json({ error: "Pedido inválido." }, 400);
      if (b.website) return json({ ok: true });   // isca para robôs
      const email = validEmail(b.email); if (!email) return json({ error: "Confira o e-mail." }, 400);
      if (b.consent !== true) return json({ error: "Marque a caixa de concordância para receber o aviso." }, 400);
      const deal = (await loadDeals(env)).deals.find(d => d.x === b.pid); if (!deal) return json({ error: "Produto não encontrado." }, 404);
      const t = validTarget(b.target, deal.ppu); if (t.error) return json({ error: t.error }, 400);
      if (!(await bump(db, "mail:all", today, DAY_MAIL_CAP)) || !(await bump(db, "mail:" + email, today, ADDR_DAY_CAP)))
        return json({ error: "Muitas tentativas hoje. Tente amanhã." }, 429);
      const c = await upsertContact(db, "email", email), a = await addAlert(env, c, deal.x, t.value, 0);
      if (!a) return json({ error: "Limite de " + MAX_ALERTS + " alertas por e-mail." }, 400);
      const site = (env.SITE_URL || url.origin).replace(/\/$/, "");
      const unsub = `${site}/api/unsub?c=${c.id}&t=${c.utoken}`;
      const ok = await sendMail(env, { to: email, ...confirmMail(deal, t.value, `${site}/api/confirm?a=${a.id}&t=${a.ctoken}`, unsub), unsub });
      return ok ? json({ ok: true }) : json({ error: "Não conseguimos enviar o e-mail agora. Tente de novo em instantes." }, 502);
    }
    if (p === "/api/confirm" && m === "GET") {
      const r = await db.prepare("UPDATE alerts SET confirmed=1 WHERE id=? AND ctoken=?").bind(url.searchParams.get("a") || "", url.searchParams.get("t") || "").run();
      return r.meta.changes ? page("Alerta ativado", "<p>Pronto! Você receberá um e-mail quando o preço chegar ao valor escolhido. Enviamos no máximo 1 e-mail por dia e 4 por semana.</p>")
        : page("Link inválido", "<p>Este link de confirmação expirou ou já foi usado. Crie o alerta de novo na página do produto.</p>", 404);
    }
    if (p === "/api/unsub") {
      const c = url.searchParams.get("c") || "", t = url.searchParams.get("t") || "";
      const row = await db.prepare("SELECT id FROM contacts WHERE id=? AND utoken=?").bind(c, t).first();
      if (m === "POST") {   // também atende o "um clique" do cabeçalho List-Unsubscribe-Post
        if (row) await eraseContact(db, row.id);
        return page("Dados apagados", "<p>Pronto: apagamos o seu contato e todos os alertas. Você não receberá mais mensagens.</p>");
      }
      if (m === "GET") return row
        ? page("Parar de receber", `<p>Isto apaga o seu contato e todos os seus alertas de preço.</p><form method="post" action="/api/unsub?c=${esc(c)}&amp;t=${esc(t)}"><button class="btn pop" type="submit">Apagar meus dados</button></form>`)
        : page("Já apagado", "<p>Não há mais dados associados a este link.</p>", 404);
    }
    if (p === "/api/push/subscribe" && m === "POST") {
      if (!f.push) return json({ error: "Avisos no navegador ainda não estão ativos." }, 503);
      const b = await readBody(request); if (!b || !pushEndpointOk(b.endpoint)) return json({ error: "Navegador não suportado." }, 400);
      const deal = (await loadDeals(env)).deals.find(d => d.x === b.pid); if (!deal) return json({ error: "Produto não encontrado." }, 404);
      const t = validTarget(b.target, deal.ppu); if (t.error) return json({ error: t.error }, 400);
      if (!(await bump(db, "push:all", today, 2000))) return json({ error: "Muitas tentativas hoje." }, 429);
      const c = await upsertContact(db, "push", b.endpoint), a = await addAlert(env, c, deal.x, t.value, 1);
      return a ? json({ ok: true }) : json({ error: "Limite de " + MAX_ALERTS + " alertas." }, 400);
    }
    if (p === "/api/push/unsubscribe" && m === "POST") {
      const b = await readBody(request); if (!b || !pushEndpointOk(b.endpoint)) return json({ error: "inválido" }, 400);
      const c = await db.prepare("SELECT id FROM contacts WHERE kind='push' AND addr=?").bind(b.endpoint).first();
      if (c) {
        if (b.pid) {
          await db.prepare("DELETE FROM alerts WHERE contact_id=? AND pid=?").bind(c.id, String(b.pid)).run();
          const left = await db.prepare("SELECT COUNT(*) n FROM alerts WHERE contact_id=?").bind(c.id).first();
          if (!left.n) await eraseContact(db, c.id);
        } else await eraseContact(db, c.id);
      }
      return json({ ok: true });
    }
    if (p === "/api/push/pop" && m === "POST") {   // o service worker busca o texto da notificação (a autorização é o próprio endpoint)
      const b = await readBody(request); if (!b || !pushEndpointOk(b.endpoint)) return json({ items: [] });
      const c = await db.prepare("SELECT id FROM contacts WHERE kind='push' AND addr=?").bind(b.endpoint).first();
      if (!c) return json({ items: [] });
      const items = (await db.prepare("SELECT id, title, body, url FROM outbox WHERE contact_id=? ORDER BY id LIMIT 10").bind(c.id).all()).results;
      for (const i of items) await db.prepare("DELETE FROM outbox WHERE id=?").bind(i.id).run();
      return json({ items: items.map(({ title, body, url }) => ({ title, body, url })) });
    }
  } catch (e) {
    return json({ error: "Erro temporário. Tente de novo." }, 500);
  }
  return json({ error: "não encontrado" }, 404);
}

export async function scheduled(env) {
  if (!env.DB) return;
  cache = { at: 0, v: null };   // a rotina sempre lê o arquivo mais novo
  const j = await loadDeals(env).catch(() => null);
  if (!j) { console.log("alertas: deals.json indisponível"); return; }
  console.log("alertas:", JSON.stringify(await runDaily(env, j.deals, j.meta)));
}
