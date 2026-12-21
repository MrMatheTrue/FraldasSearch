# Passo a passo completo (tudo o que depende de você)

Repositório: https://github.com/MrMatheTrue/FraldasSearch · Branch: `claude/eager-hamilton-dhjr0c`

## 0. Antes de tudo (2 min)
- [x] E-mail de contato na página /privacidade.html (contato@etomic.com.br).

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

## 5. Mercado Livre na coleta (API oficial)
1. Criar app: https://developers.mercadolivre.com.br/ → Minhas aplicações → Criar. Redirect URI: `https://localhost/callback`. Permissões de leitura + `offline_access`.
2. Secrets no GitHub: https://github.com/MrMatheTrue/FraldasSearch/settings/secrets/actions → `ML_CLIENT_ID` (App ID), `ML_CLIENT_SECRET` (Secret Key), `ML_TOKEN_KEY` (frase longa inventada por você, 20+ caracteres).
3. No navegador, logado na conta do ML, abra (troque APP_ID):
   `https://auth.mercadolivre.com.br/authorization?response_type=code&client_id=APP_ID&redirect_uri=https://localhost/callback`
   Autorize. A página final vai dar erro de conexão — é normal. Copie da barra de endereço o valor depois de `code=` (começa com `TG-`).
4. NA HORA (o code expira em minutos): https://github.com/MrMatheTrue/FraldasSearch/actions → "Autorizar Mercado Livre (uma vez)" → Run workflow → cole o code.
5. Rode "Coleta diária de preços" (Run workflow). O Mercado Livre deixa de aparecer como "PULADA".

## 6. Domínio próprio (opcional)
Cloudflare: https://dash.cloudflare.com/ → Workers & Pages → `fraldassearch` → **Domains** → Add custom domain.

## 7. Depois que eu receber os IDs
Preencho `affiliates.json`, rodo os testes e publico. Link sem ID preenchido nunca monetiza (nem quebra).
