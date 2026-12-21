import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "tools"))
from check_store import extract_product

def page(ld): return f'<html><script type="application/ld+json">{ld}</script></html>'

def test_simple_offer():
    ld = '{"@type":"Product","name":"Pampers G 80un","offers":{"@type":"Offer","price":"89.90","priceCurrency":"BRL"}}'
    assert extract_product(page(ld)) == ("Pampers G 80un", "89.90", "BRL")

def test_graph_and_offer_list():
    ld = '{"@graph":[{"@type":"WebSite"},{"@type":["Product"],"name":"X","offers":[{"lowPrice":50,"priceCurrency":"BRL"}]}]}'
    assert extract_product(page(ld)) == ("X", 50, "BRL")

def test_none_when_missing_or_invalid():
    assert extract_product(page('{"@type":"Product","name":"X"}')) is None
    assert extract_product(page('{quebrado')) is None
