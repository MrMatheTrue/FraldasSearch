"""Coleta via feed de produtos Awin (CSV, opcionalmente .gz/.zip). Rota legítima para lojas que bloqueiam
robôs: o anunciante publica o feed para afiliados aprovados. A URL do feed contém a chave de acesso, então
vive só em variável de ambiente (GitHub Secret) e NUNCA é impressa nem entra em mensagens de erro.

Colunas usadas (escolha-as ao criar o feed em Awin → Ferramentas → Feeds de produtos):
  product_name, search_price (ou store_price), merchant_deep_link, aw_product_id (ou merchant_product_id),
  brand_name, rrp_price, in_stock (ou stock_status), currency, ean.
"""
import csv, gzip, io, os, re, urllib.request, urllib.error, zipfile
from ml_auth import MissingCredentials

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
    v = (row.get("in_stock") or row.get("stock_status") or "").strip().lower()
    if not v:
        return True   # feed sem coluna de estoque: o anunciante só lista o que vende
    return v in {"1", "true", "yes", "sim", "in stock", "in_stock", "instock", "available", "disponivel", "disponível"}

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

def parse(text):
    """Gera registros no formato comum das fontes a partir do texto CSV do feed."""
    head = text[:4096]
    delim = max([",", ";", "\t", "|"], key=head.count)
    seen = set()
    for row in csv.DictReader(io.StringIO(text), delimiter=delim):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
        cur = row.get("currency", "BRL").upper() or "BRL"
        price = _price(row.get("search_price") or row.get("store_price"))
        url = row.get("merchant_deep_link") or ""
        title = row.get("product_name", "")
        pid = row.get("aw_product_id") or row.get("merchant_product_id") or row.get("ean") or url
        if cur != "BRL" or not (price and title and url.startswith("https://") and pid) or pid in seen:
            continue
        seen.add(pid)
        yield {"id": str(pid), "title": title, "brand": row.get("brand_name", ""),
               "price": price, "list_price": _price(row.get("rrp_price")) or price,
               "available": _in_stock(row), "url": url}

def records(src):
    url = os.environ.get(src.get("feed_env", ""), "").strip()
    if not url:
        raise MissingCredentials(f"secret {src.get('feed_env')} ausente (crie o feed na Awin e cadastre a URL no GitHub)")
    yield from parse(_open(url))
