"""URL de imagem do produto: só https; VTEX vira miniatura 300x300 (CDN da própria loja). Guardamos só a URL
(data/catalog.json) e o navegador do usuário busca direto na loja; nada é copiado ou hospedado por nós."""
import re

_VTEX = re.compile(r"^(https://[\w.-]+\.vteximg\.com\.br/arquivos/ids/\d+)(/[^?#]+)")

def norm_image(url):
    if not url or not isinstance(url, str):
        return None
    u = url.strip()
    if u.startswith("http://"):
        u = "https://" + u[7:]
    if not u.startswith("https://") or len(u) > 400:
        return None
    m = _VTEX.match(u)
    return f"{m.group(1)}-300-300{m.group(2)}" if m else u.split("#")[0]
