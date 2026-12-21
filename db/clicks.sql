-- Opcional (Cloudflare D1): contagem de cliques por loja/dia, sem dados pessoais.
CREATE TABLE IF NOT EXISTS clicks (day TEXT NOT NULL, store TEXT NOT NULL, monetized INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS clicks_day ON clicks(day, store);
-- Consulta: SELECT day, store, monetized, COUNT(*) n FROM clicks GROUP BY 1,2,3 ORDER BY 1 DESC;
