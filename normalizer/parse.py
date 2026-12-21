"""Extrai marca, linha, tamanho, tipo e unidades de títulos de fraldas."""
import re
from dataclasses import dataclass
from typing import Optional

# (nome canônico, regex). Ordem importa: mais específicos primeiro.
BRANDS = [
    ("Tena", r"\btena\b"), ("Plenitud", r"plenitud"), ("Bigfral", r"bigfral"), ("Confort Master", r"confort master"),
    ("Qualifral", r"qualifral"), ("Higifral", r"higifral"), ("Gerialife", r"gerialife"),
    ("Pampers", r"pampers"), ("Huggies", r"huggies"), ("MamyPoko", r"mamy\s*poko"),
    ("Turma da Mônica", r"turma da m[oô]nica"), ("Babysec", r"baby\s*sec"),
    ("Personal", r"personal"), ("Pom Pom", r"pom\s*pom"), ("Johnson's", r"johnson"),
    ("Cremer", r"cremer"), ("Frald Free", r"frald\s*free"),
]
LINES = [
    "Supreme Care", "Confort Sec", "Total Comfort", "Tripla Proteção", "Premium Care",
    "Ultra Sec", "Galinha Pintadinha", "Pants", "Premium",
]
# Fralda geriátrica/adulto: tipo próprio ("geriatrica") — grupos de comparação (tamanho+tipo) nunca se misturam com as infantis.
ADULT_RX = re.compile(r"geri[aá]tric|\badult[oa]s?\b|incontin|\btena\b|plenitud|bigfral|higifral|qualifral|gerialife|confort master|roupa [ií]ntima", re.I)
SIZE_ALIAS = {"EG": "XG", "EXG": "XG", "EEG": "XXG"}  # extra grande (EG) = XG
SIZE_WORDS = [  # (regex, tamanho) — mais longos primeiro
    (r"prematur[oa]", "PRE"),
    (r"rec[eé]m[\s-]*nascido|\brn\b", "RN"),
    (r"(?:tam(?:anho)?\.?\s*)(xxxg|xxg|xg|eeg|exg|eg|rn|p|m|g)\b", None),  # captura grupo 1
    (r"(?<!\w)(XXXG|XXG|XG|EEG|EXG|EG|RN|P|M|G)(?!\w)", None),  # token em maiúsculas
]
UNITS = [
    (r"(\d+)\s*[x×]\s*(\d+)\s*(?:un|und|unid|unidades?|tiras?|fraldas?)?", "mult"),
    (r"(\d+)\s*(?:un|und|unid|unidades?|tiras?|fraldas?)\b", "one"),
    (r"(?:c/|com|contendo|pacote\s+com)\s*(\d+)\b", "one"),
    (r"\b[A-Z]{1,3}/(\d{2,3})\b", "one"),  # "M/68"
]

@dataclass
class Parsed:
    brand: Optional[str]
    line: Optional[str]
    size: Optional[str]
    kind: str
    units: Optional[int]

def _size(t: str) -> Optional[str]:
    for rx, fixed in SIZE_WORDS:
        flags = 0 if rx.startswith("(?<!") else re.I  # token em maiúsculas é case-sensitive
        m = re.search(rx, t, flags)
        if m:
            val = fixed or m.group(1).upper()
            return SIZE_ALIAS.get(val, val)
    return None

def _units(t: str) -> Optional[int]:
    for rx, mode in UNITS:
        m = re.search(rx, t, re.I)
        if not m:
            continue
        n = int(m.group(1)) * int(m.group(2)) if mode == "mult" else int(m.group(1))
        if 1 <= n <= 1000:
            return n
    return None

KIT = re.compile(r"\bkit\b|\bcombo\b|\d+\s*pacotes?\b", re.I)
TOTAL_WORD = r"(?:unidades?|und|unid|uni|un|tiras?)\b"

def _kit_units(t: str) -> Optional[int]:
    """Em kits o total costuma vir como 'N Tiras/Unidades' (maior número) ou 'K pacotes ... M un cada'."""
    m = re.search(r"(\d+)\s*pacotes?\b.*?(\d+)\s*" + TOTAL_WORD + r"\s*cada", t, re.I)
    if m:
        n = int(m.group(1)) * int(m.group(2))
        return n if 1 <= n <= 2000 else None
    nums = [int(x) for x in re.findall(r"(\d+)\s*" + TOTAL_WORD, t, re.I)]
    nums = [n for n in nums if 1 <= n <= 2000]
    if nums:
        return max(nums)
    return _units(t) if re.search(r"\d+\s*[x×]\s*\d+", t) else None  # "2x20=40"

def parse_title(title: str) -> Parsed:
    t = " ".join(title.split())
    brand = next((b for b, rx in BRANDS if re.search(rx, t, re.I)), None)
    line = next((l for l in LINES if l.lower() in t.lower()), None)
    low = t.lower()
    if ADULT_RX.search(t):
        kind = "geriatrica"
    elif re.search(r"noturn|night", low):
        kind = "noturna"
    elif re.search(r"cal[cç]a|pants|roupinha", low):
        kind = "calca"
    else:
        kind = "descartavel"
    units = _kit_units(t) if KIT.search(t) else _units(t)
    return Parsed(brand, line, _size(t), kind, units)


# ---- faixa de peso (kg) ----
_N = r"(\d{1,3}(?:[.,]\d)?)"
W_RANGE = re.compile(_N + r"\s*(?:–|-|—|a|à|ate|até)\s*" + _N + r"\s*kg\b", re.I)
W_UP_TO = re.compile(r"\bat[ée]\s*" + _N + r"\s*kg\b", re.I)
W_OVER = re.compile(r"\bacima\s*de\s*" + _N + r"\s*kg\b", re.I)

# Média por tamanho quando o título não informa o peso (marcas variam ±1 kg; coluna "estimado" no site).
# Infantil: medianas das faixas lidas nos títulos reais (Pampers, Huggies, Babysec, Personal…).
# Geriátrica: faixas da Tena (M 40–70, G 70–90, EG >90); outras marcas usam principalmente a cintura.
DEFAULT_KG = {
    (False, "RN"): (0, 4.5), (False, "P"): (4, 8), (False, "M"): (5.5, 10), (False, "G"): (8.5, 13),
    (False, "XG"): (11.5, 15), (False, "XXG"): (14, 18), (False, "XXXG"): (17, 25),
    (True, "P"): (0, 40), (True, "M"): (40, 70), (True, "G"): (70, 90), (True, "XG"): (90, None),
}

def _f(s: str) -> float:
    return float(s.replace(",", "."))

def parse_weight(title: str, adult: bool = False):
    """(kg_min, kg_max|None, estimado) a partir do título; sem peso no título, usa a média do tamanho."""
    lo = hi = None
    m = W_RANGE.search(title)
    if m:
        lo, hi = _f(m.group(1)), _f(m.group(2))
    elif (m := W_UP_TO.search(title)):
        lo, hi = 0.0, _f(m.group(1))
    elif (m := W_OVER.search(title)):
        lo, hi = _f(m.group(1)), None
    if lo is not None and (hi is None or lo < hi):
        top = hi if hi is not None else lo
        if (adult and top >= 30) or (not adult and top <= 40):   # descarta leitura implausível (ex.: peso do pacote)
            return lo, hi, False
    d = DEFAULT_KG.get((adult, _size(title) or ""))
    return (d[0], d[1], True) if d else None
