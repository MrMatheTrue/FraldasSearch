# Front (site/)

Estático, sem build: `index.html` + `app.css` + `app.js` + `fonts/` + logos PNG (`logo.png`, favicons, `og.png`). Dados: `data/deals.json`.

## Design
- **Cores 60/30/10** (tokens em `app.css`): 60% creme/branco (fundos e cards) · 30% azul-bebê (hero, abas, destaques) · 10% coral `--pop` **somente** em ações clicáveis principais (CTA, "Ver na loja", coração ativo).
- **Cantos concêntricos (HIG):** raio interno = raio externo − espaçamento (`--r-in`, `--r-panel-in`); `corner-shape: squircle` quando o navegador suporta.
- **Fontes OFL:** Fredoka (títulos) + Nunito (texto), hospedadas em `site/fonts` (sem CDN). Ícones no estilo Lucide (ISC), inline.
- **Preço:** cada card mostra **Pacote** (valor real) e **Por fralda** (R$/un, 3 casas) lado a lado.

## Públicos
`Infantil | Geriátrica` (aba no topo). O tipo `geriatrica` vem do parser (`ADULT_RX` em `normalizer/parse.py`: geriátrica, adulto, incontinência, Tena, Plenitud, Bigfral, Qualifral, Higifral, Confort Master, "roupa íntima"). O coletor usa regras próprias para adulto (`include_adult`/`exclude_adult` em `collector/sources.json`) e busca também "fralda geriátrica" nas lojas VTEX. Grupos de comparação são `(tamanho, tipo)`, então infantil e adulto nunca se misturam. Tamanho adulto `XG` aparece como "EG/XG"; tamanhos duplos ("P/M", "G/XG") usam o primeiro.

## Componentes (app.js)
`Tabs` (pill glide) · `Menu` (origin-aware) · `magnet` · `velocityTilt` · `holdToConfirm` · `progressBtn` · busca expansível · toggle elástico (`.tg`) · coração líquido (`.heart`, favoritos em `localStorage`) · skeleton → cards.
Movimento reduzido (`prefers-reduced-motion`) desliga animações e efeitos de ponteiro.

## Logo
Raster (PNG), gerado a partir dos arquivos finais: `logo.png` (header, 192 px), `favicon.png`/`favicon-32.png`, `apple-touch-icon.png`, `icon-512.png`, `og.png` (compartilhamento 1200×630). Originais em `site/brand/` (símbolo 1024 px, horizontal colorido e mono). O nome "Radar de Fraldas" no header é texto HTML.
Para trocar: substitua esses arquivos mantendo os nomes. Versão vetorial (SVG) ainda não existe; peça ao gerador de imagem ou vetorize o símbolo se precisar imprimir em tamanho grande.

## Segurança
`_headers`: CSP sem script inline (`script-src 'self'`), `font-src 'self'`. Textos dos dados entram só via `textContent`.

## Filtro de peso (kg)
- `normalizer/parse.py::parse_weight`: lê a faixa do título ("6–10 kg", "até 5 kg", "acima de 18 kg"); sem peso no título usa `DEFAULT_KG` (média por tamanho; marcada `ke:1` e exibida com "≈").
- `build_site.py` grava `kg:[mín,máx|null]` (+ `ke`) em cada oferta; o menu "Peso" usa as faixas `KG_BANDS` (infantil e geriátrica) e mostra ofertas cuja faixa **cruza** a escolhida.
- Ajustar médias: editar `DEFAULT_KG` e rodar `python3 build_site.py`. Fonte dos valores: faixas reais lidas nos títulos (Pampers, Huggies, Babysec, Personal) e Tena para geriátrica.

