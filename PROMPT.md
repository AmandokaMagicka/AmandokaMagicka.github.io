# Implementação do criador visual de personagens — Amandoka Magicka

Implemente o sistema completo de personalização visual de personagens do Amandoka Magicka, integrado à estrutura de criação, edição e gerenciamento já existente. Antes de iniciar, leia o `AGENTS.md`, inspecione a arquitetura, os componentes, os modelos de dados, as espécies e os equipamentos cadastrados. Preserve as funcionalidades existentes e respeite as convenções do projeto.

## Referências visuais obrigatórias

Abra e inspecione as três imagens que acompanham este prompt. São referências conceituais, não assets finais. A referência 01 define as proporções e a pose; a 02 define a estética Flash e o resultado esperado; a 03 complementa a organização dos controles. Em caso de divergência, priorize 01 para anatomia, 02 para acabamento artístico e a identidade atual do site para a interface. Não reproduza o brilho de fundo da referência 01 nem os efeitos decorativos externos dos mockups. Não copie imagens de personagens completos como solução para o sistema modular.

![01 — Bases corporais aprovadas](referencias/01-bases-corporais.png)

![02 — Mockup final em estilo Flash](referencias/02-mockup-flash.png)

![03 — Mockup detalhado dos controles](referencias/03-mockup-controles.png)

## 1. Direção artística

- Estética dos antigos RPGs de navegador em Flash, inspirada em AdventureQuest Worlds (AQW), com identidade própria; não copiar diretamente seus assets proprietários.
- Arte 2D de aparência vetorial, estilo anime, contornos pretos marcados, cores sólidas, sombreamento angular (cel shading), musculatura bem definida, proporções adultas estilizadas e pés proporcionais.
- Pose de combate fixa, pernas afastadas, mãos preparadas para empunhar equipamentos; perspectiva padrão em três quartos (¾).
- Fundo transparente; sem brilho, aura, iluminação externa ou efeitos decorativos incorporados às bases. Não utilizar emojis como substitutos de arte.
- Não utilizar Adobe Flash: empregar tecnologias web modernas, preferencialmente SVG modular e PNG transparente quando necessário.

## 2. Bases corporais

Criar inicialmente duas bases modulares e expansíveis, compatíveis com roupas e armaduras:

- Masculina: ombros largos, musculatura acentuada, corpo robusto, anatomia angular e cintura proporcional.
- Feminina: corpo atlético e musculoso, seios pequenos, quadris largos, glúteos volumosos, coxas grossas e cintura definida.

## 3. Personalização facial

Todos os elementos faciais devem ser independentes. Preservar a geometria de encaixe de cada base e perspectiva.

- Olhos angulares: sério, agressivo, frio, cansado, arrogante e insano. Personalização independente da íris, pupila, cor de cada olho e heterocromia.
- Sobrancelhas: degradê, risco único, duplo, triplo, diagonal, na ponta, grossa angular, fina estilizada, assimétrica, reta, arqueada e tradicional. Edição individual de cada lado, cor e riscos.
- Narizes: reto, fino, largo, aquilino, arrebitado, quebrado, ponte nasal baixa, base nasal larga, ponta arredondada, narinas amplas, curto e largo, ponta larga com dorso reto. Garantir diversidade fenotípica, incluindo traços presentes em pessoas negras, sem vincular obrigatoriamente formatos ao tom de pele.
- Boca e lábios: finos, médios, volumosos, largos, arco marcado, inferior volumoso, superior volumoso, pequenos, arredondados, em coração, retos, assimétricos, largos volumosos, largos finos e arco suave. Cor, batom, cicatrizes e piercings; formato independente da expressão.
- Expressões: neutra, feliz, séria, irritada, triste, assustada, arrogante e insana.
- Orelhas: humanas comuns, pequenas e proeminentes; élficas curtas, longas e horizontais; orc, demoníaca, felina, lupina, dracônica e danificada. Adaptar e ampliar conforme todas as espécies do site.

## 4. Tons de pele

- Pelo menos 10 tons naturais, incluindo claros, intermediários, escuros e retintos.
- Pelo menos 25 tons fantásticos: branco espectral, cinza, obsidiana, prateado, dourado, verde orc, verde musgo, verde menta, esmeralda, verde ácido, azul celeste, azul oceânico, azul noturno, turquesa, azul glacial, lavanda, violeta, roxo abissal, magenta, rosa, vermelho infernal, carmesim, coral, laranja e amarelo arcano.
- Seletor de cor personalizada, preservando sombras, contornos e detalhes musculares. Não restringir as cores por espécie.

