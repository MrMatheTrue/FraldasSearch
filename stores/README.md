# Lojas BR no PriceBuddy

O PriceBuddy **não tem preset BR**. Ele cria a loja ao cadastrar o 1º produto, testando JSON-LD primeiro.

## Procedimento por loja (ordem)
1. Pegue 2–3 URLs de produto da loja (fralda de tamanhos diferentes) e rode na sua máquina:
   `python tools/check_store.py URL1 URL2`
2. `OK` → cadastre a URL no PriceBuddy; a loja nasce com a estratégia Schema.org. Nada a configurar.
3. `SEM LD` → na loja (aba *Product data*) use seletor CSS: DevTools → botão direito no preço → Copy selector.
4. `FALHA` (403/bloqueio) → mantenha o scraper Chrome padrão; se persistir, veja "Bloqueios".
5. Em *Store*: locale `pt_BR`, moeda `BRL`. Use *Test* na loja antes de cadastrar em massa.

## Estado por loja (não verificado de dentro do servidor de desenvolvimento)
| Loja | Observação |
|---|---|
| Drogasil / Raia / Pague Menos / Drogaria SP | Farmácias, em geral VTEX: JSON-LD costuma existir. Drogasil devolveu 403 a HTTP simples: precisa do scraper Chrome. |
| Amazon BR | Responde 200, mas bloqueia robôs com frequência. Seletor de preço típico: `span.a-price` (confirme). Considere proxy/API paga. |
| Mercado Livre | HTML instável e redireciona robôs. Prefira a **API oficial** (próximo passo recomendado). |

## Bloqueios
Um 403 de datacenter não prova que o PriceBuddy será bloqueado: ele usa Chrome headless. Teste via *Test* da loja.
