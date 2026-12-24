import sys, pathlib
ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT / "collector")); sys.path.insert(0, str(ROOT / "normalizer"))
import vtex, collect

def test_vtex_continua_apos_pagina_curta(monkeypatch):
    pages = iter([[{"i": n} for n in range(50)], [{"i": n} for n in range(30)], []])  # 2ª página curta no meio
    monkeypatch.setattr(vtex, "_get", lambda url, retries=3: next(pages))
    monkeypatch.setattr(vtex.time, "sleep", lambda s: None)
    assert len(list(vtex.fetch("https://x", max_items=500))) == 80

def test_retry_mantem_a_maior_coleta(monkeypatch):
    results = iter([["r"] * 40, ["r"] * 95, ["r"] * 60])
    monkeypatch.setattr(collect, "collect_source", lambda *a: next(results))
    monkeypatch.setattr(collect.time, "sleep", lambda s: None)
    cfg = {"include_title": "", "exclude_title": ""}
    rows = collect.collect_with_retry({"store": "L"}, cfg, "2026-01-02", {"L": 100})
    assert len(rows) == 95          # parou ao atingir >=85% do dia anterior

def test_retry_nao_repete_sem_historico(monkeypatch):
    calls = []
    monkeypatch.setattr(collect, "collect_source", lambda *a: calls.append(1) or ["r"] * 10)
    assert len(collect.collect_with_retry({"store": "L"}, {"include_title": "", "exclude_title": ""}, "d", {})) == 10
    assert len(calls) == 1


def test_keep_title_infantil_e_geriatrica():
    import json
    cfg = json.load(open(collect.ROOT / "collector/sources.json", encoding="utf-8"))
    ok = ["Fralda Pampers Confort Sec G 80un", "Fralda Geriátrica Bigfral G 7 Unidades",
          "Roupa Íntima Descartável Tena Pants G 9 Unidades", "Fralda Descartável Bigfral Adulto Unissex M 7un"]
    no = ["Lençol Descartável Geriátrico 10 un", "Absorvente Geriátrico Tena", "Lenço Umedecido Huggies",
          "Fralda Unissex Infantil Genérica G 20un", "Creme para assaduras", "Protetor de colchão geriátrico"]
    assert all(collect.keep_title(t, cfg) for t in ok)
    assert not any(collect.keep_title(t, cfg) for t in no)


# ---- feed Awin ----
import pytest, gzip as _gz
import awin_feed
from ml_auth import MissingCredentials

FEED = (
    "aw_product_id,product_name,search_price,rrp_price,merchant_deep_link,brand_name,in_stock,currency\n"
    "1,Fralda Pampers Confort Sec G 80un,89.90,109.90,https://loja.com.br/p/1,Pampers,1,BRL\n"
    "2,Fralda Geriátrica Bigfral G 7 Unidades,\"1.299,90\",,https://loja.com.br/p/2,Bigfral,0,BRL\n"
    "3,Shampoo Bebê,15.00,,https://loja.com.br/p/3,X,1,BRL\n"
    "4,Fralda em dólar,10.00,,https://loja.com.br/p/4,X,1,USD\n"
    "5,Fralda sem link,10.00,,http://inseguro/p/5,X,1,BRL\n"
    "1,Fralda duplicada,1.00,,https://loja.com.br/p/1,X,1,BRL\n"
)

def test_feed_parse_preco_estoque_moeda_e_duplicados():
    r = list(awin_feed.parse(FEED))
    assert [x["id"] for x in r] == ["1", "2", "3"]          # USD, http e duplicado fora
    assert r[0]["price"] == 89.90 and r[0]["list_price"] == 109.90 and r[0]["available"] is True
    assert r[1]["price"] == 1299.90 and r[1]["list_price"] == 1299.90 and r[1]["available"] is False

def test_feed_collect_source_filtra_titulos(monkeypatch):
    import json
    cfg = json.load(open(collect.ROOT / "collector/sources.json", encoding="utf-8"))
    monkeypatch.setenv("AWIN_FEED_T", "https://feed.exemplo/x?key=SEGREDO")
    monkeypatch.setattr(awin_feed, "_open", lambda url: FEED)
    rows = collect.collect_source({"store": "Loja", "type": "awin", "feed_env": "AWIN_FEED_T"}, cfg, "2026-01-02")
    assert [r[3] for r in rows] == ["Fralda Pampers Confort Sec G 80un", "Fralda Geriátrica Bigfral G 7 Unidades"]
    assert rows[1][7] == "geriatrica" and rows[0][9] == "89.90"

