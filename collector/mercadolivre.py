"""Busca de fraldas na API oficial do Mercado Livre (MLB). Requer ml_auth (OAuth)."""
import json, time, urllib.parse, urllib.request, urllib.error
import ml_auth
from images import norm_image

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
            if e.code == 400:
                raise ValueError("HTTP 400")   # parâmetro recusado: o chamador tenta sem o filtro
            if i == retries - 1: raise RuntimeError(f"ML API HTTP {e.code}")
        except (urllib.error.URLError, TimeoutError, ValueError) as e:
            if i == retries - 1: raise RuntimeError(f"ML API: {e}")
            time.sleep(2 * (i + 1))

def _available(q):
    """available_quantity público é REFERENCIAL: pode vir número (1, 50, 100…) ou faixa 'RANGO_1_50'."""
    if isinstance(q, (int, float)):
        return q > 0
    if isinstance(q, str):
        return bool(q) and not q.upper().startswith(("RANGO_0", "0"))
    return False

def to_record(it):
    price = it.get("price")
    if not price or it.get("condition") == "used":
        return None
    return {"id": it["id"], "title": it.get("title", ""), "brand": "", "price": float(price),
            "list_price": float(it.get("original_price") or price),
            "available": _available(it.get("available_quantity")), "url": it.get("permalink", ""),
            "image": norm_image(it.get("thumbnail"))}

def records(src, pause=0.5):
    token = ml_auth.access_token()
    for q in src["queries"]:
        for page in range(src.get("pages", 4)):
            params = {"q": q, "limit": PAGE, "offset": page * PAGE, "condition": "new"}
            try:
                data = _get(f"{API}?{urllib.parse.urlencode(params)}", token)
            except ValueError:                # filtro condition recusado: tenta sem (usados saem em to_record)
                params.pop("condition")
                data = _get(f"{API}?{urllib.parse.urlencode(params)}", token)
            results = data.get("results", [])
            for it in results:
                r = to_record(it)
                if r: yield r
            if len(results) < PAGE:
                break
            time.sleep(pause)
