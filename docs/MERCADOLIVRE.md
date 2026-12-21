# Mercado Livre — ativação (uma vez, ~10 min)

A busca da API exige token **de usuário** (OAuth `authorization_code`); não há token só-do-app.
O refresh token é **de uso único e rotaciona** a cada renovação → o job grava o novo em `data/ml_token.enc`
(AES-256, chave só no ambiente) e o envia ao repo antes de qualquer outra coisa.

## Passos
1. https://developers.mercadolivre.com.br → *Criar aplicativo*. Redirect URI: uma URL sua qualquer (ex.: `https://localhost/callback`; só precisa existir no cadastro). Escopos: leitura (`read`) e `offline_access`.
2. **Ambiente na nuvem do Claude** (menu do ambiente → Edit → variáveis; você digita, nunca no chat):
   `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_TOKEN_KEY` (frase longa aleatória).
3. **Na sua máquina**, com as mesmas 3 variáveis + `ML_REDIRECT_URI`:
   `python tools/ml_authorize.py` → abra a URL, autorize, cole o `code=` → gera `data/ml_token.enc`.
4. `git add data/ml_token.enc && git commit && git push` (repo é privado; o conteúdo é criptografado).
5. Pronto: o agendamento passa a incluir "Mercado Livre". Sem credenciais, a fonte aparece como **PULADA** (não quebra a coleta).

## Riscos conhecidos
- **IP**: se a API devolver 403 mesmo com token (IP de datacenter), o erro aparece em `data/runs/<dia>.json`. Plano B: rodar só esta fonte fora da nuvem.
- **Token perdido** (push falhou após rotação, 4 meses sem uso, senha trocada): refaça o passo 3–4.
- **Marketplace**: há vendedores terceiros e kits; kits sem total claro ficam sem unidades e fora do ranking.
