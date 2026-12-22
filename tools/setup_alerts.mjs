// Apoio ao workflow "Ativar alertas": liga o D1 no wrangler.jsonc e gera as chaves VAPID (push).
//   node tools/setup_alerts.mjs bind <database_id> [wrangler.jsonc]
//   node tools/setup_alerts.mjs vapid <arquivo.json>
import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

export function bindD1(src, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("database_id inválido");
  if (/"d1_databases"/.test(src)) return src.replace(/("database_id"\s*:\s*")[^"]*(")/, `$1${id}$2`);   // já ligado: só atualiza o id
  if (!src.includes("/*@@D1@@*/")) throw new Error("marcador /*@@D1@@*/ não encontrado no wrangler.jsonc");
  const block = `, "d1_databases": [{ "binding": "DB", "database_name": "fraldas", "database_id": "${id}" }]`;
  // a vírgula entra depois da última propriedade (antes do marcador), ignorando comentários e espaços
  return src.replace(/(\S)(\s*(?:\/\/[^\n]*\n\s*)*)\/\*@@D1@@\*\//, (_, last, gap) => (last === "," ? last : last) + block.replace(/^,?/, last === "," ? "" : ",") + gap);
}
export async function newVapid() {
  const k = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return JSON.stringify(await webcrypto.subtle.exportKey("jwk", k.privateKey));
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "bind") { const f = b || "wrangler.jsonc"; writeFileSync(f, bindD1(readFileSync(f, "utf8"), a)); console.log("D1 ligado em", f); }
  else if (cmd === "vapid") { writeFileSync(a, await newVapid(), { mode: 0o600 }); console.log("chave VAPID gerada (a privada nunca é exibida)"); }
  else { console.error("uso: bind <id> | vapid <arquivo>"); process.exit(2); }
}
