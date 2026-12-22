import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { medianKg, ageMonths, monthsUntil } = createRequire(import.meta.url)("../site/perfil.js");

test("mediana: valores de referência e interpolação", () => {
  assert.equal(medianKg(0, "m"), 3.3);
  assert.equal(medianKg(12, "f"), 8.9);
  assert.ok(Math.abs(medianKg(0.5, "m") - 3.9) < 1e-9);          // meio caminho entre 3,3 e 4,5
  assert.ok(medianKg(6, "") > medianKg(6, "f") && medianKg(6, "") < medianKg(6, "m"));
  assert.equal(medianKg(60, "m"), 14.3);                          // além de 36 meses usa o último ponto
});
test("peso mediano sempre cresce com a idade", () => {
  for (const s of ["m", "f", ""]) for (let m = 0; m < 36; m += 0.5) assert.ok(medianKg(m + 0.5, s) >= medianKg(m, s), `${s} ${m}`);
});
test("idade em meses a partir de AAAA-MM", () => {
  assert.equal(ageMonths("2026-07", new Date(2026, 11, 22)), 5);   // 22/12 já passou do dia 15
  assert.equal(ageMonths("2026-07", new Date(2026, 11, 10)), 4);
  assert.equal(ageMonths("2027-01", new Date(2026, 11, 22)), null); // futuro
  assert.equal(ageMonths("lixo", new Date()), null);
});
test("projeção da troca de tamanho", () => {
  assert.equal(monthsUntil(10.5, 8, "", 10), 0);                    // já passou do limite
  const m = monthsUntil(6.4, 4, "", 8);                              // 4 meses, 6,4 kg, limite 8 kg
  assert.ok(m > 1 && m < 6, String(m));
  assert.equal(monthsUntil(6, 36, "", 20), null);                    // fora da curva
  assert.equal(monthsUntil(0, 4, "", 8), null);
});
