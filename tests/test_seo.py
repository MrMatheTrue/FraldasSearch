import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
import seo

def deal(s, t, sz, k, u, p, url):
    return {"s": s, "t": t, "sz": sz, "k": k, "u": u, "p": p, "ppu": round(p / u, 3), "url": url}

def test_build(tmp_path):
    (tmp_path / "wrangler.jsonc").write_text('{"vars":{"SITE_URL":"https://exemplo.com.br/"}}')
    deals = [deal("Loja A", 'Fralda <b>"M"</b> & Cia', "M", "descartavel", 50, 40.0, "https://a.com/p?x=1&y=2"),
             deal("Loja B", "Fralda M calça", "M", "calca", 40, 24.0, "https://b.com/p"),
             deal("Loja A", "Geriátrica G", "G", "geriatrica", 8, 20.0, "https://a.com/g")]
    meta = {"updated": "2026-12-28"}
    urls = seo.build(deals, meta, root=str(tmp_path), site=str(tmp_path / "site"))
    assert "https://exemplo.com.br/fraldas/infantil-tamanho-m/" in urls and len(urls) == 4
    h = (tmp_path / "site/fraldas/infantil-tamanho-m/index.html").read_text()
    assert "&lt;b&gt;" in h and "<b>\"M\"" not in h                       # título escapado
    assert "R$ 0,600 por fralda" in h and "28/12/2026" in h               # menor ppu: Loja B (24/40)
    assert h.index("Loja B") < h.index("Loja A")                          # ordenado por preço/un.
    assert "/go?u=https%3A%2F%2Fa.com%2Fp%3Fx%3D1%26y%3D2" in h and 'rel="sponsored nofollow noopener"' in h
    assert '<link rel="canonical" href="https://exemplo.com.br/fraldas/infantil-tamanho-m/">' in h
    assert "<script" not in h.lower()
    assert "Disallow: /go" in (tmp_path / "site/robots.txt").read_text()
    assert "<loc>https://exemplo.com.br/fraldas/geriatrica-tamanho-g/</loc>" in (tmp_path / "site/sitemap.xml").read_text()

def test_rebuild_removes_stale(tmp_path):
    (tmp_path / "wrangler.jsonc").write_text("{}")
    d1 = [deal("A", "x", "M", "descartavel", 10, 10.0, "https://a.com/1")]
    seo.build(d1, {"updated": "2026-12-28"}, root=str(tmp_path), site=str(tmp_path / "site"))
    seo.build([deal("A", "x", "G", "descartavel", 10, 10.0, "https://a.com/1")], {"updated": "2026-12-29"}, root=str(tmp_path), site=str(tmp_path / "site"))
    assert not (tmp_path / "site/fraldas/infantil-tamanho-m").exists()
