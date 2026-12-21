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
