# Brief de produção externa — conjunto experimental facial

## Escopo para a artista

Produzir somente o conjunto experimental solicitado antes de qualquer expansão definitiva: três estilos de cada categoria facial existente — formato de rosto/cabeça, olhos, sobrancelhas, nariz, boca, maquiagem e barba — e três penteados. Cada desenho que não coincidir entre anatomias deve ter um arquivo calibrado próprio para as bases masculina, feminina e andrógina. O escopo de referência é de até 72 camadas transparentes (24 desenhos × 3 bases), reduzido quando a Criadora aprovar um estilo comum sem adaptação. Não há autorização para produzir o catálogo completo da tabela de Fase 5.

## Arquivos de referência exportados

- `masculina-molde-anatomico.svg`, `feminina-molde-anatomico.svg` e `androgina-molde-anatomico.svg`: canvas standalone 1024 × 1024 px, com a PNG original embutida e bloqueada como referência e as âncoras reais sobrepostas.
- `ancoras-anatomicas.json`: coordenadas individuais lidas diretamente do catálogo versionado, sem novas estimativas.
- Bases originais correspondentes: `public/assets/miniatures/components/body/humanoid-{masculine,feminine,androgynous}-faceless.png`.

## Entrega de cada camada

- PNG RGBA transparente, canvas 1024 × 1024 px, mesma origem e enquadramento do molde. Não recortar a camada nem redesenhar a base.
- Perspectiva em três quartos voltada para a direita, anime com cel shading, proporções naturais, contorno limpo e direção de luz coerente com a base.
- Produzir e registrar cada anatomia separadamente; não esticar ou deformar uma peça para fazê-la coincidir com outra base.
- Separar olhos e sobrancelhas em categorias existentes, preservando a relação entre os traços; nariz, boca, barba e maquiagem devem acompanhar os pontos faciais reais.
- Penteados devem incluir bico de viúva e arquivos dianteiro/traseiro quando o desenho exigir sobreposição. Manter alfa limpo junto a testa, orelha e couro cabeludo.
- Formato de rosto/cabeça pode exigir máscara de ocultação sobre o crânio da base; desenhar a máscara na mesma coordenada e entregá-la junto da camada para validação. Não presumir a máscara pelo retângulo do asset.
- Manter luz, sombras, contornos e alfa quando houver recoloração; entregar amostra de cada cor-alvo aprovada sobre a máscara de cor correspondente.

## Calibração e revisão

Não incluir os PNGs em novas escolhas nem marcá-los como disponíveis antes da inspeção. Ao receber as artes, registrá-las temporariamente no Estúdio por base, usar as âncoras do JSON e salvar ajustes por base no catálogo versionado. Comparar camadas isoladas e composições em corpo inteiro e retrato, na cor original e recolorida. Capturar cada base com cabelo ligado/desligado e conferir duplicação de contornos, escala, inclinação, orelha, maxilar, continuidade do pescoço e pixels expostos sob a máscara.

Após a aprovação visual da Criadora, promover somente as combinações aprovadas. Preservar os IDs antigos dos assets para personagens salvos. A migração dos assets antigos para fora das novas opções deve ocorrer apenas quando houver substitutos aprovados e uma regra de catálogo que preserve a renderização de aparências já salvas.

## Experimento interno com geração raster

Foi usado o modo integrado **image_gen**, apenas como teste de viabilidade e sem anexar as artes faciais antigas como referência. O único alvo visual foi a base masculina faceless; as coordenadas do catálogo foram informadas. A primeira geração de olhos produziu 1254 × 1254 px e alfa, com conteúdo visível nos limites `(570,131)–(801,185)`, apesar do pedido de canvas 1024 × 1024 e área `(430,72)–(650,150)`. A edição subsequente ainda produziu 1254 × 1254 px e bounds `(550,133)–(753,181)`, em vez da região pedida `(470,91)–(610,125)`. Assim, a geração não fornece registro ou escala confiáveis para importação sem adaptação manual e revisão artística; o resultado foi mantido fora do catálogo e não calibrado como opção.

Prompts usados (modo integrado):

1. “Stylized-concept game asset: create one newly drawn anime eye-layer PNG for the character editor. Image 1 is an anatomy and placement reference only. Keep a square 1024×1024 transparent canvas and draw only the two eyes with clean eyelid/eyelash contours, irises, pupils, and restrained cel-shaded highlights, positioned exactly in the blank face area of Image 1 for its three-quarter-right perspective. Match the reference body's mature anime cel-shading, contour weight, lighting direction, face scale, and natural anatomy. Keep eyebrow, nose, mouth, hair, skin fill, head, neck, and body fully transparent. Do not redraw or include any pixels from the reference body. No extra marks, labels, framing, or background. One distinct calm and alert eye design, production-quality linework. This is a transparent overlay layer, not a portrait or contact sheet.”
2. “Stylized-concept sprite asset for a layered character composer. Image 1 is the exact anatomy and perspective reference; draw a NEW eye design only, do not copy any other image. Output a square 1024×1024 PNG with real transparency. Hard placement constraint: the visible eye artwork must fit entirely inside x=430–650 px and y=72–150 px, centered around the existing eyes anchor at normalized (0.526, 0.105); every pixel outside that small face region is transparent. Draw two naturally proportioned expressive anime eyes aligned to this adult face in three-quarter view facing right: the near eye wider, the far eye narrower by perspective, both at the same anatomically plausible eye line; clean consistent dark contour, subtle cel-shaded iris and small light highlights. Match the base's mature anime cel shading, line weight, and light direction while using a distinct calm, alert expression. No eyebrows, nose, mouth, skin, head, hair, body, background, borders, or text. Do not place the eyes in the center of the 1024 canvas; keep them exactly in the upper face region specified. This is one isolated transparent layer, not a portrait or sheet.”
3. “Precise transparent asset edit. Image 1 is the EDIT TARGET: preserve the exact eye drawing, colors, linework, and internal proportions; do not redraw, stylize, add details, or change the eyes. Image 2 is a locked anatomy reference only; never copy any body pixels into the output. Uniformly scale the complete eye pair in Image 1 to a visible bounding box approximately 140 px wide by 34 px high, then place it centered at x=540 px, y=108 px on a square 1024×1024 transparent canvas. The resulting visible bounds should be roughly x=470–610 and y=91–125. Keep all pixels outside the eye pair fully transparent. No background, skin, eyebrow, nose, mouth, hair, labels, or border. This is strictly a proportional reposition and canvas-size correction of the existing transparent eye layer.”

O PNG gerado não é uma arte aprovada ou registrada: `../f5-prototypes/masculine-eyes-prototype-01.png`. Nenhum asset antigo foi substituído ou desabilitado.
