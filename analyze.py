"""Lê data/prices/*.csv.gz e gera reports/: latest.md, weekly.csv, monthly.csv, lowest.csv.
Uso: python analyze.py [--data DIR] [--out DIR]
"""
import argparse, csv, collections, datetime as dt, glob, gzip, pathlib, statistics

MIN_DAYS = 7          # histórico mínimo para emitir sinal
WINDOW = 90           # janela (observações) para mín./mediana/quartil
PPU_RANGE = (0.15, 8)  # R$/unidade plausível; fora disso = suspeito (parse de unidades)

def load(data_dir):
    rows = []
    for f in sorted(glob.glob(str(pathlib.Path(data_dir) / "prices" / "*.csv.gz"))):
        with gzip.open(f, "rt", encoding="utf-8", newline="") as fh:
            rows += list(csv.DictReader(fh))
    return rows

def series(rows):
    """{(store, product_id): {'meta': row, 'obs': [(date, price, ppu)]}} só com estoque e unidades."""
    out = {}
    for r in rows:
        k = (r["store"], r["product_id"])
        e = out.setdefault(k, {"meta": r, "obs": []})
        e["meta"] = r  # último registro = metadados mais recentes
        if r["available"] == "1" and r["units"]:
            price, units = float(r["price"]), int(r["units"])
            e["obs"].append((r["date"], price, price / units))
    return out

def signal(obs):
    """COMPRE (≈ mínimo do período) · BOM (1º quartil) · ESPERE (≥10% acima da mediana) · NEUTRO · COLETANDO."""
    if len(obs) < MIN_DAYS:
        return "COLETANDO", None
    ppus = [o[2] for o in obs[-WINDOW:]]
    cur, mn, med = ppus[-1], min(ppus), statistics.median(ppus)
    q1 = sorted(ppus)[len(ppus) // 4]
    if cur <= mn * 1.02: s = "COMPRE"
    elif cur <= q1:      s = "BOM"
    elif cur >= med * 1.10: s = "ESPERE"
    else:                s = "NEUTRO"
    return s, (med - cur) / med

def period_key(date, kind):
    d = dt.date.fromisoformat(date)
    if kind == "weekly":
        y, w, _ = d.isocalendar(); return f"{y}-W{w:02d}"
    return date[:7]

def write_periods(S, kind, path):
    agg = collections.defaultdict(list)
    for (store, pid), e in S.items():
        for date, price, ppu in e["obs"]:
            agg[(period_key(date, kind), store, pid)].append((price, ppu, date))
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["period", "store", "product_id", "title", "size", "kind", "units",
                    "min_price", "avg_price", "min_ppu", "avg_ppu", "days"])
        for (per, store, pid), v in sorted(agg.items()):
            m = S[(store, pid)]["meta"]
            w.writerow([per, store, pid, m["title"], m["size"], m["kind"], m["units"],
                        f"{min(x[0] for x in v):.2f}", f"{statistics.mean(x[0] for x in v):.2f}",
                        f"{min(x[1] for x in v):.3f}", f"{statistics.mean(x[1] for x in v):.3f}",
                        len({x[2] for x in v})])

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", default="data"); ap.add_argument("--out", default="reports")
    a = ap.parse_args()
    rows = load(a.data)
    if not rows:
        print("sem dados"); return 1
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    S = series(rows)
    days = sorted({r["date"] for r in rows}); today = days[-1]
    write_periods(S, "weekly", out / "weekly.csv"); write_periods(S, "monthly", out / "monthly.csv")

    cur = []  # produtos com observação HOJE
    for k, e in S.items():
        obs = e["obs"]
        if not obs or obs[-1][0] != today: continue
        ppu = obs[-1][2]
        if not PPU_RANGE[0] <= ppu <= PPU_RANGE[1]: continue
        sig, gap = signal(obs)
        lo = min(obs, key=lambda o: o[2])
        cur.append({"store": k[0], "m": e["meta"], "price": obs[-1][1], "ppu": ppu, "sig": sig,
                    "gap": gap, "lo_ppu": lo[2], "lo_date": lo[0], "n": len(obs)})

    with open(out / "lowest.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["store", "title", "size", "kind", "units", "price_today", "ppu_today",
                                       "lowest_ppu", "lowest_date", "signal", "obs_days"])
        for c in sorted(cur, key=lambda c: c["ppu"]):
            m = c["m"]; w.writerow([c["store"], m["title"], m["size"], m["kind"], m["units"], f"{c['price']:.2f}",
                                    f"{c['ppu']:.3f}", f"{c['lo_ppu']:.3f}", c["lo_date"], c["sig"], c["n"]])

    L = [f"# Fraldas — relatório de {today}", "",
         f"- Histórico: **{len(days)} dia(s)** ({days[0]} → {today}) · produtos com preço hoje: **{len(cur)}**",
         f"- Lojas hoje: {', '.join(sorted({c['store'] for c in cur}))}", ""]
    if len(days) < MIN_DAYS:
        L += [f"> Sinais de compra só a partir de {MIN_DAYS} dias de histórico (faltam {MIN_DAYS - len(days)}).", ""]

    L += ["## Melhor preço por unidade hoje (top 3 por tamanho e tipo)", "",
          "| Tam | Tipo | Loja | Produto | Pacote R$ | R$/un | Sinal |", "|---|---|---|---|---|---|---|"]
    order = {s: i for i, s in enumerate(["PRE", "RN", "P", "M", "G", "XG", "XXG", "XXXG"])}
    groups = collections.defaultdict(list)
    for c in cur:
        if c["m"]["size"]: groups[(c["m"]["size"], c["m"]["kind"])].append(c)
    for (size, kind) in sorted(groups, key=lambda g: (order.get(g[0], 99), g[1])):
        for c in sorted(groups[(size, kind)], key=lambda c: c["ppu"])[:3]:
            L.append(f"| {size} | {kind} | {c['store']} | {c['m']['title']} | {c['price']:.2f} | {c['ppu']:.2f} | {c['sig']} |")

    buy = sorted([c for c in cur if c["sig"] in ("COMPRE", "BOM")], key=lambda c: -(c["gap"] or 0))[:15]
    L += ["", "## Bom momento de comprar (preço/un. atual vs. histórico)", ""]
    if buy:
        L += ["| Sinal | Loja | Produto | R$/un | Mín. histórico (data) | Abaixo da mediana |", "|---|---|---|---|---|---|"]
        L += [f"| {c['sig']} | {c['store']} | {c['m']['title']} | {c['ppu']:.2f} | {c['lo_ppu']:.2f} ({c['lo_date']}) | {c['gap']*100:.0f}% |" for c in buy]
    else:
        L.append("_Nenhum sinal ainda (histórico curto ou preços sem queda)._")

    wait = [c for c in cur if c["sig"] == "ESPERE"]
    L += ["", f"## Qualidade dos dados", "",
          f"- Preços suspeitos fora de R$ {PPU_RANGE[0]}–{PPU_RANGE[1]}/un excluídos: "
          f"{sum(1 for e in S.values() if e['obs'] and e['obs'][-1][0] == today and not PPU_RANGE[0] <= e['obs'][-1][2] <= PPU_RANGE[1])}",
          f"- Produtos de hoje sem tamanho/unidades (ficam fora do ranking): "
          f"{sum(1 for r in rows if r['date'] == today and (not r['size'] or not r['units']))}",
          f"- Produtos com preço acima da mediana (+10%, esperar): {len(wait)}"]
    (out / "latest.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"ok: {out}/latest.md ({len(cur)} produtos, {len(days)} dias)")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
