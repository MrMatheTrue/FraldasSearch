/* CEP -> UF pelas faixas oficiais dos Correios. Roda só no navegador: o CEP nunca sai do aparelho. */
(function (root) {
  const R = [["SP", 1000, 19999], ["RJ", 20000, 28999], ["ES", 29000, 29999], ["MG", 30000, 39999], ["BA", 40000, 48999],
    ["SE", 49000, 49999], ["PE", 50000, 56999], ["AL", 57000, 57999], ["PB", 58000, 58999], ["RN", 59000, 59999],
    ["CE", 60000, 63999], ["PI", 64000, 64999], ["MA", 65000, 65999], ["PA", 66000, 68899], ["AP", 68900, 68999],
    ["AM", 69000, 69299], ["RR", 69300, 69399], ["AM", 69400, 69899], ["AC", 69900, 69999], ["DF", 70000, 72799],
    ["GO", 72800, 72999], ["DF", 73000, 73699], ["GO", 73700, 76799], ["RO", 76800, 76999], ["TO", 77000, 77999],
    ["MT", 78000, 78899], ["RO", 78900, 78999], ["MS", 79000, 79999], ["PR", 80000, 87999], ["SC", 88000, 89999],
    ["RS", 90000, 99999]];
  const NOMES = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
    ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
    PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
    RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };
  function cepUF(v) {
    const d = String(v || "").replace(/\D/g, "");
    if (d.length !== 8) return null;
    const n = +d.slice(0, 5);
    for (const [uf, a, b] of R) if (n >= a && n <= b) return uf;
    return null;
  }
  root.Cep = { cepUF, NOMES };
  if (typeof module !== "undefined") module.exports = root.Cep;
})(typeof window !== "undefined" ? window : globalThis);
