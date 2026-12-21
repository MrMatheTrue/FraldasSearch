"""Extrai marca, linha, tamanho, tipo e unidades de títulos de fraldas."""
import re
from dataclasses import dataclass
from typing import Optional

# (nome canônico, regex). Ordem importa: mais específicos primeiro.
BRANDS = [
    ("Pampers", r"pampers"), ("Huggies", r"huggies"), ("MamyPoko", r"mamy\s*poko"),
    ("Turma da Mônica", r"turma da m[oô]nica"), ("Babysec", r"baby\s*sec"),
    ("Personal", r"personal"), ("Pom Pom", r"pom\s*pom"), ("Johnson's", r"johnson"),
    ("Cremer", r"cremer"), ("Frald Free", r"frald\s*free"),
]
LINES = [
    "Supreme Care", "Confort Sec", "Total Comfort", "Tripla Proteção", "Premium Care",
    "Ultra Sec", "Galinha Pintadinha", "Pants", "Premium",
]
SIZE_WORDS = [  # (regex, tamanho) — mais longos primeiro
    (r"rec[eé]m[\s-]*nascido", "RN"),
    (r"(?:tam(?:anho)?\.?\s*)(xxxg|xxg|xg|rn|p|m|g)\b", None),  # captura grupo 1
    (r"(?<![A-Za-z])(XXXG|XXG|XG|RN|P|M|G)(?![A-Za-z])", None),  # token em maiúsculas
]
UNITS = [
    (r"(\d+)\s*[x×]\s*(\d+)\s*(?:un|und|unid|unidades?|tiras?|fraldas?)?", "mult"),
    (r"(\d+)\s*(?:un|und|unid|unidades?|tiras?|fraldas?)\b", "one"),
    (r"(?:c/|com|contendo|pacote\s+com)\s*(\d+)\b", "one"),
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
        flags = 0 if rx.startswith("(?<!") else re.I
        m = re.search(rx, t, flags)
        if m:
            return fixed or m.group(1).upper()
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

def parse_title(title: str) -> Parsed:
    t = " ".join(title.split())
    brand = next((b for b, rx in BRANDS if re.search(rx, t, re.I)), None)
    line = next((l for l in LINES if l.lower() in t.lower()), None)
    low = t.lower()
    if re.search(r"noturn|night", low):
        kind = "noturna"
    elif re.search(r"cal[cç]a|pants|roupinha", low):
        kind = "calca"
    else:
        kind = "descartavel"
    return Parsed(brand, line, _size(t), kind, _units(t))
