# Feed de produtos Awin (preços de lojas que bloqueiam robôs)

Código: `collector/awin_feed.py`. Lojas já configuradas em `collector/sources.json` (type `awin`):
Panvel (`AWIN_FEED_PANVEL`), Drogal (`AWIN_FEED_DROGAL`), Drogaria Catarinense (`AWIN_FEED_CATARINENSE`),
Farmácia Preço Popular (`AWIN_FEED_PRECO_POPULAR`). Sem o secret, a loja aparece como **PULADA** (não é erro).

## Ligar uma loja (ordem)
1. Programa **aprovado** na Awin (Anunciantes → Meus Programas).
2. Awin → **Ferramentas → Feeds de produtos** → criar feed da loja:
   formato **CSV**, compactação **gzip**, moeda **BRL**, colunas: `product_name`, `search_price`,
   `merchant_deep_link`, `aw_product_id`, `brand_name`, `rrp_price`, `in_stock`, `currency`, `ean`.
3. Copie a **URL do feed** (contém a chave de acesso: não cole no chat, nem em arquivo do repositório).
4. GitHub → Settings → Secrets and variables → Actions → **New repository secret**: nome da loja (tabela acima), valor = URL.
5. Actions → **Coleta diária de preços** → Run workflow. Confira `data/runs/<dia>.json`: a loja deve estar `ok`.
6. Envie o `awinmid` da loja para preencher `affiliates.json` (os links "Ver na loja" passam a render comissão).

## Regras do leitor
- Só `https`; só `BRL`; ignora produto sem preço, sem link https ou repetido.
- Link do produto = `merchant_deep_link` (URL da loja); o afiliado é aplicado pelo `/go`, não pelo feed.
- Sem coluna de estoque, o produto é tratado como disponível.
- A URL nunca aparece em log nem em mensagem de erro.
- Para nova loja: acrescente uma fonte `type: "awin"` + `feed_env` em `sources.json` e o secret em `daily.yml` (job de coleta).