## Frete por estado + peso exato
- `collector/shipping.py` (roda no fim de `scripts/daily.sh`, nunca derruba a rotina): simula 1 produto de referência (R$ 15–60) em cada loja VTEX, no CEP da capital de cada UF (`UF_CEPS`), e grava `site/data/frete.json`:
  `stores.<Loja>.uf.<UF> = {base, days, free_min|null, pickup?, partial?, tested_to}`. `free_min` só existe se a loja zerou o frete numa simulação; `partial` = a loja limitou as chamadas e o teste ficou incompleto (o site não afirma frete grátis).
- Lojas sem simulação pública (Americanas, Mercado Livre, feeds Awin) aparecem como "Frete: consulte na loja".
- Site: `site/cep.js` converte CEP→UF no navegador (faixas dos Correios; teste em `tests/cep.test.mjs`); só a UF fica em `localStorage` (`rf:uf`). Selo na oferta, filtro "Só com frete grátis" (só liga se alguma loja tem grátis na UF) e ordenação "Menor preço com frete".
- Campo "Peso": faixa do menu ou valor exato; recomenda o tamanho (mais próximo do meio da faixa) e avisa o tamanho vizinho.
- Limites assumidos: estimativa por capital; produto de referência; carrinho com 1 item.

## Quanto dura (estimativa)
- Fonte única: `normalizer/usage.py::TROCAS` (trocas por dia por tamanho; noturna = 1/noite; geriátrica = 4). `build_site.py` envia em `meta.uso`; o site calcula `dias = fraldas do pacote ÷ trocas` e `R$/dia = pacote ÷ dias`.
- Menu "Uso" no site permite forçar 3–10 trocas/dia (não afeta noturna); "Menor custo por dia" ordena (noturna vai depois, pois não substitui a fralda de dia).
- Melhorar: ajustar os números da tabela; próximo passo é usar idade/peso exatos informados pelo usuário.

## Imagens, página do produto e perfil (fase 1)
- **Imagens:** `collector/images.py` normaliza a URL (https; VTEX vira miniatura 300x300). Só a **URL** fica em `data/catalog.json` (`"Loja|id" → url`); nada é copiado ou hospedado. O navegador busca na loja (`referrerpolicy=no-referrer`, `loading=lazy`); se falhar, volta o ícone. Se uma loja pedir, apague as chaves dela do catálogo. Feeds Awin: campos `merchant_image_url`, `aw_image_url`, `large_image`, `image_link`.
- **Página do produto:** clique no título/ícone ou em "Ver gráfico" abre a folha (`<dialog>`), com link direto `#p=<id>`. O id é `sha1(loja|id)[:10]`. A série completa vem de `site/data/h/<id>.json` (gerado por `build_site.py`, carregado só ao abrir; cai na série curta do `deals.json` se falhar). Abas Dias/Semanas/Meses/Anos (média por período; aba desativada sem 2 pontos) e Por fralda/Pacote. Compara hoje com a média do período.
- **Perfil (só no aparelho):** `localStorage rf:perfil` = `{t, nasc "AAAA-MM", kg, sex, cint, ts}`. Sem peso, o peso vem da curva mediana da OMS (`site/perfil.js`, tabela arredondada, até 36 meses). Preenche público e peso exato; mostra o tamanho indicado e a previsão de troca (mantém o percentil de hoje). Nada é enviado. Testes: `tests/perfil.test.mjs`.
- **Fase 2 (alertas):** perfil e favoritos já têm formato pronto para virar cadastro; e-mail com confirmação dupla e push do navegador (iPhone: só com o site instalado). App Android/iOS em WebView depois.

## SEO: páginas por tamanho (`seo.py`)
`build_site.py` chama `seo.build()` todo dia: recria `site/fraldas/` (hub + 7 tamanhos infantis + 4 geriátricos, HTML puro sem JS, top 25 por preço/fralda), `sitemap.xml` e `robots.txt` (bloqueia `/go` e `/api/`). A URL base vem de `SITE_URL` no `wrangler.jsonc`: ao ligar domínio próprio, troque lá e o próximo build reescreve canonical/sitemap. Links de loja passam por `/go` com `rel="sponsored nofollow"`. Estilo em `site/seo.css`.
