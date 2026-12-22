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


# ---- peso (kg) ----
from parse import parse_weight

def test_peso_do_titulo_tem_prioridade():
    assert parse_weight("Fralda Pampers M (6–10 kg) 90 Unidades") == (6.0, 10.0, False)
    assert parse_weight("Fralda Babysec M (5–9,5 kg) 30 Unidades") == (5.0, 9.5, False)
    assert parse_weight("Fralda Basic+ Care G 16un 9 a 12kg") == (9.0, 12.0, False)
    assert parse_weight("Fralda Basic Care P 20un Até 5kg") == (0.0, 5.0, False)
    assert parse_weight("Fralda Babysec XXG (acima de 18 kg) 28 Unidades") == (18.0, None, False)

def test_peso_estimado_pela_media_do_tamanho():
    assert parse_weight("Fralda Pampers Confort Sec G 80un") == (8.5, 13, True)
    assert parse_weight("Fralda Geriátrica Bigfral M 8 Unidades", adult=True) == (40, 70, True)
    assert parse_weight("Fralda Sem Tamanho Nenhum") is None

def test_peso_implausivel_e_ignorado():
    # 10 kg de pacote não é faixa de bebê adulto; "2 a 3 kg" em geriátrica também não
    assert parse_weight("Fralda Geriátrica Plenitud G 2 a 3 kg 8un", adult=True)[2] is True
    assert parse_weight("Fralda Kit 30 a 60 kg G", adult=False)[2] is True


# ---- uso (trocas por dia) ----
from usage import TROCAS

def test_trocas_cobrem_todos_os_tamanhos_e_diminuem_com_a_idade():
    inf = TROCAS["infantil"]
    ordem = ["RN", "P", "M", "G", "XG", "XXG", "XXXG"]
    assert all(z in inf for z in ordem)
    assert all(inf[a] >= inf[b] for a, b in zip(ordem, ordem[1:]))      # bebê maior usa menos fraldas por dia
    assert inf["noturna"] == 1 and TROCAS["adulto"]["*"] >= 1
    assert 86 / inf["XG"] == 17.2                                      # exemplo da Pague Menos: ~17 dias
