# Deploy 24h no Cloudflare Pages (grátis)

**Como funciona:** o job diário faz `git push` → Cloudflare Pages republica `site/` sozinho. O site é estático (CDN),
então não cai e não tem servidor para manter. O "banco" é o histórico versionado em `data/prices/` (git).

## Passos (uma vez, ~10 min)
1. Cloudflare → *Workers & Pages* → *Create* → **Pages** → *Connect to Git* → autorize o GitHub e escolha `FraldasSearch` (repo privado funciona).
2. **Production branch:** `claude/eager-hamilton-dhjr0c` (é a branch onde o job diário grava; não existe `main`).
3. **Build command:** *(vazio)* · **Build output directory:** `site` · variáveis: nenhuma.
   A pasta `functions/` na raiz é detectada sozinha e publica `/go` (redirecionador de afiliado).
4. Deploy. O domínio `*.pages.dev` já funciona; domínio próprio em *Custom domains*.
5. Teste: abra o site, clique em "Ver na loja" (deve abrir a loja); `/go?u=https://evil.com` deve dar 400.

## Opcional: contagem de cliques (D1, sem dados pessoais)
`wrangler d1 create fraldas-clicks` → `wrangler d1 execute fraldas-clicks --file db/clicks.sql --remote`
→ no projeto Pages: *Settings → Bindings → D1* com nome **DB**. Sem isso, `/go` funciona igual (só não conta).

## Testes
`python3 -m pytest tests` · `node --test tests/resolve.test.mjs`
