import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from analyze import signal, period_key

def obs(ppus): return [(f"2026-01-{i+1:02d}", p * 10, p) for i, p in enumerate(ppus)]

def test_coletando():  assert signal(obs([1, 1, 1]))[0] == "COLETANDO"
def test_compre():     assert signal(obs([1.5]*10 + [1.0]))[0] == "COMPRE"
def test_espere():     assert signal(obs([1.0]*10 + [1.3]))[0] == "ESPERE"
def test_bom():        assert signal(obs([1.0, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 1.45]))[0] == "BOM"
def test_neutro():     assert signal(obs([1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.35]))[0] == "NEUTRO"
def test_periods():
    assert period_key("2026-12-21", "weekly") == "2026-W52"
    assert period_key("2026-12-21", "monthly") == "2026-12"
