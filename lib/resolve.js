// Regras puras do redirecionador /go (testáveis em Node, sem Cloudflare).
// Segurança: só https e só hosts da allowlist (evita open redirect).
export function resolve(rawUrl, cfg, links = {}) {
  let u;
  try { u = new URL(rawUrl); } catch { return { error: "url inválida" }; }
  if (u.protocol !== "https:") return { error: "somente https" };
  const host = u.hostname.toLowerCase();
  const entry = Object.entries(cfg.stores).find(([, s]) =>
    s.hosts.some(h => host === h || host.endsWith("." + h)));
  if (!entry) return { error: "loja não permitida" };
  const [store, s] = entry;
  const a = s.affiliate || {};
  let target = u.toString(), monetized = false;
  if (a.enabled) {
    if (a.mode === "map" && links[target]) { target = links[target]; monetized = true; }
    else if (a.mode === "template" && a.template && !/MID_|SEU_/.test(a.template)) {
      target = a.template.replace("{url}", encodeURIComponent(target)); monetized = true;
    } else if (a.mode === "params" && a.params) {
      for (const [k, v] of Object.entries(a.params)) u.searchParams.set(k, v);
      target = u.toString(); monetized = true;
    }
  }
  return { store, target, monetized };
}
