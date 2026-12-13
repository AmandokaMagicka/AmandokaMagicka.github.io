# Fase 5C — Protótipo facial vetorial masculino

## Escopo entregue

O Estúdio de Assets tem uma bancada experimental isolada da lista de assets e do manifesto público. Ela compara a PNG corporal original com rosto e a base masculina sem rosto, sem editar nenhuma das duas fontes. Os doze elementos faciais foram desenhados do zero em SVG: três formatos de olhos, três de sobrancelha, três de nariz e três de boca.

Cada camada SVG mantém o canvas transparente de 1024 × 1024 px. Seus contornos Bézier são posicionados pelas âncoras masculinas já registradas na base: sobrancelhas `(538,6; 88,1)`, olhos `(538,6; 107,5)`, nariz `(551,9; 131,1)` e boca `(547,8; 151,6)` px. A composição de corpo usa a PNG original, e a prévia chama o componente compartilhado de composição para renderizar SVG e PNG juntos.

As formas dos olhos separam contorno, esclera, íris, pupila, reflexos e sombras. A cor configurável recompõe somente as áreas vetoriais da íris. As três bocas têm grupos próprios para lábio superior, lábio inferior, contorno, sombras, reflexos e, nos sorrisos abertos, interior e dentes. Os controles experimentais da categoria **Maquiagem** aplicam ou removem batom natural, vermelho, rosa, roxo, preto ou personalizado nas superfícies labiais. Nenhum estado da bancada é salvo em personagens.

As capturas do corpo inteiro e do retrato foram feitas no Chromium usando o compositor da aplicação. A ação de exportação rasteriza a composição mista em PNG transparente de 1024 × 1024 px. A inspeção do PNG exportado encontrou alfa transparente fora da silhueta (`223.919` pixels com alfa acima de 8; bounds `(268,16)–(757,1010)`).

## Evidências Chromium

Capturas locais ignoradas pelo Git em `artifacts/f5c-validation/`:

- `f5c-comparacao-corpo-inteiro.png` — rosto antigo e composição vetorial no corpo inteiro.
- `f5c-comparacao-retrato.png` — comparação ampliada.
- `f5c-combinacao-canto-arqueado-sorriso-retrato.png` e `f5c-combinacao-aberto-reto-sorriso-aberto.png` — substituição simultânea de olhos, sobrancelhas, nariz e boca.
- `f5c-iris-verde-pele-mel.png` e `f5c-iris-violeta-pele-porcelana.png` — duas íris e tons de pele.
- `f5c-batom-natural-removido.png`, `f5c-batom-vermelho.png`, `f5c-batom-rosa.png`, `f5c-batom-roxo.png`, `f5c-batom-preto.png` e `f5c-batom-cor-personalizada.png` — aplicação e remoção do batom.
- `f5c-prototipo-facial-masculino.png` — exportação PNG transparente da composição SVG + PNG.

Roteiro reproduzível: `node tools/capture-f5c-prototypes.cjs` com o servidor local em `http://127.0.0.1:4321`.

## Validação e decisão pendente

- `npm.cmd test -- --watch=false`: 756 testes passaram em 82 arquivos.
- `npm.cmd run build:pages`: concluiu. A compilação reportou aviso de orçamento CSS de 22,00 kB em `character-creator-page.css` para o limite de 20,00 kB; essa alteração local já existia antes desta fase e não foi modificada aqui.
- Chromium/Playwright: 14 capturas incluindo a exportação PNG; zero erros de página; SVGs e PNGs carregaram em 1024 × 1024.
- `git diff --check`: resultado registrado após a implementação final.

O protótipo é uma prova técnica e visual local, não uma aprovação artística. As âncoras fornecem registro reproduzível, mas sua adequação artística e a proporção dos formatos precisam da decisão da Criadora. Os protótipos não foram cadastrados nem disponibilizados no catálogo público; as bases feminina e andrógina continuam fora desta fase. Nenhum cabelo foi produzido, e o requisito de bico de viúva para todo penteado futuro permanece.