## 5. Cabelos

Criar catálogo amplo, expansível e independente de gênero, contemplando todos os estilos aprovados:

- Curtos: militar, raspado, degradê, undercut, social, francês, Caesar, buzz cut, pixie.
- Médios: chanel, bob, mullet, wolf cut, shaggy, cortininha, franja, repicado.
- Longos: liso, ondulado, cacheado, repicado, medieval, assimétrico.
- Afro e crespos: black power, afro curto e longo, afro puff, flat top, high top, twists, Bantu knots.
- Tranças: nagô, box braids, francesa, lateral, viking, espinha de peixe e duplas.
- Dreadlocks: curtos, médios, longos, presos e laterais raspadas.
- Presos: coque, coque samurai, coque duplo, rabo de cavalo, maria-chiquinha, semipreso.
- Modernos: sidecut, moicano, faux hawk, pompadour, slick back e riscos laterais.
- Anime: espetado, franja sobre o olho, mechas exageradas, assimétrico, ahoge.
- Fantásticos: flamejante, espectral, cristalino, vegetal, serpentino, flutuante e tentacular.
- Calvície: careca, entradas, tonsura e calvície parcial.

Permitir cor principal, secundária e terciária; mechas, degradês, raízes e pontas coloridas; riscos e desenhos laterais; franja independente; cores naturais, fantásticas e personalizadas. Dividir em camadas dianteiras e traseiras, com compatibilidade com capacetes, orelhas, chifres e acessórios.

## 6. Barbas, bigodes e costeletas

- Barbas por fazer, curtas, médias, longas, cheias, com degradê, pontudas, vikings e trançadas.
- Cavanhaques clássicos, circulares, desconectados, âncora e Van Dyke.
- Bigodes finos, clássicos, imperiais, franceses, lápis e ferradura.
- Costeletas curtas, longas, grossas e angulares.
- Pelos faciais fantásticos: flamejantes, espectrais, cristalinos e tentaculares.
- Opção sem pelos faciais. Edição independente de barba, bigode e costeletas, incluindo cores naturais e fantásticas, mechas, degradês, tranças e adornos.

## 7. Características das espécies

Inspecionar todas as espécies efetivamente cadastradas no site e implementar suas características anatômicas correspondentes, quando aplicável: chifres e galhadas, asas, caudas, presas e dentes especiais, escamas, pelagem, carapaças, garras, cascos, patas, membros esqueléticos, olhos adicionais, brânquias, barbatanas, membranas, folhas, flores, raízes, cristais, apêndices espectrais e demais características sobrenaturais.

Permitir variações de formato, tamanho, cor, simetria e combinação, conforme compatibilidade anatômica. A espécie pode definir aparência inicial, mas a personalização estética deve permanecer flexível. Não modificar as regras mecânicas das espécies.

## 8. Roupas

- Estilos: medieval, moderno, casual, streetwear, esportivo, executivo, universitário, punk, emo, grunge, gótico, vitoriano, oriental, militar, ocultista, fantástico, cyberpunk, techwear, futurista e pós-apocalíptico. Não restringir por gênero ou classe.
- Peças: camisetas, regatas, camisas, moletons, jaquetas, jeans, calças cargo, bermudas, leggings, vestidos, saias, túnicas, mantos, espartilhos, ternos, sobretudos, tênis, botas e demais peças compatíveis.
- Camadas independentes: roupa íntima, parte superior, parte inferior, mangas, luvas, meias, calçados, sobretudos e capas.
- Personalizar cores, estampas, materiais e detalhes.

## 9. Armaduras

- Tipos: leves, médias e pesadas; couro, cota de malha, escamas e placas; arcanas, rúnicas e cristalinas; sagradas e profanas; demoníacas e necromânticas; orientais; coletes balísticos e equipamentos táticos modernos; futuristas, exoesqueletos e biomecânicas.
- Peças independentes: capacetes, peitorais, ombreiras, braçadeiras, manoplas, cinturões, joelheiras, grevas e botas.
- Permitir combinações entre roupas e armaduras; personalizar cores, materiais, ornamentos e desgaste. Adaptar o catálogo aos equipamentos reais do site.

## 10. Armas e escudos

