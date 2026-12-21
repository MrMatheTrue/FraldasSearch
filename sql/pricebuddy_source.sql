-- Query de extração do MySQL do PriceBuddy. Deve retornar EXATAMENTE as colunas:
--   source_id, title, store, price, collected_on
-- ATENÇÃO: nomes de tabela/coluna abaixo NÃO foram verificados contra a versão
-- instalada. Confira com `SHOW TABLES; DESCRIBE <tabela>;` e ajuste antes do 1º uso.
SELECT
  CAST(p.id AS CHAR)        AS source_id,
  p.title                   AS title,
  s.name                    AS store,
  pr.price                  AS price,
  DATE(pr.created_at)       AS collected_on
FROM products p
JOIN urls u    ON u.product_id = p.id
JOIN stores s  ON s.id = u.store_id
JOIN prices pr ON pr.url_id = u.id
WHERE pr.created_at >= CURDATE() - INTERVAL 2 DAY;
