-- Alertas de preço (Cloudflare D1). Só o necessário: e-mail OU endpoint de push, produto e preço-alvo.
-- Nada de nome, IP, user-agent, perfil, idade ou peso de criança/adulto: o perfil fica só no aparelho.
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('email','push')),
  addr TEXT NOT NULL,              -- e-mail (minúsculo) ou endpoint do navegador
  utoken TEXT NOT NULL,            -- segredo do link de cancelar/apagar
  created TEXT NOT NULL DEFAULT (date('now')),
  UNIQUE (kind, addr)
);
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  pid TEXT NOT NULL,               -- id do produto no site (campo "x" do deals.json)
  target REAL NOT NULL,            -- R$ por fralda
  confirmed INTEGER NOT NULL DEFAULT 0,
  ctoken TEXT NOT NULL,            -- segredo do link de confirmação
  created TEXT NOT NULL DEFAULT (date('now')),
  notified_on TEXT,
  notified_price REAL,
  UNIQUE (contact_id, pid)
);
CREATE INDEX IF NOT EXISTS alerts_confirmed ON alerts(confirmed, pid);
CREATE TABLE IF NOT EXISTS outbox (   -- mensagens de push aguardando o navegador buscar
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT (date('now'))
);
CREATE TABLE IF NOT EXISTS limits (   -- contadores diários (teto de e-mails e de envios); sem IP
  k TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (k, day)
);