def test_feed_sem_secret_e_pulado(monkeypatch):
    monkeypatch.delenv("AWIN_FEED_T", raising=False)
    with pytest.raises(MissingCredentials):
        list(awin_feed.records({"feed_env": "AWIN_FEED_T"}))

def test_feed_descompacta_gzip_e_nao_vaza_url(monkeypatch):
    class R:
        def __init__(s, b): s.b = b
        def read(s, n=-1): return s.b
        def __enter__(s): return s
        def __exit__(s, *a): pass
    monkeypatch.setattr(awin_feed.urllib.request, "urlopen", lambda req, timeout=0: R(_gz.compress(FEED.encode())))
    assert "Pampers" in awin_feed._open("https://feed.exemplo/x?key=SEGREDO")
    def boom(req, timeout=0): raise awin_feed.urllib.error.URLError("falhou https://feed.exemplo/x?key=SEGREDO")
    monkeypatch.setattr(awin_feed.urllib.request, "urlopen", boom)
    with pytest.raises(RuntimeError) as e:
        awin_feed._open("https://feed.exemplo/x?key=SEGREDO")
    assert "SEGREDO" not in str(e.value) and "SEGREDO" not in repr(e.value.__cause__)
    with pytest.raises(RuntimeError):
        awin_feed._open("http://feed.exemplo/x")


GOOGLE = (
    "id,title,link,price,sale_price,availability,brand,gtin\n"
    "a1,Fralda Huggies Tripla Proteção G 64un,https://www.awin1.com/pclick.php?p=1,\"119,90 BRL\",\"99,90 BRL\",in stock,Huggies,789\n"
    "a2,Fralda Tena Pants M 8un,https://loja.com.br/tena,\"59.90 BRL\",,out of stock,Tena,790\n"
    "a3,Fralda Turma da Mônica P 30un,https://loja.com.br/tm,\"39.90 USD\",,in stock,Mônica,791\n"
)

def test_feed_formato_google_ignora_link_de_rastreio_e_usa_sale_price():
    r = list(awin_feed.parse(GOOGLE))
    assert [x["id"] for x in r] == ["a2"]      # a1: só tem link de rastreio Awin; a3: USD
    assert r[0]["price"] == 59.90 and r[0]["available"] is False and r[0]["url"] == "https://loja.com.br/tena"
    ok = list(awin_feed.parse(GOOGLE.replace("https://www.awin1.com/pclick.php?p=1", "https://loja.com.br/h")))[0]
    assert ok["price"] == 99.90 and ok["list_price"] == 119.90 and ok["available"] is True


# ---- frete por estado ----
import shipping

def test_dias_texto():
    assert shipping.days_text("7bd") == "7 dias úteis" and shipping.days_text("1bd") == "1 dia útil"
    assert shipping.days_text("2d") == "2 dias" and shipping.days_text("60m") == "no mesmo dia" and shipping.days_text("x") is None

def test_probe_acha_minimo_de_frete_gratis(monkeypatch):
    monkeypatch.setattr(shipping.time, "sleep", lambda s: None)
    def sim(base, item, seller, cep, qty):          # frete R$ 10 até 4 un.; grátis a partir de 5 un. (R$ 150 com preço 30)
        return [(0.0 if qty >= 5 else 10.0, "5bd"), (35.0, "2bd")]
    r = shipping.probe_uf("https://x", ("1", "1", 30.0), "SP", sim)
    assert r == {"base": 10.0, "days": "5 dias úteis", "free_min": 150.0, "tested_to": 150.0}

def test_probe_sem_gratis_e_sem_entrega(monkeypatch):
    monkeypatch.setattr(shipping.time, "sleep", lambda s: None)
    r = shipping.probe_uf("https://x", ("1", "1", 30.0), "SP", lambda *a: [(12.5, "3d")])
    assert r["free_min"] is None and r["base"] == 12.5 and "partial" not in r and shipping.CAP - 60 <= r["tested_to"] <= shipping.CAP
    assert shipping.probe_uf("https://x", ("1", "1", 30.0), "AC", lambda *a: []) is None

def test_probe_tenta_proximo_cep(monkeypatch):
    monkeypatch.setattr(shipping.time, "sleep", lambda s: None)
    usados = []
    def sim(base, item, seller, cep, qty):
        usados.append(cep); return [(5.0, "2bd")] if cep == shipping.UF_CEPS["SP"][1] else []
    assert shipping.probe_uf("https://x", ("1", "1", 30.0), "SP", sim)["base"] == 5.0
    assert usados[:2] == shipping.UF_CEPS["SP"][:2]

