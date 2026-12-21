# Deploy 24h no Cloudflare Pages (grátis)

**Como funciona:** o job diário faz `git push` → Cloudflare Pages republica `site/` sozinho. O site é estático (CDN),
então não cai e não tem servidor para manter. O "banco" é o histórico versionado em `data/prices/` (git).

## Passos — fluxo atual da Cloudflare (Workers, o que o painel oferece por padrão)
1. Cloudflare → *Workers & Pages* → *Create* → *Import a repository* → GitHub → `FraldasSearch` (repo privado: liberar acesso na autorização).
2. **Project name:** `fraldassearch` (igual ao `name` em `wrangler.jsonc`).
3. **Build command:** vazio · **Deploy command:** `npx wrangler deploy` (padrão) · Preview command: padrão.
4. Branch de produção = branch padrão do repo (`claude/eager-hamilton-dhjr0c`). *Deploy*.
5. O site abre em `https://fraldassearch.<sua-conta>.workers.dev`. Teste: "Ver na loja" abre a loja; `/go?u=https://evil.com` responde 400.
Cada push do robô diário dispara um novo deploy sozinho.

(Alternativa antiga, Cloudflare **Pages**: output dir `site`, build vazio; `functions/go.js` cobre o `/go`.)

## Opcional: contagem de cliques (D1, sem dados pessoais)
`wrangler d1 create fraldas-clicks` → `wrangler d1 execute fraldas-clicks --file db/clicks.sql --remote`
→ no projeto Pages: *Settings → Bindings → D1* com nome **DB**. Sem isso, `/go` funciona igual (só não conta).

## Testes
`python3 -m pytest tests` · `node --test tests/resolve.test.mjs`

## Deploy pelo GitHub Actions (recomendado)
A integração Git do Cloudflare não disparou builds nos pushes seguintes ao primeiro. O GitHub Actions publica o site direto (`wrangler deploy`): a cada push em `site/**`/`worker.js`/`lib/**` (`deploy.yml`) e ao fim da coleta diária (`daily.yml`), para o site sempre mostrar os preços do dia.

1. Cloudflare → My Profile → API Tokens → Create Token → modelo **Edit Cloudflare Workers** → Create. Copie o token (aparece uma vez).
2. Account ID: Cloudflare → Workers & Pages → coluna direita (ou o código na URL `dash.cloudflare.com/<ID>/`).
3. GitHub → Settings → Secrets and variables → Actions → New secret: `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.
4. Actions → "Deploy do site (Cloudflare Workers)" → Run workflow.
Sem os secrets, `deploy.yml` falha com mensagem clara e a coleta diária apenas pula o deploy.
