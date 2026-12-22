"""Uso médio: trocas por dia por tamanho. Fonte única da estimativa "quanto dura" (vai para deals.json -> meta.uso).
Duração em dias = fraldas do pacote ÷ trocas por dia. É uma média: varia de criança para criança.

Base: faixas habituais de pediatria por idade (recém-nascido 8–12/dia; 1–3 meses 8–10; 3–6 meses 6–8;
6–12 meses 5–7; 1–2 anos 4–6; 2+ anos 4–5) associadas ao peso de cada tamanho (ver DEFAULT_KG em parse.py).
XG = 5/dia é o mesmo critério usado por varejistas (ex.: 86 fraldas ≈ 17 dias).
Para melhorar: ajustar os valores abaixo (um só lugar) ou, no futuro, usar idade/peso exatos informados pelo usuário.
"""
TROCAS = {
    "infantil": {"RN": 10, "P": 8, "M": 7, "G": 6, "XG": 5, "XXG": 5, "XXXG": 4,
                 "noturna": 1},          # fralda noturna: 1 por noite
    "adulto": {"*": 4},                  # incontinência moderada: ~3 de dia + 1 à noite; varia muito de pessoa para pessoa
}