- Espadas (longas, curtas, bastardas, montantes, katanas, rapieiras); machados (simples, duplos e de batalha); martelos, maças, clavas; lanças, alabardas, foices e tridentes; adagas, facas, kunais e punhais; arcos, bestas e fundas; pistolas, revólveres, rifles e espingardas; cajados, varinhas, grimórios e orbes; armas sobrenaturais, espirituais, demoníacas, orgânicas e cristalinas; escudos redondos, medievais, torre, arcanos e balísticos.
- Equipamento independente em cada mão, empunhadura com uma ou duas mãos, armas embainhadas ou nas costas, combate desarmado, cores, materiais, runas, ornamentos e desgaste.
- Ocultar equipamentos visualmente sem desequipá-los mecanicamente. Escolhas visuais não alteram os atributos ou as regras da ficha. Adaptar o catálogo aos equipamentos cadastrados.

## 11. Tatuagens e marcas corporais

- Tatuagens modernas (blackwork, minimalista, lettering, old school), orientais, tribais, geométricas, ocultistas, arcanas e sobrenaturais.
- Cicatrizes, cortes, queimaduras, arranhões, suturas, sardas, pintas, vitiligo, manchas de nascença, maquiagem, pinturas de guerra, marcas de corrupção paranormal, runas, veias negras, rachaduras, marcas demoníacas e escarificações.
- Múltiplas marcas simultâneas, com edição de região, posição, rotação, tamanho, cor, opacidade e lado do corpo.
- Importar tatuagens personalizadas em PNG transparente, validar arquivos e restringir aplicação às regiões selecionadas.
- Tatuagens devem acompanhar contornos anatômicos, permanecendo sob as roupas quando cobertas.

## 12. Piercings e acessórios

- Piercings de sobrancelha (argolas, barras e duplos), septo, nostril, bridge, labret, medusa, monroe, snake bites, brincos, alargadores, tragus, industrial, helix, umbigo e dérmicos.
- Colares, gargantilhas, correntes, amuletos, pulseiras, relógios, anéis, braceletes, tornozeleiras, chapéus, bonés, coroas, tiaras, bandanas, óculos, máscaras, tapa-olhos, vendas, cintos, bolsas, mochilas, capas e aljavas.
- Múltiplos acessórios simultâneos, posicionamento independente e ajustes de tamanho, rotação e cor, respeitando regiões e camadas.

## 13. Personalização assimétrica

A simetria deve ser opcional. Separar individualmente olhos, sobrancelhas, orelhas, ombros, braços, cotovelos, antebraços, pulsos, mãos, dedos, coxas, joelhos, pernas, tornozelos e pés.

Casos obrigatórios: pulseira direita e relógio esquerdo; meia em uma perna e acessório na outra; uma única luva; ombreiras diferentes; botas diferentes; mangas de comprimentos distintos; tatuagens e piercings assimétricos; cores distintas em peças equivalentes.

Cada peça deve permitir selecionar lado direito, esquerdo ou ambos; copiar, espelhar, remover e editar independentemente. Direita e esquerda correspondem à anatomia do personagem, não à posição na tela.

## 14. Visualização em oito direções

- Frontal, frontal ¾ direita, lateral direita, traseira ¾ direita, traseira, traseira ¾ esquerda, lateral esquerda, frontal ¾ esquerda.
- Rotação por botões, arraste e toque; zoom, visualização ampliada do rosto e exportação em qualquer perspectiva. Perspectiva padrão ¾.
- Todas as roupas, tatuagens, armas e acessórios devem permanecer corretamente posicionados. Não utilizar espelhamento que inverta as personalizações direita e esquerda.
- Como a arte é 2D, implementar representações específicas por direção. Não simular rotação 3D apenas deformando a imagem frontal.
- Não implementar poses alternativas, animações ou poses de JoJo. Essa funcionalidade foi cancelada; pose de combate permanece fixa. Expressões faciais continuam personalizáveis.

## 15. Sistema de camadas

Ordem conceitual inicial da camada mais interna à mais externa:

1. Capas traseiras, asas e caudas.
2. Cabelo traseiro.
3. Corpo base.
4. Tatuagens e marcas corporais.
5. Elementos faciais.
6. Pelos faciais e piercings.
7. Roupas e calçados.
8. Armaduras.
9. Cabelo frontal e capacetes.
10. Acessórios frontais.
11. Armas e escudos.

