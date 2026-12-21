import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { cepUF, NOMES } = createRequire(import.meta.url)("../site/cep.js");

test("CEPs conhecidos caem na UF certa", () => {
  const casos = { "01310-100": "SP", "20040-020": "RJ", "30130-010": "MG", "40020-000": "BA", "50030-230": "PE", "60115-170": "CE",
    "70040-010": "DF", "73000-000": "DF", "72800-000": "GO", "74003-010": "GO", "80010-010": "PR", "88010-400": "SC", "90010-150": "RS",
    "69900-000": "AC", "69010-000": "AM", "69301-020": "RR", "68900-070": "AP", "66010-000": "PA", "76801-059": "RO", "78005-100": "MT",
    "79002-170": "MS", "77001-002": "TO", "65010-190": "MA", "64000-020": "PI", "59012-300": "RN", "58013-000": "PB", "57010-000": "AL",
    "49010-040": "SE", "29010-120": "ES" };
  for (const [cep, uf] of Object.entries(casos)) assert.equal(cepUF(cep), uf, cep);
});
test("entradas inválidas retornam null", () => {
  for (const v of ["", "123", "0000000", "abcdefgh", "00999-999", null, "123456789"]) assert.equal(cepUF(v), null, String(v));
});
test("toda UF tem nome", () => {
  const ufs = new Set(["SP","RJ","ES","MG","BA","SE","PE","AL","PB","RN","CE","PI","MA","PA","AP","AM","RR","AC","DF","GO","RO","TO","MT","MS","PR","SC","RS"]);
  assert.deepEqual(new Set(Object.keys(NOMES)), ufs);
});
