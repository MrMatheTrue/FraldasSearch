"""Coleta diária: busca fraldas em todas as fontes, normaliza e grava data/prices/AAAA-MM-DD.csv.gz.
Idempotente: rodar 2x no mesmo dia sobrescreve o arquivo do dia. Uso: python collector/collect.py
"""
import csv, gzip, io, json, time, pathlib, re, sys, datetime as dt
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "normalizer")); sys.path.insert(0, str(ROOT / "collector"))
from parse import parse_title, ADULT_RX
import vtex, mercadolivre, ml_auth, awin_feed

COLS = ["date", "store", "product_id", "title", "brand", "line", "size", "kind",
        "units", "price", "list_price", "available", "url"]
IMAGES = {}   # "loja|id" -> URL da imagem (gravado em data/catalog.json)
HANDLERS = {"vtex": vtex.records, "mercadolivre": mercadolivre.records, "awin": awin_feed.records}

def keep_title(title, cfg):
    """Infantil: include/exclude gerais. Geriátrica: regras próprias (inclui "roupa íntima", exclui lençol/absorvente etc.)."""
    if ADULT_RX.search(title):
        return bool(re.search(cfg["include_adult"], title, re.I)) and not re.search(cfg["exclude_adult"], title, re.I)
    return bool(re.search(cfg["include_title"], title, re.I)) and not re.search(cfg["exclude_title"], title, re.I)

def collect_source(src, cfg, today):
    rows, seen = [], set()
    for p in HANDLERS[src["type"]](src):
        title = p["title"]
        if not keep_title(title, cfg):
            continue
        if p["id"] in seen:
            continue
        seen.add(p["id"])
        if p.get("image"):
            IMAGES[f"{src['store']}|{p['id']}"] = p["image"]
        parsed = parse_title(title)
        rows.append([today, src["store"], p["id"], title, parsed.brand or p.get("brand", ""),
                     parsed.line or "", parsed.size or "", parsed.kind, parsed.units or "",
                     f"{p['price']:.2f}", f"{p['list_price']:.2f}", int(p["available"]), p["url"]])
    return rows

def save_catalog():
    """Junta as imagens de hoje às já conhecidas (a imagem de um produto quase nunca muda) em data/catalog.json."""
    p = ROOT / "data/catalog.json"
    old = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    old.update(IMAGES)
    p.write_text(json.dumps(dict(sorted(old.items())), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

def previous_counts(today):
    """Produtos por loja no último dia anterior (de data/runs), para detectar coleta truncada."""
    prev = sorted(p for p in (ROOT / "data/runs").glob("*.json") if p.stem < today)
    if not prev:
        return {}
    d = json.loads(prev[-1].read_text()).get("stores", {})
    return {k: v.get("products", 0) for k, v in d.items() if v.get("ok")}

def collect_with_retry(src, cfg, today, prev, tries=3):
    """Repete se a loja vier com <85% do dia anterior (bloqueio parcial/truncamento); mantém a maior coleta."""
    best = []
    for i in range(tries):
        rows = collect_source(src, cfg, today)
        best = max(best, rows, key=len)
        if not prev.get(src["store"]) or len(best) >= 0.85 * prev[src["store"]]:
            break
        time.sleep(5 * (i + 1))
    return best

def main():
    cfg = json.loads((ROOT / "collector" / "sources.json").read_text())
    today = dt.date.today().isoformat()
    all_rows, run = [], {"date": today, "stores": {}}
    prev = previous_counts(today)
    for src in cfg["sources"]:
        if src.get("enabled", True) is False:
            continue
        try:
            rows = collect_with_retry(src, cfg, today, prev)
            all_rows += rows
            run["stores"][src["store"]] = {"ok": True, "products": len(rows)}
            if prev.get(src["store"]) and len(rows) < 0.85 * prev[src["store"]]:
                run["stores"][src["store"]]["warning"] = f"queda: {len(rows)} vs {prev[src['store']]} no dia anterior"
        except ml_auth.MissingCredentials as e:
            run["stores"][src["store"]] = {"ok": None, "skipped": str(e)}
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
    save_catalog()
    for s, r in run["stores"].items():
        print(f"{s}: " + ("PULADA " + r["skipped"] if r["ok"] is None else
              "OK " + str(r["products"]) + (" ⚠ " + r["warning"] if r.get("warning") else "") if r["ok"] else "FALHA " + r["error"]))
    print(f"gravado {out.relative_to(ROOT)} ({len(all_rows)} linhas)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
