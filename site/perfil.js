/* Perfil do bebê: peso mediano por idade (curva de referência da OMS, valores arredondados) e projeção de troca de tamanho.
   Tudo roda no navegador; nada sai do aparelho. Atualize os números aqui se houver tabela oficial mais precisa. */
(function (root) {
  const M = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 30, 36];
  const BOYS = [3.3, 4.5, 5.6, 6.4, 7.0, 7.5, 7.9, 8.3, 8.6, 8.9, 9.2, 9.4, 9.6, 9.9, 10.1, 10.3, 10.5, 10.7, 10.9, 11.1, 11.3, 11.5, 11.8, 12.0, 12.2, 13.3, 14.3];
  const GIRLS = [3.2, 4.2, 5.1, 5.8, 6.4, 6.9, 7.3, 7.6, 7.9, 8.2, 8.5, 8.7, 8.9, 9.2, 9.4, 9.6, 9.8, 10.0, 10.2, 10.4, 10.6, 10.9, 11.1, 11.3, 11.5, 12.7, 13.9];
  const MAX_MONTHS = 36;

  function lerp(arr, m) {
    if (m <= 0) return arr[0];
    if (m >= MAX_MONTHS) return arr[arr.length - 1];
    let i = 0; while (M[i + 1] < m) i++;
    return arr[i] + (arr[i + 1] - arr[i]) * (m - M[i]) / (M[i + 1] - M[i]);
  }
  /** Peso mediano (kg) aos `months` meses; sexo "m" | "f" | "" (média dos dois). */
  function medianKg(months, sex) {
    const b = lerp(BOYS, months), g = lerp(GIRLS, months);
    return sex === "m" ? b : sex === "f" ? g : (b + g) / 2;
  }
  /** Idade em meses completos a partir de "AAAA-MM" (usa o dia 15 do mês de nascimento). */
  function ageMonths(ym, now) {
    const m = /^(\d{4})-(\d{2})$/.exec(ym || ""); if (!m) return null;
    const n = now || new Date();
    const age = (n.getFullYear() - +m[1]) * 12 + (n.getMonth() + 1 - +m[2]) - (n.getDate() < 15 ? 1 : 0);
    return age < 0 || age > MAX_MONTHS + 12 ? null : Math.max(0, age);
  }
  /** Meses até o peso projetado atingir `limitKg`, mantendo o mesmo percentil de hoje; null se passar de 36 meses. */
  function monthsUntil(kg, months, sex, limitKg) {
    if (!(kg > 0) || months == null || months >= MAX_MONTHS) return null;
    if (kg >= limitKg) return 0;
    const ratio = kg / medianKg(months, sex);
    for (let add = 0.25; months + add <= MAX_MONTHS; add += 0.25) if (ratio * medianKg(months + add, sex) >= limitKg) return add;
    return null;
  }
  root.Perfil = { medianKg, ageMonths, monthsUntil, MAX_MONTHS };
  if (typeof module !== "undefined") module.exports = root.Perfil;
})(typeof window !== "undefined" ? window : globalThis);
