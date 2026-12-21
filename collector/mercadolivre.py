"""Busca de fraldas na API oficial do Mercado Livre (MLB). Requer ml_auth (OAuth)."""
import json, time, urllib.parse, urllib.request, urllib.error
import ml_auth

API = "https://api.mercadolibre.com/sites/MLB/search"
PAGE = 50  # limite da API

def _get(url, token, retries=3):
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < retries - 1:
                time.sleep(5 * (i + 1)); continue
            if e.code in (401, 403):
                raise RuntimeError(f"ML API HTTP {e.code}: token/escopo inválido ou IP bloqueado (ver docs/APIS.md)")
            if i == retries - 1: raise RuntimeError(f"ML API HTTP {e.code}")
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            if i == retries - 1: raise RuntimeError(f"ML API: {e}")
            time.sleep(2 * (i + 1))

def to_record(it):
    price = it.get("price")
    if not price:
        return None
    return {"id": it["id"], "title": it.get("title", ""), "brand": "", "price": float(price),
            "list_price": float(it.get("original_price") or price),
            "available": (it.get("available_quantity") or 0) > 0, "url": it.get("permalink", "")}

def records(src, pause=0.5):
    token = ml_auth.access_token()
    for q in src["queries"]:
        for page in range(src.get("pages", 4)):
            qs = urllib.parse.urlencode({"q": q, "limit": PAGE, "offset": page * PAGE, "condition": "new"})
            data = _get(f"{API}?{qs}", token)
            results = data.get("results", [])
            for it in results:
                r = to_record(it)
                if r: yield r
            if len(results) < PAGE:
                break
            time.sleep(pause)
