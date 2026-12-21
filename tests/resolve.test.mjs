import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../lib/resolve.js";

const cfg = { stores: {
  "ML": { hosts: ["mercadolivre.com.br"], affiliate: { enabled: true, mode: "map" } },
  "PM": { hosts: ["paguemenos.com.br"], affiliate: { enabled: true, mode: "template",
          template: "https://www.awin1.com/cread.php?awinmid=123&awinaffid=9&ued={url}" } },
  "PMX": { hosts: ["placeholder.com.br"], affiliate: { enabled: true, mode: "template",
          template: "https://x/?awinmid=MID_X&ued={url}" } },
  "AM": { hosts: ["amazon.com.br"], affiliate: { enabled: true, mode: "params", params: { tag: "meu-20" } } },
  "FI": { hosts: ["farmaciaindiana.com.br"], affiliate: { enabled: false, mode: "none" } } } };

test("rejeita host fora da allowlist e http", () => {
  assert.ok(resolve("https://evil.com/?x=paguemenos.com.br", cfg).error);
  assert.ok(resolve("https://paguemenos.com.br.evil.com/p", cfg).error);
  assert.ok(resolve("http://www.paguemenos.com.br/p", cfg).error);
  assert.ok(resolve("javascript:alert(1)", cfg).error);
});
test("subdomínio permitido; template aplica e codifica a URL", () => {
  const r = resolve("https://www.paguemenos.com.br/fralda/p?a=1&b=2", cfg);
  assert.equal(r.monetized, true);
  assert.ok(r.target.endsWith("ued=" + encodeURIComponent("https://www.paguemenos.com.br/fralda/p?a=1&b=2")));
});
test("template com placeholder não preenchido NÃO monetiza (evita link quebrado)", () => {
  const r = resolve("https://placeholder.com.br/p", cfg);
  assert.equal(r.monetized, false); assert.equal(r.target, "https://placeholder.com.br/p");
});
test("params adiciona tag; map usa link pronto; desligado vai direto", () => {
  assert.equal(resolve("https://www.amazon.com.br/dp/B0", cfg).target, "https://www.amazon.com.br/dp/B0?tag=meu-20");
  const u = "https://produto.mercadolivre.com.br/MLB-1";
  assert.equal(resolve(u, cfg, { [u]: "https://meli.la/abc" }).target, "https://meli.la/abc");
  assert.equal(resolve(u, cfg, {}).monetized, false);
  const f = resolve("https://farmaciaindiana.com.br/x/p", cfg);
  assert.equal(f.monetized, false);
});
