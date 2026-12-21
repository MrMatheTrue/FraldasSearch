# FraldasSearch

Histórico diário de preços de fraldas no Brasil, com preço por unidade, comparativo semanal/mensal e sinal de "bom momento de comprar".

## Pipeline principal (diário, agendado no Claude)
`scripts/daily.sh` → `collector/collect.py` (busca nas lojas, normaliza) → `data/prices/AAAA-MM-DD.csv.gz` (histórico, 1 arquivo/dia, versionado no git) → `analyze.py` → `reports/`.

| Saída | Conteúdo |
|---|---|
| `reports/latest.md` | Melhor R$/unidade por tamanho/tipo, oportunidades de compra, qualidade dos dados |
| `reports/lowest.csv` | Por produto: preço hoje, **menor preço histórico e a data**, sinal |
| `reports/weekly.csv`, `monthly.csv` | Mín./média de preço e R$/un por semana e por mês |

Sinal (precisa de ≥7 dias): **COMPRE** ≈ mínimo dos últimos 90 dias · **BOM** 1º quartil · **ESPERE** ≥10% acima da mediana · NEUTRO.
Manual: `bash scripts/daily.sh` (ou `python3 collector/collect.py && python3 analyze.py`). Testes: `python3 -m pytest tests`.
Site público (Cloudflare Pages): `docs/DEPLOY.md` · afiliados: `docs/AFILIADOS.md` · Lojas e APIs: `docs/APIS.md`. Parser de títulos: `normalizer/parse.py` (marcas/linhas em `BRANDS`/`LINES`).

---
## Trilha opcional: PriceBuddy + Postgres (UI e rastreio por URL)
Coleta: [PriceBuddy](https://github.com/jez500/pricebuddy) · Catálogo: PostgreSQL · Normalização: `normalizer/`.

## Subir (ordem)
1. `cp .env.example .env` e troque as senhas.
2. `docker compose up -d` → PriceBuddy em http://localhost:8080 (login = `PB_ADMIN_EMAIL`).
3. No PriceBuddy, cadastre 3–5 lojas (seletores CSS de título e preço) e os produtos por URL.
3b. Teste cada loja com `tools/check_store.py` (ver `stores/README.md`).
4. Ajuste `sql/pricebuddy_source.sql` ao schema real (`SHOW TABLES; DESCRIBE ...`).
5. `docker compose --profile jobs run --rm sync` (build + 1ª carga).
6. Agende diário no host: `0 7 * * * cd /caminho && docker compose --profile jobs run --rm sync`.

## Consultar
```sql
SELECT * FROM v_ranking WHERE size='G' AND kind='descartavel' ORDER BY pos LIMIT 10;
SELECT title FROM product WHERE needs_review;   -- títulos que o parser não entendeu
```

## Como funciona
`parse.py` extrai marca, linha, tamanho (RN–XXXG), tipo (descartável/calça/noturna) e unidades
(inclui multipack `2x40`) por regex. Campos não identificados ficam `NULL` e o produto vira
`needs_review`. Para novas marcas/linhas, edite `BRANDS`/`LINES` e rode `pytest tests`.

## Próximos passos
Custo-benefício (coluna `rating` já existe) · LLM pequeno só para os `needs_review` ·
Mercado Livre via API oficial · Amazon via proxy/API paga · conferir termos de uso das lojas.
