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
