import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bindD1, newVapid } from "../tools/setup_alerts.mjs";

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/[^\n"]*$/gm, "");   // jsonc -> json (comentários em linha própria ou no fim)
const ID = "0123abcd-0123-4abc-8abc-0123456789ab";

test("liga o D1 no wrangler.jsonc real e continua sendo JSONC válido", () => {
  const out = bindD1(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"), ID);
  const j = JSON.parse(strip(out));
  assert.deepEqual(j.d1_databases, [{ binding: "DB", database_name: "fraldas", database_id: ID }]);
  assert.equal(j.name, "fraldassearch"); assert.ok(j.triggers.crons.length === 2 && j.vars.SITE_URL);
  assert.equal(JSON.parse(strip(bindD1(out, "ffffffff-0123-4abc-8abc-0123456789ab"))).d1_databases[0].database_id.slice(0, 8), "ffffffff", "idempotente: só troca o id");
});
test("recusa id inválido", () => assert.throws(() => bindD1("{ /*@@D1@@*/ }", "x; rm -rf"), /inválido/));
test("chave VAPID gerada é P-256 completa", async () => {
  const j = JSON.parse(await newVapid());
  assert.equal(j.kty, "EC"); assert.equal(j.crv, "P-256"); assert.ok(j.d && j.x && j.y);
});
