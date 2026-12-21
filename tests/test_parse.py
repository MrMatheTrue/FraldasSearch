import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "normalizer"))
from parse import parse_title
import pytest

@pytest.mark.parametrize("title,exp", [
    ("Pampers Confort Sec G 80un", ("Pampers", "G", "descartavel", 80)),
    ("Fralda Huggies Supreme Care XG com 68 unidades", ("Huggies", "XG", "descartavel", 68)),
    ("Fralda Pampers Pants Premium Care Tamanho M 2x40 un", ("Pampers", "M", "calca", 80)),
    ("MamyPoko Recém-Nascido c/ 38", ("MamyPoko", "RN", "descartavel", 38)),
    ("Fralda Noturna Huggies XXG 24 tiras", ("Huggies", "XXG", "noturna", 24)),
    ("Fralda Genérica Pacote 9 a 13kg", (None, None, "descartavel", None)),
])
def test_parse(title, exp):
    p = parse_title(title)
    assert (p.brand, p.size, p.kind, p.units) == exp
