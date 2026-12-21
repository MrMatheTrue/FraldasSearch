// Cloudflare Pages Function: GET /go?u=<url-da-loja>
// Redireciona (302) aplicando o link de afiliado quando a loja tem programa ativo.
// Cliques: se houver um binding D1 chamado DB, grava só loja/dia (sem IP, sem user-agent).
import cfg from "../affiliates.json";
import links from "../affiliate_links.json";
import { resolve } from "../lib/resolve.js";

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url).searchParams.get("u") || "";
  const r = resolve(u, cfg, links);
  if (r.error) return new Response(r.error, { status: 400 });
  if (env.DB) {
    try {
      await env.DB.prepare("INSERT INTO clicks (day, store, monetized) VALUES (date('now'), ?, ?)")
        .bind(r.store, r.monetized ? 1 : 0).run();
    } catch (_) { /* nunca bloquear o redirecionamento por falha de log */ }
  }
  return new Response(null, { status: 302, headers: {
    Location: r.target, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
