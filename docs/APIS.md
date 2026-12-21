# Fontes e APIs (testado em 2026-12-21, de datacenter)

| Fonte | Método | Estado |
|---|---|---|
| Pague Menos | API pública VTEX | **Ativa** |
| Americanas | API pública VTEX | **Ativa** (busca "fralda" traz ruído; filtrado por título) |
| Farmácia Indiana | API pública VTEX | **Ativa** |
| Extrafarma | VTEX | Desativada: catálogo/preços 100% idênticos à Pague Menos |
| Mercado Livre | API oficial (OAuth) | 403 sem token. Criar app em developers.mercadolivre.com.br e salvar credencial → próximo passo |
| Raia/Drogasil, Onofre, Panvel, Magalu, Carrefour, Casas Bahia, Shopee | — | Bloqueiam datacenter (WAF/Cloudflare). Opções: API paga de scraping (Bright Data, Nimble), SerpAPI/Google Shopping, ou rodar o coletor de IP residencial |
| Amazon BR | PA-API (afiliado) | Exige conta de afiliado com vendas qualificadas |
| Drogaria Araujo, Drogaria SP, Nova Esperança, Minas Brasil | — | Redirecionam/bloqueiam; reavaliar |

Adicionar loja VTEX = 1 linha em `collector/sources.json`. Outro tipo de API = novo handler em `collector/` + registro em `HANDLERS`.
