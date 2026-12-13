# Diagnóstico da arte modular de miniaturas

## Estado das bases

O canvas do catálogo é 1024 × 1024, transparente, com origem no canto superior esquerdo e pontos normalizados. As bases disponíveis são `humanoid-masculine-faceless.png`, `humanoid-feminine-faceless.png` e `humanoid-androgynous-faceless.png`. São PNGs achatados, sem arquivo de trabalho com camadas separado no projeto. A base andrógina foi criada posteriormente a este diagnóstico a partir de referência fornecida pela Criadora; a aprovação visual ainda está pendente. Os pontos atuais descrevem aproximações usadas pelo compositor: **não são templates anatômicos definitivos aprovados**. A orelha distante, encoberta na perspectiva ¾, não tem ponto inferido.

As bases masculina e feminina têm silhuetas, posições de cabeça e de pescoço distintas. A imagem antiga `humanoid-feminine.png` tem pose e corpo diferentes da base feminina sem rosto atual; sua face não é uma camada registrada para a base atual. `humanoid-masculine.png` mostra o estilo facial original, mas é uma imagem achatada, sem componentes independentes.

## Assets que precisam ser redesenhados

| Asset atual | Problema observado | Necessidade |
|---|---|---|
| `eyes/three-quarter-amber.png` | Íris, traço e proporções divergem da linguagem plana das bases; o mesmo desenho é ajustado às duas anatomias. | Olhos desenhados sobre uma ilustração mestra registrada para cada base, com variantes técnicas sob um ID selecionável. |
| `eyebrows/angular-stern.png` | Contornos e escala foram ajustados independentemente dos olhos, sem mestra em comum. | Sobrancelhas desenhadas com os olhos e separadas preservando o registro. |
| `nose/three-quarter.png` | Arte preenchida com tom e sombra próprios, gerando aparência de peça aplicada sobre a face. | Nariz e sombreamento coerentes com a base e a cor de pele. |
| `mouth/three-quarter-neutral.png` | Lábios e sombreamento diferem do traço angular da base; posição definida por aproximação. | Boca produzida na mesma mestra e isolada sem deslocar o canvas. |
| `hair/short-layered.png` | Foi desenhado sem encaixe específico para os dois crânios; a borda junto à orelha e à linha do cabelo não acompanha igualmente ambas as bases. | Cabelo frontal/traseiro produzido sobre cada template, sem restringir opções por gênero. |

## Experimentos e limites

Os três arquivos `referencias/anatomia/*-estudo.png` são estudos gerados, **não assets aprovados nem templates definitivos**. Os dois primeiros usaram as bases como referência, mas o processo redesenhou e reposicionou o corpo. Todos os estudos têm 1254 × 1254, enquanto as bases têm 1024 × 1024. A proposta andrógina desse estudo é uma ilustração achatada e não foi usada como base; a nova base foi obtida de referência distinta fornecida posteriormente.

Foi solicitada a extração isolada do cabelo da mestra masculina, sem alterar forma, posição ou pixels. O resultado `masculina-cabelo-extracao-estudo.png` preservou o canvas de 1254 × 1254, mas foi redesenhado: entre 11.818 pixels de cabelo com alfa ≥ 240, somente 263 mantiveram RGB idêntico aos pixels na mestra; erro médio por canal 8,54. Isso **não prova que cada pixel divergente seja visualmente inválido**, mas mostra que a operação não reproduz fielmente a ilustração mestra. A análise foi feita em canvas do navegador; a métrica compara apenas os pixels opacos da extração, não mede cobertura nem registro completo. Não é possível afirmar equivalência entre mestra e composição a partir dessa extração.

## Processo necessário

Produzir ou obter uma mestra editável registrada para cada anatomia, com a mesma pose aprovada e canvas 1024 × 1024. Definir sobre cada uma contorno craniano, centro e linhas de olhos, sobrancelhas, nariz, boca, maxilar, orelhas visíveis, linha capilar e pescoço. Desenhar os elementos sobre essas referências e manter arquivos de origem em camadas; exportar PNGs transparentes no mesmo quadro, sem recorte ou redimensionamento individual. Recompor pelo motor, comparar com a mestra em corpo inteiro e ampliação, testar substituições e manter indisponíveis as combinações sem arte registrada. Após a revisão artística, adicionar variantes técnicas por anatomia sob IDs de seleção estáveis e testar troca de base e perspectiva.

## Diagnóstico em desenvolvimento

No editor executado em modo de desenvolvimento, **Diagnóstico visual** mostra pontos da base, linhas aproximadas de olhos, boca, centro facial e pescoço, limites dos quadros das camadas e sua ordem. É possível isolar uma camada e visualizar sua transparência como máscara colorida. Os retângulos são limites do canvas do asset transformado, não contornos reais do conteúdo opaco; linhas e pontos representam metadados atuais, não uma certificação artística. A ferramenta é bloqueada em produção e não integra a imagem exportada. Captura real: `artifacts/diagnostico-anatomia.png`.

## Avaliação de maquiagem e sobrancelhas

