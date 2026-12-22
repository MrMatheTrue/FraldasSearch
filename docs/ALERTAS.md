# Alertas de preço (fase 2)

**O que faz:** na página do produto, "Avisar quando baixar" → preço-alvo por fralda + e-mail (confirmação dupla) ou aviso no navegador.
Uma rotina diária do Cloudflare compara os preços do dia com os alertas e envia **1 e-mail por dia (resumo) e no máximo 4 por semana** por pessoa.
Sem os passos abaixo o recurso fica **oculto** no site; nada quebra.

## Ativar (uma vez)
1. **Token do Cloudflare:** em *My Profile → API Tokens*, edite o token usado no deploy e adicione **Account → D1 → Edit**.
2. **E-mail (Resend):** crie conta em resend.com → *Domains* → adicione `etomic.com.br` e cadastre no DNS os registros que ele mostrar (SPF/DKIM) → *API Keys* → crie uma chave de envio.
   No GitHub: *Settings → Secrets and variables → Actions → New secret* `RESEND_API_KEY` (a chave só é digitada ali).
   O remetente está em `wrangler.jsonc` (`MAIL_FROM`); troque se usar outro domínio.
3. **Actions → "Ativar alertas (banco, chaves e e-mail)" → Run workflow.** Ele cria o banco `fraldas`, aplica as tabelas, gera as chaves de push dentro do Cloudflare e publica.
   Repita só ao trocar `RESEND_API_KEY`. Sem a chave de e-mail, o aviso no navegador já funciona.

## Como funciona
| Parte | Onde |
|---|---|
| Rotas `/api/*`, e-mail, push, cron | `lib/api.js`, `lib/alerts.js`, `worker.js` |
| Tabelas (contatos, alertas, fila de push, limites) | `db/alerts.sql` |
| Tela e service worker | `site/alert.js`, `site/sw.js`, `site/manifest.webmanifest` |
| Setup | `.github/workflows/setup-alerts.yml`, `tools/setup_alerts.mjs` |

- **Cron** (`wrangler.jsonc`): 09:15 e 11:15 (Brasília). Só envia se `deals.json` for **de hoje**; o 2º horário cobre atrasos e não duplica (reaviso só se o preço cair mais ou após 7 dias).
- **E-mail:** confirmação por link; todo e-mail leva o link "Parar de receber e apagar meus dados" (apaga contato + alertas) e `List-Unsubscribe` de um clique. Links levam à **nossa** página do produto, não direto ao afiliado.
- **Push:** o servidor envia um toque vazio assinado (VAPID); o `sw.js` busca o texto em `/api/push/pop`. Assinatura expirada (404/410) é apagada. **iPhone: só funciona com o site instalado** (Compartilhar → Adicionar à Tela de Início); o site avisa isso.
- **Proteções:** só endpoints de push de Google/Apple/Mozilla/Microsoft; checagem de `Origin`; isca anti-robô; teto de 3 confirmações/dia por e-mail e 400/dia no site; 20 alertas por contato.
- **LGPD:** não guarda perfil, idade, peso nem IP. Texto em `site/privacidade.html`. Revisão jurídica recomendada antes de divulgar.
- **Testes:** `node --test tests/alerts.test.mjs` (SQL real via `node:sqlite`).

## Próximos passos
Turnstile no cadastro (se aparecer abuso), alertas por perfil e aviso de troca de tamanho (fase 3), app WebView (Android/iOS) usando o mesmo `/api`.
