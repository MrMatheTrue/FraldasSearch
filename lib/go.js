// Lógica do /go compartilhada pelo Worker (worker.js) e pela Pages Function (functions/go.js).
import cfg from "../affiliates.json";
import links from "../affiliate_links.json";
import { resolve } from "./resolve.js";

export async function handleGo(request, env) {
  const u = new URL(request.url).searchParams.get("u") || "";
  const r = resolve(u, cfg, links);
  if (r.error) return new Response(r.error, { status: 400 });
  if (env && env.DB) {   // opcional: D1 com loja/dia apenas (sem IP nem user-agent)
    try {
      await env.DB.prepare("INSERT INTO clicks (day, store, monetized) VALUES (date('now'), ?, ?)")
        .bind(r.store, r.monetized ? 1 : 0).run();
    } catch (_) { /* log nunca bloqueia o redirecionamento */ }
  }
  return new Response(null, { status: 302, headers: {
    Location: r.target, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
