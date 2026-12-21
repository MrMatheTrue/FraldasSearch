# FraldasSearch

Preço diário de fraldas com ranking por **preço/unidade**.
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
