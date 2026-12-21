"""Coleta diária: busca fraldas em todas as fontes, normaliza e grava data/prices/AAAA-MM-DD.csv.gz.
Idempotente: rodar 2x no mesmo dia sobrescreve o arquivo do dia. Uso: python collector/collect.py
"""
import csv, gzip, io, json, pathlib, re, sys, datetime as dt
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "normalizer")); sys.path.insert(0, str(ROOT / "collector"))
from parse import parse_title
import vtex

COLS = ["date", "store", "product_id", "title", "brand", "line", "size", "kind",
        "units", "price", "list_price", "available", "url"]
HANDLERS = {"vtex": vtex.fetch}

def collect_source(src, inc, exc, today):
    rows, seen = [], set()
    for p in HANDLERS[src["type"]](src["base"], max_items=src.get("max_items", 1000)):
        title = p.get("productName", "")
        if not re.search(inc, title, re.I) or re.search(exc, title, re.I):
            continue
        pid = str(p.get("productId"))
        offer = vtex.best_offer(p)
        if not offer or pid in seen:
            continue
        seen.add(pid)
        parsed = parse_title(title)
        price, listp, avail = offer
        rows.append([today, src["store"], pid, title, parsed.brand or p.get("brand", ""),
                     parsed.line or "", parsed.size or "", parsed.kind, parsed.units or "",
                     f"{price:.2f}", f"{listp:.2f}", int(avail), p.get("link", "")])
    return rows

def main():
    cfg = json.loads((ROOT / "collector" / "sources.json").read_text())
    today = dt.date.today().isoformat()
    all_rows, run = [], {"date": today, "stores": {}}
    for src in cfg["sources"]:
        if src.get("enabled", True) is False:
            continue
        try:
            rows = collect_source(src, cfg["include_title"], cfg["exclude_title"], today)
            all_rows += rows
            run["stores"][src["store"]] = {"ok": True, "products": len(rows)}
        except Exception as e:  # uma loja fora do ar não pode derrubar as demais
            run["stores"][src["store"]] = {"ok": False, "error": str(e)[:300]}
    if not all_rows:
        print("ERRO: nenhuma loja retornou dados; nada gravado.", file=sys.stderr)
        (ROOT / "data/runs").mkdir(parents=True, exist_ok=True)
        (ROOT / "data/runs" / f"{today}.json").write_text(json.dumps(run, ensure_ascii=False, indent=1))
        return 1
    out = ROOT / "data/prices" / f"{today}.csv.gz"
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as gz, \
            io.TextIOWrapper(gz, newline="", encoding="utf-8") as f:  # mtime=0: bytes iguais se os dados forem iguais
        w = csv.writer(f); w.writerow(COLS); w.writerows(all_rows)
    (ROOT / "data/runs").mkdir(parents=True, exist_ok=True)
    (ROOT / "data/runs" / f"{today}.json").write_text(json.dumps(run, ensure_ascii=False, indent=1))
    for s, r in run["stores"].items():
        print(f"{s}: {'OK ' + str(r['products']) if r['ok'] else 'FALHA ' + r['error']}")
    print(f"gravado {out.relative_to(ROOT)} ({len(all_rows)} linhas)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
