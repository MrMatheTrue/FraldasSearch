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
    ("Fralda Pampers Primeiros Dias Rn 36 Unidades", ("Pampers", "RN", "descartavel", 36)),
    ("Fralda Dauf Noturna EG 24 Unidades", (None, "XG", "noturna", 24)),
    ("Fralda Pampers Swaddlers Prematuro 27 Unidades", ("Pampers", "PRE", "descartavel", 27)),
    ("Fralda Mamypoko Calca Dia/Noite Hiper M/68", ("MamyPoko", "M", "calca", 68)),
    ("Fralda Descartável Turma da Mônica Baby Mega P 62 Unidades", ("Turma da Mônica", "P", "descartavel", 62)),
    ("Fralda Huggies Máxima Proteção G 48un", ("Huggies", "G", "descartavel", 48)),
    ("Kit 10 Fralda Descartável Pampers Supersec Pacotão G - 260 Tiras", ("Pampers", "G", "descartavel", 260)),
    ("Kit Fralda Pampers Pants Premium Care XXG 2 Pacotes Com 60 Uni Cada", ("Pampers", "XXG", "calca", 120)),
    ("Kit com 3 Fraldas Pampers Supersec Pacotão Econômico G - 78 Tiras", ("Pampers", "G", "descartavel", 78)),
    ("Kit 2x20=40 Fraldas pampers supersec Tamanho (P)", ("Pampers", "P", "descartavel", 40)),
    ("Kit Troca Fraldas Amorável", (None, None, "descartavel", None)),
    ("Fralda Genérica Pacote 9 a 13kg", (None, None, "descartavel", None)),
    # geriátrica / adulto: tipo próprio
    ("Fralda Geriátrica Confort Master M 8 Unidades", ("Confort Master", "M", "geriatrica", 8)),
    ("Fralda Descartável Bigfral Adulto Clássica Unissex G 7un", ("Bigfral", "G", "geriatrica", 7)),
    ("Fralda Geriátrica Qualifral Regular EG Alta Absorção Unissex 7 Unidades", ("Qualifral", "XG", "geriatrica", 7)),
    ("Roupa Íntima Descartável Tena Pants Confort Incontinência Moderada G 9 Unidades", ("Tena", "G", "geriatrica", 9)),
    ("Fralda Geriátrica Higifral Confort P 10 Unidades", ("Higifral", "P", "geriatrica", 10)),
])
def test_parse(title, exp):
    p = parse_title(title)
    assert (p.brand, p.size, p.kind, p.units) == exp