Ajustar a ordem por perspectiva, região e peça; elementos complexos podem ocupar múltiplas camadas. Implementar máscaras de recorte, oclusão automática, pontos de ancoragem anatômicos, profundidade, compatibilidade entre peças, ocultação do cabelo pelo capacete e de tatuagens pelas roupas, preservação das personalizações ao trocar equipamento e ajuste manual de sobreposição quando apropriado. Evitar peças flutuantes, deformações, sobreposições incorretas ou elementos atravessando o corpo.

## 16. Interface

Preservar a identidade visual atual do Amandoka Magicka. Usar os mockups como orientação, adaptando-os à arquitetura e ao design real do site.

- Prévia permanente do personagem, categorias, cards com miniaturas reais, busca, filtros, indicação clara do item selecionado, seletor de cores, controle de regiões corporais e de perspectiva, zoom.
- Desfazer/refazer, restaurar configurações e remover elementos individualmente. Atualizar a prévia imediatamente.
- Ícones consistentes, sem emojis como substitutos das artes. Responsividade para desktop, tablet e celular, incluindo iOS.
- Todos os textos em português brasileiro, com acentuação correta e UTF-8.

## 17. Persistência e edição

Integrar a aparência ao modelo de personagem existente. Armazenar por elemento: identificador de asset, região, lado, cores, posição, rotação, escala, opacidade, profundidade, visibilidade e demais parâmetros específicos. Não armazenar somente uma imagem achatada.

Garantir salvamento, edição posterior, persistência após recarregar, compatibilidade com personagens existentes, importação/exportação das configurações, versionamento, migração segura e integração com o formato JSON de personagens já utilizado. Permitir salvar mesmo com avisos não impeditivos.

## 18. Exportação

- Corpo inteiro em PNG transparente, retrato facial, busto, token circular com ou sem moldura, miniatura de corpo inteiro com ou sem moldura, ficha visual com diferentes perspectivas e configurações de aparência em JSON.
- Diferentes resoluções, preservando qualidade e transparência. Fundo transparente ou personalizado, escolhido pelo usuário. Exportar em qualquer perspectiva disponível.

## 19. Arquitetura dos assets

Criar catálogo centralizado e expansível. Metadados por asset: categoria e subcategoria, identificador estável, nome em português, miniatura, bases corporais compatíveis, espécies compatíveis quando necessário, regiões anatômicas, lados, perspectivas disponíveis, pontos de ancoragem, camadas, cores personalizáveis, máscaras, regras de compatibilidade e oclusão.

Evitar componentes gigantes, condicionais excessivas e duplicação de código. Permitir adicionar assets sem modificar a lógica central. Utilizar carregamento sob demanda e cache quando apropriado.

## 20. Qualidade artística e critérios de aceitação

A qualidade da arte é fundamental. Não considerar concluído um sistema representado apenas por formas geométricas genéricas, bonecos palito, emojis, ícones provisórios, silhuetas simplificadas, cards sem artes ou assets visualmente incompatíveis. Os elementos devem formar personagens coerentes com o padrão anime/Flash aprovado.

Usar as três imagens anexas como orientação artística, não como implementação definitiva. Se as ferramentas disponíveis não permitirem produzir a totalidade dos assets com a qualidade exigida, não inventar resultados nem declarar o catálogo completo. Implementar a infraestrutura funcional, disponibilizar os assets realmente produzidos e identificar precisamente as artes ainda necessárias, inclusive por direção e base corporal.

## 21. Execução e validação

Execute as alterações no projeto, não se limite a apresentar um plano. Leia e respeite o `AGENTS.md`; preserve alterações locais preexistentes; reutilize a arquitetura atual; não altere desnecessariamente outras funcionalidades; não reduza silenciosamente o escopo; não interrompa a execução por decisões técnicas ordinárias que possam ser resolvidas autonomamente.

Execute compilação e testes pertinentes; valide salvamento, edição, importação/exportação, oito perspectivas e personalização assimétrica; verifique visualmente desktop e mobile; corrija regressões introduzidas. Ao finalizar, informe objetivamente o que foi implementado, os testes realizados, resultados e limitações reais.

O objetivo é entregar um criador visual robusto, modular, expansível e integrado ao RPG de mesa Amandoka Magicka, reproduzindo a liberdade de personalização dos RPGs clássicos de navegador com identidade artística própria.
