# Guia de produção de artes faciais

Este documento descreve como produzir novas opções para o compositor atual. Ele não aprova as artes existentes nem altera o catálogo.

## Molde anatômico

Use a base corporal correspondente como camada de referência bloqueada. Preserve a pose em três quartos voltada para a direita e a linguagem anime de contorno, sombras em planos e iluminação já presente na base. O arquivo de referência e as exportações devem manter o canvas transparente de 1024 × 1024 px, origem no canto superior esquerdo e o mesmo registro; não recorte, redimensione ou deforme peças isoladas.

Marque na própria base os pontos já definidos no catálogo: `head-top`, `head-center`, `face-center`, `scalp`, `eyes`, `eyebrows`, `nose`, `mouth`, `ear-left`, `ear-right`, `chin`, `jaw-neck` e `neck`. Preserve também os pontos corporais existentes para ombros e membros ao preparar uma mestra completa. As âncoras laterais descrevem o lado da imagem. Não invente uma orelha distante quando estiver encoberta pela perspectiva.

Produza uma mestra registrada para cada base corporal disponível. Desenhe olhos e sobrancelhas na mesma referência para manter a distância, inclinação e contorno coerentes, mas exporte cada camada conforme a categoria existente. Desenhe nariz e boca usando a mesma linha de perspectiva e a cor/sombra da pele da base. Teste a linha do maxilar e a continuidade do pescoço com o cabelo ligado e desligado.

Todo penteado futuro deve ter bico de viúva na linha frontal. A franja, o couro cabeludo, a costeleta e a borda sobre a orelha precisam seguir o contorno do crânio daquela base; cabelos devem manter transparência real onde a pele ou a orelha precisa aparecer. Não use máscara de ocultação para compensar um recorte de cabelo que não acompanha a anatomia.

## Integração sem mudanças estruturais

Cadastre a nova opção na categoria já existente e no formato atual de `public/data/character/miniature-components.json`. Use os campos e as relações já usados por outros itens da mesma categoria, incluindo dimensões, caminho de imagem, disponibilidade, compatibilidade, âncoras e `headFits` por base quando necessário. Mantenha IDs estáveis e caminhos incluídos em `availableImagePaths`. Não adicione campos de personagem nem categorias para uma variação artística.

O compositor recebe imagens pelo catálogo: uma nova variante dentro de uma categoria existente não exige ramificação de código pelo nome do asset. Registre os encaixes por base usando referências anatômicas suficientes; quando só houver um ponto confiável, use o ajuste por base já existente e mantenha a combinação pendente até a inspeção. Preserve proporção e alfa. Recoloração deve usar a máscara registrada do slot e preservar contorno, sombreamento e transparência da arte-fonte.

## Revisão antes de disponibilizar

Compare cada camada isolada e composta, nas três bases, em corpo inteiro e retrato. Confira olhos e sobrancelhas, nariz, boca, orelha visível, linha capilar, maxilar e pescoço. Verifique contorno duplicado, halos, pixels de pele expostos sob cabelo opaco, mudanças de alfa durante recoloração e a mesma composição em miniatura e retrato. Só marque a arte como disponível após inspeção visual das capturas reais; combinações sem arte registrada continuam incompatíveis ou pendentes.

## Estado conhecido

As artes faciais atuais oferecem um conjunto limitado de formatos/expressões e os recortes continuam derivados de camadas separadas, não de uma mestra aprovada em camadas para cada base. A base corporal padrão do catálogo segue sem arte disponível. Novos formatos de olhos, sobrancelhas, nariz, boca, cabelo, barba e cabeça completa dependem de produção artística; não são inferidos por deformação ou por máscaras genéricas.

## Revisão Fase 4 — 2026-12-13

As combinações faciais atuais foram inspecionadas em Chromium, em corpo inteiro e retrato, nas bases masculina, feminina e andrógina. Nesta inspeção, os componentes registrados não mostraram duplicação de contorno evidente, diferença de tom de pele entre face e pescoço ou exposição do crânio através do penteado. Não foi necessária uma máscara de ocultação estática para estas artes; a arte de barba continua pendente, então não há região de barba que possa ser validada. Nenhuma âncora, arte-fonte ou ajuste anatômico foi movido por estimativa. A recoloração preserva alfa e luminância da fonte conforme a validação da Fase 3.

Selecionar uma categoria facial agora ativa o retrato automaticamente no editor de aparência e no Estúdio. Os cards de assets faciais usam focos próprios para cabelo, sobrancelhas, olhos, nariz, boca e barba. As capturas Chromium atuais estão em `artifacts/f4-validation/`: `*-corpo-inteiro.png`, `*-retrato-rosto.png` e `*-cards-olhos.png`, além do roteiro `capture-faces.cjs`. Para comparação do recorte anterior e do retrato com a cabeça inteira visível, consulte os pares `artifacts/f2-{masculina,feminina,androgina}-retrato-limpo.png` e `artifacts/f4-validation/{masculina,feminina,androgina}-retrato-rosto.png`.

Incompatibilidades que ainda exigem nova arte: a base corporal padrão sem ilustração; novas expressões e formatos faciais; arte de cabeça completa; novos penteados registrados especificamente em cada base; e barba. Os arquivos faciais atuais continuam sendo um conjunto limitado, sem uma mestra em camadas aprovada para cada anatomia. O bico de viúva é requisito documentado para todos os futuros penteados, sem gerar ou alterar arte nesta fase.