def test_run_desiste_da_loja_que_nao_expoe_frete(monkeypatch):
    monkeypatch.setattr(shipping.time, "sleep", lambda s: None)
    monkeypatch.setattr(shipping, "reference_sku", lambda base: ("1", "1", 30.0))
    out = shipping.run([("Loja", "https://x")], sim=lambda *a: [], prev={"Loja": {"antigo": 1}})
    assert out == {"Loja": {"antigo": 1}}              # mantém o dia anterior em vez de apagar

def test_probe_marca_parcial_quando_a_loja_limita(monkeypatch):
    monkeypatch.setattr(shipping.time, "sleep", lambda s: None)
    n = []
    def sim(base, item, seller, cep, qty):
        n.append(qty)
        if qty >= 3: raise shipping.urllib.error.URLError("429")
        return [(9.0, "4bd")]
    r = shipping.probe_uf("https://x", ("1", "1", 30.0), "SP", sim)
    assert r["partial"] is True and r["free_min"] is None

def test_probe_registra_retirada_gratis(monkeypatch):
    monkeypatch.setattr(shipping.time, "sleep", lambda s: None)
    o = shipping.Opts([(9.0, "4bd")]); o.pickup = True
    assert shipping.probe_uf("https://x", ("1", "1", 30.0), "SP", lambda *a: o)["pickup"] is True


def test_norm_image():
    from images import norm_image
    assert norm_image("https://paguemenos.vteximg.com.br/arquivos/ids/1178054/a_1.jpg?v=1") == "https://paguemenos.vteximg.com.br/arquivos/ids/1178054-300-300/a_1.jpg"
    assert norm_image("http://http2.mlstatic.com/D_1-I.jpg") == "https://http2.mlstatic.com/D_1-I.jpg"
    assert norm_image("javascript:alert(1)") is None and norm_image(None) is None and norm_image("data:image/png;base64,AA") is None


def test_merge_uf_nao_perde_dado():
    from shipping import merge_uf
    full = {"base": 10.0, "days": "7 dias úteis", "free_min": None, "tested_to": 400}
    part = {"base": 11.0, "partial": True}
    assert merge_uf({"SP": None}, {"SP": full})["SP"] == full           # sem resposta: mantém
    assert merge_uf({"SP": part}, {"SP": full})["SP"] == full           # parcial não troca completo
    assert merge_uf({"SP": full}, {"SP": part})["SP"] == full           # completo novo vence
    assert merge_uf({"SP": part}, {"SP": None})["SP"] == part           # parcial é melhor que nada
    assert merge_uf({"RJ": None}, {}) == {"RJ": None}


def test_frete_respeita_orcamento_de_tempo(monkeypatch):
    import datetime, shipping
    monkeypatch.setattr(shipping, "reference_sku", lambda base: ("1", "1", 30.0))
    ticks = iter(range(0, 10000, 10))                  # cada leitura do relógio avança 10 s
    calls = []
    def fake_probe(base, sku, uf, sim):
        calls.append(uf); return {"base": 9.9, "days": "5 dias úteis", "free_min": None, "tested_to": 400}
    monkeypatch.setattr(shipping, "probe_uf", fake_probe)
    out = shipping.run([("L", "https://x")], prev={}, budget=100, clock=lambda: next(ticks), today=datetime.date(2026, 12, 23))
    assert 0 < len(calls) < 27                          # parou por tempo
    assert calls[0] == list(shipping.UF_CEPS)[datetime.date(2026, 12, 23).toordinal() % 27]   # rodízio diário
    assert set(out["L"]["uf"]) == set(calls)


def test_vtex_tenta_de_novo_em_500(monkeypatch):
    import io, urllib.error, urllib.request, vtex
    monkeypatch.setattr(vtex.time, "sleep", lambda s: None)
    n = {"c": 0}
    def fake(req, timeout=0):
        n["c"] += 1
        if n["c"] < 5: raise urllib.error.HTTPError("u", 500, "err", {}, io.BytesIO(b""))
        return io.BytesIO(b"[]")
    monkeypatch.setattr(urllib.request, "urlopen", fake)
    assert vtex._get("https://x/api") == [] and n["c"] == 5       # 4 falhas e sucesso na 5ª
    n["c"] = -99
    import pytest
    with pytest.raises(RuntimeError): vtex._get("https://x/api")
