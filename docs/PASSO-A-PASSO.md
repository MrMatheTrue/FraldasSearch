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
1. Cadastro de publisher (Brasil): https://ui.awin.com/publisher-signup/br/step1 — conta registrada no Brasil, programas em BRL.
2. Complete o perfil a **100%** (a Awin exige): link do site, descrição detalhada ("comparador de preços de fraldas") e dados de pagamento. A análise pode levar **até 10 dias úteis**.
3. Depois de aprovado: em *Advertisers* procure **Pague Menos** e **Americanas** → **Join**. Cada anunciante aprova separado.
4. Termos oficiais (taxas, pagamento mínimo, regras): https://www.awin.com/br/publisher-terms — confirme lá; não consegui verificar valores.
5. Quando aprovado em cada loja, me envie: `awinmid` (ID do anunciante), seu `awinaffid` (ID de publisher) e um link de exemplo gerado pelo Link Builder. IDs são públicos.
   Formato que o site vai usar: `https://www.awin1.com/cread.php?awinmid=<MID>&awinaffid=<ID>&clickref=radar-fraldas&ued=<URL codificada>`.

## 3. Amazon Associados (opcional, ainda não coletamos a Amazon)
https://associados.amazon.com.br/ — exige 3 vendas qualificadas em 180 dias para manter a conta.

## 4. Shopee (opcional, a coleta da Shopee ainda está bloqueada)
https://affiliate.shopee.com.br/

## 5. Mercado Livre na coleta (API oficial)
> **Atenção (doc oficial, 14/12/2026):** o app nasce "pendente de revisão" (até **3 dias úteis**); enquanto isso o login e a emissão de token **retornam erro**. A doc diz que as APIs servem para vendedores gerenciarem as próprias contas e que as **APIs de afiliados/compras não estão disponíveis** → a aprovação para um comparador de preços **não é garantida** e o motivo de rejeição não é informado. Plano B abaixo.
1a. DevCenter: https://developers.mercadolivre.com.br/ → Entrar (conta produtiva, NÃO de teste) → Minhas aplicações → Criar nova aplicação. Campos: nome, nome curto, descrição, propósito, nº de usuários, uso previsto, "o que o aplicativo fará" (≤200 caracteres), link de demonstração (URL do site), aceitar termos.
   Texto sugerido (verdadeiro): "Comparador de preços de fraldas: mostra o menor preço por unidade e o histórico de anúncios públicos do Mercado Livre e de outras lojas."
1b. Só depois de aprovado: abrir o app → copiar App ID e Secret Key → cadastrar a Redirect URI `https://localhost/callback` (campo nas configurações do app) e as permissões de leitura.
> **Atalho (se o app tiver "Client Credentials" ligado):** basta cadastrar `ML_CLIENT_ID` e `ML_CLIENT_SECRET` no GitHub e rodar a coleta. Sem `ML_TOKEN_KEY`, sem autorização, sem token rotativo. Os passos 3–4 abaixo só valem se o Client Credentials não funcionar.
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

## Plano B se o app do Mercado Livre for rejeitado
Sem API, o Mercado Livre entra só como **afiliado**: você escolhe as ofertas de maior destaque, gera o link curto de cada uma no Gerador de links e eu cadastro em `affiliate_links.json` (modo `map`). Sem coleta automática de preço do ML.
