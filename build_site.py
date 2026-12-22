"""Gera site/data/deals.json a partir do histórico (data/prices). Uso: python build_site.py"""
import json, pathlib, statistics
import sys
sys.path.insert(0, str(pathlib.Path(__file__).parent / "normalizer"))
from parse import parse_weight
from usage import TROCAS
from analyze import load, series, signal, PPU_RANGE

HIST_DAYS = 120

def main(data="data", out="site/data/deals.json"):
    rows = load(data)
    if not rows:
        raise SystemExit("sem dados")
    S = series(rows)
    days = sorted({r["date"] for r in rows}); today = days[-1]
    didx = {d: i for i, d in enumerate(days[-HIST_DAYS:])}
    deals = []
    for (store, pid), e in S.items():
        obs, m = e["obs"], e["meta"]
        if not obs or obs[-1][0] != today or not m["size"]:
            continue
        price, ppu = obs[-1][1], obs[-1][2]
        if not PPU_RANGE[0] <= ppu <= PPU_RANGE[1]:
            continue
        sig, gap = signal(obs)
        lo = min(obs, key=lambda o: o[2])
        lp = float(m["list_price"] or price)
        kg = parse_weight(m["title"], m["kind"] == "geriatrica")
        deals.append({
            "s": store, "t": m["title"], "sz": m["size"], "k": m["kind"], "u": int(m["units"]),
            "p": round(price, 2), "ppu": round(ppu, 3),
            "off": round((1 - price / lp) * 100) if lp > price * 1.03 else 0,  # desconto declarado pela loja
            "sig": sig, "gap": round(gap * 100) if gap is not None else None,  # % abaixo da mediana do período
            "lo": round(lo[2], 3), "lod": lo[0], "n": len(obs), "url": m["url"],
            "h": [[didx[d], round(p, 3)] for d, _, p in obs if d in didx],
        })
        if kg:  # [mín, máx|null]; "ke":1 = média do tamanho (título não informa o peso)
            deals[-1]["kg"] = [kg[0], kg[1]]
            if kg[2]:
                deals[-1]["ke"] = 1
    # Guarda anti-erro: preço/un. < 30% da mediana do mesmo tamanho+tipo quase sempre é variante/unidade
    # mal lida (ex.: preço de 1 pacote em listagem "8x20"). Fica fora do site público e é contado em meta.
    grp = {}
    for d in deals: grp.setdefault((d["sz"], d["k"]), []).append(d["ppu"])
    med = {g: statistics.median(v) for g, v in grp.items() if len(v) >= 5}
    suspect = [d for d in deals if (d["sz"], d["k"]) in med and d["ppu"] < 0.30 * med[(d["sz"], d["k"])]]
    for d in suspect: print("suspeito (fora):", d["s"], d["t"][:60], d["ppu"])
    deals = [d for d in deals if d not in suspect]
    deals.sort(key=lambda d: d["ppu"])
    meta = {"updated": today, "days": len(days), "from": days[0], "n": len(deals),
            "stores": sorted({d["s"] for d in deals}), "suspect": len(suspect), "hist": days[-HIST_DAYS:], "uso": TROCAS}
    p = pathlib.Path(out); p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps({"meta": meta, "deals": deals}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"ok: {out} ({len(deals)} ofertas, {p.stat().st_size // 1024} KB)")

if __name__ == "__main__":
    main()
