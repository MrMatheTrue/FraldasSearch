-- Catálogo normalizado de fraldas (PostgreSQL).
CREATE TABLE IF NOT EXISTS store (
  id    SERIAL PRIMARY KEY,
  name  TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS product (
  id          SERIAL PRIMARY KEY,
  source_id   TEXT UNIQUE NOT NULL,          -- id do produto/URL no PriceBuddy
  title       TEXT NOT NULL,
  brand       TEXT,                           -- NULL = não identificada
  line        TEXT,                           -- ex.: Confort Sec, Supreme Care
  size        TEXT CHECK (size IN ('PRE','RN','P','M','G','XG','XXG','XXXG')),
  kind        TEXT NOT NULL DEFAULT 'descartavel'
              CHECK (kind IN ('descartavel','calca','noturna')),
  units       INT  CHECK (units > 0),         -- fraldas no pacote; NULL = não identificado
  needs_review BOOLEAN GENERATED ALWAYS AS
              (brand IS NULL OR size IS NULL OR units IS NULL) STORED,
  rating      NUMERIC(2,1)                    -- nota 0-5 (opcional, para custo-benefício)
);

CREATE TABLE IF NOT EXISTS price (
  id          BIGSERIAL PRIMARY KEY,
  product_id  INT NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  store_id    INT NOT NULL REFERENCES store(id),
  price       NUMERIC(10,2) NOT NULL CHECK (price > 0),
  collected_on DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (product_id, store_id, collected_on)  -- 1 preço por loja/dia (idempotente)
);
CREATE INDEX IF NOT EXISTS price_day_idx ON price (collected_on DESC);

-- Preço mais recente de cada produto/loja, com preço por unidade.
CREATE OR REPLACE VIEW v_latest_price AS
SELECT DISTINCT ON (p.product_id, p.store_id)
       pr.id AS product_id, pr.title, pr.brand, pr.line, pr.size, pr.kind, pr.units,
       s.name AS store, p.price, p.collected_on,
       ROUND(p.price / pr.units, 3) AS price_per_unit
FROM price p
JOIN product pr ON pr.id = p.product_id
JOIN store s    ON s.id  = p.store_id
WHERE pr.units IS NOT NULL
ORDER BY p.product_id, p.store_id, p.collected_on DESC;

-- Ranking: melhor preço por unidade dentro de cada tamanho/tipo.
CREATE OR REPLACE VIEW v_ranking AS
SELECT size, kind, brand, title, store, price, units, price_per_unit, collected_on,
       RANK() OVER (PARTITION BY size, kind ORDER BY price_per_unit) AS pos
FROM v_latest_price
WHERE size IS NOT NULL;