A arte dos olhos foi editada para remover traços superiores que poderiam ser confundidos com sobrancelhas; as sobrancelhas continuam em uma camada própria. Essa camada contém os dois lados no mesmo PNG e o modelo seleciona um componente por categoria, portanto não oferece edição independente de cada lado. Os três enquadramentos reais estão em `artifacts/sobrancelhas-base-1.png`, `artifacts/sobrancelhas-base-2.png` e `artifacts/sobrancelhas-base-3.png`.

Uma tentativa de produzir uma camada de batom baseada na boca gerou uma nova boca completa, incluindo contornos, e uma tentativa de blush para a base 3 produziu uma mancha genérica sem definição anatômica verificável. As duas não foram incorporadas ao catálogo. Para implementar batom, gloss, blush e pintura com opacidade e lados independentes, ainda são necessários contornos/máscaras registrados por base e componentes faciais com anatomia aprovada, além de persistência e composição dos parâmetros. A categoria Maquiagem informa a pendência; não salva escolhas nem simula efeitos.

## Revisão do fluxo de criação (2026-12-07)

Foram criados `masculina-template.svg`, `feminina-template.svg` e `androgina-template.svg` em `referencias/anatomia/`. Cada arquivo mantém canvas 1024 × 1024, referencia a PNG da própria base corporal em uma camada bloqueada e separa olhos, sobrancelhas, nariz, boca e cabelo em grupos editáveis. Nenhum pixel, proporção ou perspectiva das bases foi alterado. A base corporal continua sendo a referência fixa do trabalho.

Os três SVGs são **estudos de registro para revisão**, não artes aprovadas nem novos componentes do catálogo. As versões feminina e andrógina adaptam verticalmente os grupos do primeiro estudo para coincidir com as respectivas linhas faciais; esse ajuste não substitui desenho anatômico final específico. A prévia `artifacts/miniature-art-review-full-and-detail.png` apresenta corpo inteiro e ampliação das três composições para identificar desalinhamentos antes da rasterização e integração.

O modo **Diagnóstico visual** do editor mede os componentes PNG registrados no catálogo. Como estes estudos permanecem fontes vetoriais e ainda não foram integrados, as linhas/âncoras do diagnóstico atual não certificam seu encaixe. Após revisão desta composição, exportar cada grupo como PNG transparente no mesmo canvas, integrar somente este conjunto inicial e então validar as camadas no diagnóstico do editor antes de disponibilizar combinações.

## Homologação F05-J — revisão técnica de 2026-12-11

O manifesto atual contém **22 componentes: 9 disponíveis, 13 pendentes**. Os 27 caminhos de `availableImagePaths` existem no diretório público. Foram encontrados 34 PNGs na pasta de componentes; 7 são imagens legadas sem referência atual no catálogo e não aparecem como opções. A disponibilidade técnica dos arquivos não significa aprovação da Criadora.

Uma sessão Playwright com criação real de personagem e navegação pela biblioteca percorreu o editor em 1024 px e 390 px. Nas duas larguras, as três bases faceless compuseram, trocaram no controle real, e os encaixes/camadas disponíveis foram inspecionados. A paleta e a cor personalizada de pele foram alteradas e restauradas; sobrancelha, nariz, boca e o único estilo de cabelo disponível foram navegados. A categoria Olhos mostra a arte registrada disponível e o componente default pendente; não há variantes de olhos adicionais para revisão. Exportação e importação de aparência JSON foram feitas pela UI. Os dois botões da biblioteca geraram PNG válido, com e sem moldura. Axe reportou zero violações no estado editor e a largura do documento/body permaneceu igual à viewport.

Pranchas e capturas reais, locais em `artifacts/`:

- Comparação de corpo inteiro e retrato ampliado: `f05j-f05j-body-comparison-{1024,390}.png`, `f05j-f05j-face-comparison-{1024,390}.png`.
- Editor: `f05j-f05j-editor-1024.png`, `f05j-f05j-editor-390.png`.
- Importação após exportação de aparência: `f05j-f05j-import-roundtrip-1024.png`, `f05j-f05j-import-roundtrip-390.png`.
- Pele e camadas: arquivos `f05j-f05j-skin-tone-*` e `f05j-f05j-layer-*`.
- Exportação final de miniatura: `f05j-f05j-miniature-no-frame-*` e `f05j-f05j-miniature-framed-*`.

