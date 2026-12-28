"""Páginas estáticas indexáveis (SEO): uma por tamanho, infantil e geriátrica, + sitemap.xml e robots.txt.
Sem JavaScript: o Google lê o preço no HTML. Reescritas todo dia pelo build_site.py."""
import html, pathlib, re, shutil, statistics
from urllib.parse import quote

INFANTIL = ["RN", "P", "M", "G", "XG", "XXG", "XXXG"]
GERIATRICA = ["P", "M", "G", "XG"]
TOP = 25
FALLBACK_URL = "https://fraldassearch.mr-matheussantos12.workers.dev"

def base_url(root="."):
    """SITE_URL do wrangler.jsonc (um só lugar para trocar ao ligar domínio próprio)."""
    p = pathlib.Path(root) / "wrangler.jsonc"
    m = re.search(r'"SITE_URL"\s*:\s*"(https://[^"]+)"', p.read_text(encoding="utf-8")) if p.exists() else None
    return (m.group(1) if m else FALLBACK_URL).rstrip("/")

def brl(v, d=2):
    return "R$ " + f"{v:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")

def _date(iso):
    y, m, d = iso.split("-"); return f"{d}/{m}/{y}"

def _slug(kind, sz):
    return f"{'geriatrica' if kind == 'geriatrica' else 'infantil'}-tamanho-{sz.lower()}"

def _groups(deals):
    g = {}
    for d in deals:
        k = "geriatrica" if d["k"] == "geriatrica" else "infantil"
        if d["sz"] in (GERIATRICA if k == "geriatrica" else INFANTIL):
            g.setdefault((k, d["sz"]), []).append(d)
    return g

def _title(k, sz):
    return f"Fralda {'geriátrica' if k == 'geriatrica' else 'infantil'} tamanho {sz}"

def page(k, sz, offers, meta, base, keys):
    offers = sorted(offers, key=lambda d: d["ppu"])
    best = offers[0]; med = statistics.median(d["ppu"] for d in offers)
    name = _title(k, sz); slug = _slug(k, sz); url = f"{base}/fraldas/{slug}/"
    upd = _date(meta["updated"])
    desc = (f"{name}: menor preço hoje {brl(best['ppu'], 3)} por fralda ({best['s']}). "
            f"Compare {len(offers)} ofertas em {len({d['s'] for d in offers})} lojas. Atualizado em {upd}.")
    rows = "".join(
        f'<tr><td>{html.escape(d["s"])}</td><td class="t">{html.escape(d["t"])}</td><td class="n">{d["u"]}</td>'
        f'<td class="n">{brl(d["p"])}</td><td class="n b">{brl(d["ppu"], 3)}</td>'
        f'<td><a class="btn pop sm" href="/go?u={quote(d["url"], safe="")}" rel="sponsored nofollow noopener" target="_blank">Ver na {html.escape(d["s"])}</a></td></tr>'
        for d in offers[:TOP])
    others = "".join(f'<a href="/fraldas/{_slug(kk, s)}/">{html.escape(_title(kk, s))}</a>'
                     for (kk, s) in sorted(keys, key=lambda x: (x[0], (INFANTIL + GERIATRICA).index(x[1]))) if (kk, s) != (k, sz))
    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(name)}: menor preço por fralda hoje | Radar de Fraldas</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{html.escape(name)}: menor preço por fralda hoje"><meta property="og:description" content="{html.escape(desc)}">
<meta property="og:type" content="website"><meta property="og:url" content="{url}"><meta property="og:image" content="{base}/og.png">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/seo.css"></head>
<body><header class="sbar"><div class="wrap"><a class="brand" href="/"><img src="/logo.png" alt="" width="40" height="40"><span>Radar de <b>Fraldas</b></span></a></div></header>
<main class="wrap seo">
<nav class="crumb" aria-label="Você está em"><a href="/">Início</a> › <a href="/fraldas/">Fraldas</a> › {html.escape(name)}</nav>
<h1>{html.escape(name)}: qual o menor preço por fralda?</h1>
<p class="lead">Hoje ({upd}) o menor preço é <b>{brl(best['ppu'], 3)} por fralda</b> na {html.escape(best['s'])}, em pacote de {best['u']} unidades por {brl(best['p'])}. A mediana das {len(offers)} ofertas é {brl(med, 3)} por fralda.</p>
<div class="tw"><table><thead><tr><th>Loja</th><th>Produto</th><th class="n">Un.</th><th class="n">Pacote</th><th class="n">Por fralda</th><th></th></tr></thead><tbody>{rows}</tbody></table></div>
<p class="note">Preços coletados nas lojas e atualizados todo dia; confira o valor final no carrinho. Alguns links são de afiliado: podemos receber uma comissão, sem custo extra para você, e isso não altera preços nem a ordem. <a href="/">Veja todas as ofertas, histórico e alertas de preço</a>.</p>
<h2>Outros tamanhos</h2><p class="others">{others}</p>
</main></body></html>"""

def hub(groups, meta, base):
    items = "".join(
        f'<li><a href="/fraldas/{_slug(k, s)}/">{html.escape(_title(k, s))}</a> <span>a partir de {brl(min(d["ppu"] for d in v), 3)} por fralda</span></li>'
        for (k, s), v in sorted(groups.items(), key=lambda x: (x[0][0], (INFANTIL + GERIATRICA).index(x[0][1]))))
    url = f"{base}/fraldas/"
    desc = f"Preço por fralda de cada tamanho, infantil e geriátrica, nas principais lojas e farmácias. Atualizado em {_date(meta['updated'])}."
    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Preço de fraldas por tamanho: infantil e geriátrica | Radar de Fraldas</title>
<meta name="description" content="{html.escape(desc)}"><link rel="canonical" href="{url}">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="stylesheet" href="/app.css"><link rel="stylesheet" href="/seo.css"></head>
<body><header class="sbar"><div class="wrap"><a class="brand" href="/"><img src="/logo.png" alt="" width="40" height="40"><span>Radar de <b>Fraldas</b></span></a></div></header>
<main class="wrap seo"><nav class="crumb"><a href="/">Início</a> › Fraldas</nav>
<h1>Preço das fraldas por tamanho</h1><p class="lead">Escolha o tamanho e veja onde cada fralda sai mais barata hoje.</p>
<ul class="hubl">{items}</ul></main></body></html>"""

def build(deals, meta, root=".", site="site"):
    """Recria site/fraldas/, sitemap.xml e robots.txt. Retorna a lista de URLs geradas."""
    base = base_url(root); out = pathlib.Path(site)
    groups = _groups(deals)
    shutil.rmtree(out / "fraldas", ignore_errors=True)
    urls = [f"{base}/", f"{base}/fraldas/"]
    (out / "fraldas").mkdir(parents=True, exist_ok=True)
    (out / "fraldas" / "index.html").write_text(hub(groups, meta, base), encoding="utf-8")
    for (k, sz), v in groups.items():
        d = out / "fraldas" / _slug(k, sz); d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(page(k, sz, v, meta, base, list(groups)), encoding="utf-8")
        urls.append(f"{base}/fraldas/{_slug(k, sz)}/")
    lm = meta["updated"]
    (out / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "".join(f"<url><loc>{u}</loc><lastmod>{lm}</lastmod></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
    (out / "robots.txt").write_text(f"User-agent: *\nAllow: /\nDisallow: /go\nDisallow: /api/\n\nSitemap: {base}/sitemap.xml\n", encoding="utf-8")
    return urls
