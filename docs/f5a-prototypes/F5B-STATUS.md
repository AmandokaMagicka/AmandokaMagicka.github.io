# Fase 5B — Estado do registro experimental

## O que a ferramenta faz

O Estúdio de Assets existente agora oferece uma sessão de normalização para importar PNG, JPEG ou WebP em sua resolução nativa, recortar uma peça, remover fundo conectado por cor, apagar manualmente e marcar duas referências anatômicas. As referências calculam uma transformação uniforme (posição, escala proporcional e rotação) para o canvas 1024 × 1024 do compositor; escala e transformações também aceitam ajuste fino. A peça e sua máscara podem ser exportadas como PNG.

A sessão permite sobrepor rascunhos de olhos, sobrancelhas, nariz e boca à prévia masculina. Também permite pintar/apagar a máscara da superfície labial e testar as cores natural, vermelha, rosa, roxa, preta e personalizada. A recoloração só altera pixels selecionados pela máscara. Os rascunhos permanecem na sessão e não são registrados automaticamente no catálogo.

## Resultado da inspeção visual

O fluxo de importação, recorte, remoção de região, marcação de âncoras, transformação e exportação foi exercitado no Chromium com `classic-complete-face.png` (1254 × 1254) e produziu PNGs de 1024 × 1024. A resolução de origem não impediu o processamento.

A composição completa **não está aprovada**: olhos e sobrancelhas retêm fragmentos do estudo e se sobrepõem; o nariz ficou deslocado/rotacionado. A máscara experimental altera pixels nas cinco prévias de cor, mas o encaixe e a área marcada não produzem batom visualmente convincente — aparecem pontos abaixo do lábio. Portanto, essas imagens demonstram o fluxo técnico, não uma arte facial utilizável. Nenhuma dessas peças deve ser tratada como substituta aprovada ou disponibilizada como nova escolha.

As peças precisam de limpeza artística/separação manual e novos pontos de referência conferidos no rosto masculino. A máscara labial precisa contornar a superfície dos lábios e ser recalibrada com a boca corretamente registrada. Isso requer trabalho de arte e inspeção humana antes de expandir para as outras bases.

## Capturas do Chromium

Os arquivos abaixo foram capturados no Estúdio local durante a sessão experimental e ficam em `artifacts/f5b-validation/` (artefatos de validação, fora do catálogo versionado):

- `mouth-color-comparison-portrait.png` — comparação do retrato natural, vermelho, rosa, roxo e preto; evidencia que o encaixe atual do batom ainda não está correto.
- `masculine-experimental-face-complete-portrait.png` e `masculine-experimental-face-complete-body.png` — sobreposição completa não aprovada.
- `mouth-mask-selection.png`, `mouth-after-region-removal.png`, `mouth-registered-natural-1024.png` e `mouth-lip-color-mask-1024.png` — etapas de recorte, máscara e exportação.
- `lip-mask-editor-session.png` — captura do painel do Estúdio com a máscara pintada e a prévia do canvas exportado.
- `eyes-extracted-source.png`, `eyebrows-extracted-source.png`, `nose-extracted-source.png` e os respectivos `*-registered-1024.png` — peças experimentais extraídas e registradas.

## Compatibilidade e validação

Os assets históricos continuam disponíveis ao fluxo existente; a ferramenta não substitui nem migra personagens salvos. Não foi feita aprovação nem gravação automática desses rascunhos no catálogo.

Verificações executadas nesta tarefa: suíte automatizada — 80 arquivos e 748 testes aprovados; `npm.cmd run build:pages` — compilação concluída; `git diff --check` — sem erros de whitespace; inspeção visual Chromium — sem erros de página. A compilação reportou avisos de limite CSS em `character-sheet-overview.css` (+1,60 kB) e `character-creator-page.css` (+5,46 kB). As duas falhas de testes anteriormente relatadas não se reproduziram na suíte atual; nenhum comportamento da Home foi alterado para mascará-las nesta tarefa.