As três bases são compatíveis com todas as nove espécies pelo curinga de catálogo; elas não implementam anatomia específica de espécie. O redimensionamento por porte pequeno/padrão/grande não cria artes distintas. A escolha estética de silhueta, proporções, faces, penteado e encaixes depende da Criadora. Nenhuma imagem foi modificada ou aprovada nesta revisão. Permanecem necessários a aprovação/rejeição explícita das composições atuais e, se solicitado, a produção/substituição das artes listadas em [CHARACTERS.md — F05-J](CHARACTERS.md#revisão-visual-f05-j-2026-12-11); F05-J permanece aberta.


## Fase 2 - bases corporais e ancoragem anatomica

O mapa validado esta gravado em `public/data/character/miniature-components.json`, no canvas unico de 1024 x 1024 px com coordenadas normalizadas de origem superior esquerda. Cada uma das tres bases com PNG disponivel tem 33 pontos individuais, localizados sobre a propria imagem no Estudio: topo e centro da cabeca, couro cabeludo, queixo e maxilar/pescoco; olhos, sobrancelhas, nariz e boca; orelha visivel; pescoco, ombros, torax, cintura e quadril; cotovelos, pulsos e maos; joelhos, tornozelos e pes. Esquerda/direita indicam o lado da imagem. A orelha do lado oculto pela perspectiva nao tem ponto inventado. A base padrao continua pendente, sem arte e sem calibracao.

Olhos, sobrancelhas, nariz, boca e cabelo mantem variantes e transformacoes `headFits` proprias para cada uma das tres bases; os PNGs originais nao foram alterados. O compositor usa correspondencias de dois ou mais pontos distintos para resolver escala proporcional, rotacao e translacao. Quando o asset atual so fornece uma referencia anatomica util, usa a ancora correspondente e o ajuste por base ja registrado. A composicao preserva a proporcao do canvas; zoom, tamanho da janela e enquadramento de retrato afetam apenas a pre-visualizacao. As configuracoes estaticas sao lidas por todos os usuarios, sem depender de `localStorage`.

Na revisao visual individual, olhos, sobrancelhas, nariz, boca e cabelo permaneceram alinhados nas tres combinacoes. A continuidade queixo/pescoco foi conferida em corpo inteiro e no retrato; o retrato amplia e recorta a composicao sem deslocar as camadas. As capturas Chromium reais mostram cada base com pontos e sem pontos, em corpo inteiro e retrato: `artifacts/f2-masculina-full-pontos.png`, `artifacts/f2-masculina-full-limpo.png`, `artifacts/f2-masculina-retrato-pontos.png`, `artifacts/f2-masculina-retrato-limpo.png`, e os mesmos quatro sufixos para `feminina` e `androgina`.

Status da calibracao: masculina, feminina e androgina calibradas para as artes faciais atualmente disponiveis. A base padrao e as combinacoes sem variante facial registrada continuam pendentes/incompativeis; nao foram forcadas. A orelha distante permanece sem ancoragem por estar encoberta na arte. A calibracao tecnica nao altera o estado de aprovacao artistica das bases ou dos assets.

## Fase 3 - mascaras e recoloracao

O catalogo versionado agora declara 15 mascaras RGBA em `public/assets/miniatures/components/masks/f3/`: tres mascaras de pele derivadas das bases, tres de iris, tres de cabelo e seis de sobrancelha (lado e base). Cada caminho esta associado a um slot e a uma base em `studioMasksByBody`; o manifesto `availableImagePaths` lista os 15 arquivos junto das artes existentes. Os PNGs originais das bases e camadas faciais permanecem inalterados. A selecao de pixels da pele e iris repete os criterios sombreados do processador existente; cabelo e sobrancelhas usam o alfa individual da variante corporal.

A recoloracao usa a luminancia da cor-fonte para transferir a variacao de luz para a nova cor e conserva o alfa original. As mascaras de oclusao podem ser pintadas/importadas no Estudio por asset e base e removem alfa da base antes de desenhar as camadas; listas de mascaras de cor e oclusao ficam restritas ao asset e base selecionados. Rascunhos do editor podem ser salvos localmente ou exportados. Apenas mascaras revisadas e incluidas no catalogo estatico sao distribuidas aos demais usuarios. O editor de aparencia, os retratos e as miniaturas continuam usando `MiniatureCompositionComponent` e o mesmo `MiniatureImageProcessorService`.

Nenhuma mascara de oclusao foi aprovada para cranio/cabeca, roupa/armadura, barba ou acessorios: nao ha artes completas disponiveis dessas categorias para validar essas regioes. A arte de cabelo atual e um recorte transparente, sem uma cabeca substituta; nao se oculta a base por inferencia. Essas categorias continuam sem mascara publicada ate haver arte existente que possa ser verificada.

A validacao visual no Chromium aplicou tons independentes de pele, iris, cabelo e sobrancelha nas bases masculina, feminina e androgina, em corpo inteiro e retrato, e comparou o original com o resultado. A comparacao de alfa pixel a pixel encontrou zero pixels com transparencia alterada nas cinco camadas coloridas por base. As capturas estao em `artifacts/f3-validation/`: `{masculine,feminine,androgynous}-before-full.png`, `-after-full.png`, `-after-portrait.png` e `-after-anchors.png`. A comparacao consolidada de corpo inteiro esta em `artifacts/f3-validation/comparacao-corpo-inteiro.png`; os retratos, com couro cabeludo e pescoco inteiros no quadro, estao em `artifacts/f3-validation/comparacao-retratos.png`. A ferramenta de pintura/visualizacao foi capturada em `artifacts/f3-validation/mask-editor-painted-region.png`. O zoom de retrato do Estudio agora parte do topo do canvas para manter o cabelo visivel. A base padrao continua pendente por falta de arte.
