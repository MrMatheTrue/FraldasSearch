"""Coleta via feed de produtos Awin (CSV, opcionalmente .gz/.zip). Rota legítima para lojas que bloqueiam
robôs: o anunciante publica o feed para afiliados aprovados. A URL do feed contém a chave de acesso, então
vive só em variável de ambiente (GitHub Secret) e NUNCA é impressa nem entra em mensagens de erro.

Colunas usadas (escolha-as ao criar o feed em Awin → Ferramentas → Feeds de produtos):
  product_name, search_price (ou store_price), merchant_deep_link, aw_product_id (ou merchant_product_id),
  brand_name, rrp_price, in_stock (ou stock_status), currency, ean.
Formato novo (baseado no Google): id, title, link, price, sale_price, availability, brand, gtin.
"""
import csv, gzip, io, os, re, urllib.request, urllib.error, zipfile
from ml_auth import MissingCredentials
from images import norm_image

UA = "RadarDeFraldas/1.0 (+comparador de precos; feed de afiliado)"
MAX_BYTES = 300 * 1024 * 1024   # teto de segurança do download (descompactado é lido em fluxo)

def _price(v):
    """'29.90', '29,90', '1.299,90', 'R$ 29,90' -> float; vazio/ruim -> None."""
    s = re.sub(r"[^\d.,]", "", str(v or ""))
    if not s:
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        x = float(s)
    except ValueError:
        return None
    return x if x > 0 else None

def _in_stock(row):
    v = (row.get("in_stock") or row.get("stock_status") or row.get("availability") or "").strip().lower()
    if not v:
        return True   # feed sem coluna de estoque: o anunciante só lista o que vende
    return v in {"1", "true", "yes", "sim", "in stock", "in_stock", "instock", "em estoque", "available", "disponivel", "disponível"}

def _open(url):
    if not url.lower().startswith("https://"):
        raise RuntimeError("feed: a URL precisa ser https")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
        with urllib.request.urlopen(req, timeout=120) as r:
            data = r.read(MAX_BYTES + 1)
    except (urllib.error.URLError, TimeoutError) as e:
        code = getattr(e, "code", "")
        raise RuntimeError(f"feed: falha no download ({code or type(e).__name__})") from None  # sem a URL (tem a chave)
    if len(data) > MAX_BYTES:
        raise RuntimeError("feed: arquivo maior que o limite de segurança")
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    elif data[:4] == b"PK\x03\x04":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            data = z.read(z.namelist()[0])
    return data.decode("utf-8-sig", "replace")

def _store_url(row):
    """URL da página do produto NA LOJA (nunca o link de rastreio da Awin: o afiliado é aplicado pelo /go)."""
    for k in ("merchant_deep_link", "link", "product_url", "url"):
        u = row.get(k, "")
        if u.startswith("https://") and "awin1.com" not in u and "zenaps.com" not in u:
            return u
    return ""

def parse(text):
    """Gera registros no formato comum das fontes. Aceita o formato clássico da Awin (product_name, search_price,
    merchant_deep_link...) e o novo, baseado no Google (id, title, link, price, sale_price, availability, brand)."""
    head = text[:4096]
    delim = max([",", ";", "\t", "|"], key=head.count)
    seen = set()
    for row in csv.DictReader(io.StringIO(text), delimiter=delim):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        regular = _price(row.get("price") or row.get("rrp_price"))
        price = _price(row.get("sale_price") or row.get("search_price") or row.get("store_price")) or regular
        cur = (row.get("currency") or "").upper()
        if not cur:                       # Google: "89.90 BRL"; sem moeda explícita, assume BRL
            m = re.search(r"\b([A-Z]{3})\b", row.get("price", ""))
            cur = m.group(1) if m else "BRL"
        title = row.get("product_name") or row.get("title", "")
        url = _store_url(row)
        pid = row.get("aw_product_id") or row.get("merchant_product_id") or row.get("id") or row.get("gtin") or row.get("ean") or url
        if cur != "BRL" or not (price and title and url and pid) or pid in seen:
            continue
        seen.add(pid)
        yield {"id": str(pid), "title": title, "brand": row.get("brand_name") or row.get("brand", ""),
               "price": price, "list_price": max(regular or price, price), "available": _in_stock(row), "url": url,
               "image": norm_image(next((row[k] for k in ("merchant_image_url", "aw_image_url", "large_image", "image_link", "image_url") if row.get(k)), None))}

def records(src):
    url = os.environ.get(src.get("feed_env", ""), "").strip()
    if not url:
        raise MissingCredentials(f"secret {src.get('feed_env')} ausente (crie o feed na Awin e cadastre a URL no GitHub)")
    yield from parse(_open(url))
