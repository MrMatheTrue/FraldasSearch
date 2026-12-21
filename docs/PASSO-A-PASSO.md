# Passo a passo completo (tudo o que depende de você)

Repositório: https://github.com/MrMatheTrue/FraldasSearch · Branch: `claude/eager-hamilton-dhjr0c`

## 0. Antes de tudo (2 min)
- [ ] Me enviar seu **e-mail de contato** para a página `/privacidade.html` (hoje tem um espaço marcado).

## 1. Afiliados do Mercado Livre
1. Inscrição: https://www.mercadolivre.com.br/l/afiliados-home (alternativa: https://www.mercadolivre.com.br/l/comece-a-recomendar)
2. Entre com sua conta do Mercado Livre e preencha o formulário com o endereço do site.
3. Depois de aprovado: aba **Afiliados** → gerador de link → cole a URL de um produto de fralda → copie o link gerado.
4. **Me envie esse link** (é público). Eu verifico se dá para automatizar para todos os produtos.
5. Regras: não comprar pelo próprio link; não divulgar link de afiliado em anúncio de busca.

## 2. Awin (Pague Menos e Americanas)
1. Cadastro de publisher: https://www.awin.com/br (botão de cadastro para *publishers*).
2. Cadastre o site, informe o endereço do Radar de Fraldas e a descrição ("comparador de preços de fraldas").
3. No painel Awin → *Advertisers* / *Find Advertisers*: procure **Pague Menos** e **Americanas** → **Join**. Cada loja aprova separado.
4. Depois de aprovado, para cada loja me envie: `awinmid` (ID da loja), `awinaffid` (seu ID) e um link de exemplo gerado.

## 3. Amazon Associados (opcional, ainda não coletamos a Amazon)
https://associados.amazon.com.br/ — exige 3 vendas qualificadas em 180 dias para manter a conta.

## 4. Shopee (opcional, a coleta da Shopee ainda está bloqueada)
https://affiliate.shopee.com.br/

## 5. Mercado Livre na coleta (API oficial) — `docs/MERCADOLIVRE.md`
1. Criar app: https://developers.mercadolivre.com.br/ → Criar aplicativo (Redirect URI: `https://localhost/callback`; escopos de leitura + `offline_access`).
2. Segredos no GitHub (Settings → Secrets and variables → Actions): https://github.com/MrMatheTrue/FraldasSearch/settings/secrets/actions
   `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_TOKEN_KEY` (frase longa inventada por você).
3. Na sua máquina, com essas 3 variáveis + `ML_REDIRECT_URI`: `python tools/ml_authorize.py` → autorizar → gera `data/ml_token.enc` → commit e push.
4. Rodar o workflow: https://github.com/MrMatheTrue/FraldasSearch/actions (Run workflow). O Mercado Livre deixa de aparecer como "PULADA".

## 6. Domínio próprio (opcional)
Cloudflare: https://dash.cloudflare.com/ → Workers & Pages → `fraldassearch` → **Domains** → Add custom domain.

## 7. Depois que eu receber os IDs
Preencho `affiliates.json`, rodo os testes e publico. Link sem ID preenchido nunca monetiza (nem quebra).
