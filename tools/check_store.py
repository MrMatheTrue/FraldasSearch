"""Testa se uma URL de produto tem JSON-LD (Schema.org Product) legível pelo PriceBuddy.
Uso: python tools/check_store.py URL [URL ...]   (rode da sua máquina/rede, não de datacenter)
"""
import json, re, sys, urllib.request

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"

def _walk(node):
    if isinstance(node, list):
        for n in node: yield from _walk(n)
    elif isinstance(node, dict):
        yield node
        for v in node.values(): yield from _walk(v)

def extract_product(html: str):
    """Retorna (title, price, currency) do 1º Product com offer de preço, ou None."""
    for blob in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', html, re.S | re.I):
        try: data = json.loads(blob)
        except ValueError: continue
        for n in _walk(data):
            t = n.get("@type")
            if t == "Product" or (isinstance(t, list) and "Product" in t):
                for o in _walk(n.get("offers", [])):
                    price = o.get("price") or o.get("lowPrice")
                    if price is not None:
                        return n.get("name"), price, o.get("priceCurrency")
    return None

def main(urls):
    ok = True
    for u in urls:
        try:
            req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept-Language": "pt-BR"})
            html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
        except Exception as e:
            print(f"FALHA  {u}\n       {e}  -> bloqueada: use scraper com Chrome (padrão do PriceBuddy) ou outra rede"); ok = False; continue
        r = extract_product(html)
        if r: print(f"OK     {u}\n       {r[0]} | {r[1]} {r[2]}  -> use estratégia 'Schema.org' na loja")
        else: print(f"SEM LD {u}\n       sem JSON-LD de preço -> configure seletor CSS manualmente"); ok = False
    return 0 if ok else 1

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]) if len(sys.argv) > 1 else print(__doc__) or 2)
