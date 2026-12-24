"""Coleta via API pública de catálogo VTEX (sem login). Uma fonte falhar não derruba as outras."""
import json, time, urllib.request, urllib.error, urllib.parse
from images import norm_image

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
PAGE = 50

BACKOFF = (3, 8, 20, 45)   # HTTP 500 da VTEX costuma passar em segundos; em 23/12 três tentativas rápidas não bastaram

def _get(url, retries=5):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode("utf-8", "replace") or "[]")
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            if i == retries - 1:
                raise RuntimeError(f"{url}: {e}")
            time.sleep(BACKOFF[min(i, len(BACKOFF) - 1)])

def best_offer(product):
    """Melhor oferta disponível do 1º SKU (menor preço). Retorna (price, list_price, available)."""
    offers = []
    for item in product.get("items", [])[:1]:
        for s in item.get("sellers", []):
            o = s.get("commertialOffer", {})
            if o.get("Price"):
                offers.append((o["Price"], o.get("ListPrice") or o["Price"],
                               bool(o.get("IsAvailable")) and (o.get("AvailableQuantity") or 0) > 0))
    avail = [o for o in offers if o[2]]
    pool = avail or offers
    return min(pool) if pool else None

def fetch(base, query="fralda", max_items=1000, pause=0.6):
    """Gera produtos brutos da busca, paginando de 50 em 50 até esvaziar ou atingir max_items."""
    for start in range(0, max_items, PAGE):
        url = f"{base}/api/catalog_system/pub/products/search?ft={urllib.parse.quote(query)}&_from={start}&_to={start + PAGE - 1}"
        page = _get(url)
        if not page:
            return
        yield from page
        time.sleep(pause)   # só termina em página vazia: página curta no meio da lista não é o fim


def records(src):
    """Formato comum a todas as fontes: id, title, brand, price, list_price, available, url.
    Roda cada consulta de src["queries"] (padrão: "fralda") e remove produtos repetidos."""
    seen = set()
    for q in src.get("queries", ["fralda"]):
        for p in fetch(src["base"], query=q, max_items=src.get("max_items", 1000)):
            pid = str(p.get("productId"))
            if pid in seen:
                continue
            offer = best_offer(p)
            if offer:
                seen.add(pid)
                yield {"id": pid, "title": p.get("productName", ""),
                       "brand": p.get("brand", ""), "price": offer[0], "list_price": offer[1],
                       "available": offer[2], "url": p.get("link", ""),
                       "image": norm_image(((p.get("items") or [{}])[0].get("images") or [{}])[0].get("imageUrl"))}
