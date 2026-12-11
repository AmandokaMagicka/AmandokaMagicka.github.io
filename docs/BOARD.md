# F08-A — tabuleiro de aventura

## Diário de investigação F14-B

O painel lateral do tabuleiro apresenta apenas as pistas já registradas em `runtime.investigation`; cada entrada informa categoria e proveniência. Opções de identidade, motivação e localização são derivadas pelo motor de investigação a partir das pistas descobertas. Diálogo F14-A, interações de objeto F10-A e testes de perícia alimentam o mesmo estado. Consequências de dedução incorreta/correta são anunciadas no painel, e a solução encerra novas tentativas. F18-A persiste o agregado serializável e F09-B verificou pistas/restauração em checkpoints de exploração. A lista do mistério, fontes e limites está em [INVESTIGATION.md](INVESTIGATION.md).

## Escopo

O tabuleiro apresenta cenas estáticas do MVP em uma grade quadrada. A rota protegida `/personagens/:id/tabuleiro` usa o personagem concluído da conta ativa e pode ser aberta pela ficha F06-A. As definições das cenas são estáticas; posições mutáveis e cena selecionada entram no save de campanha F18-A, validado em browser pela F09-B.

As cenas são dados plain JSON/versionados em `src/engine/adventure/board-scenes.ts` e seguem os contratos de `board.ts`. Cada registro declara escala de 5 pés por célula, dimensões, terreno, obstáculos, entidades e objetos. O conjunto de amostra contém duas cenas distintas: Bosque do Luar (14×10) e Cripta Afundada (10×12). Terreno e objetos são marcadores visuais; portas, altares e outros elementos ainda não executam ações.

## Coordenadas e ocupação

O domínio é TypeScript puro e não depende de Angular. A origem é o canto superior esquerdo. A posição de entidade é o centro de sua ocupação, em unidades de célula; coordenadas fracionárias são permitidas para subdivisões de criaturas Tiny. As células de terreno/obstáculo e objetos usam índices inteiros iniciados em zero.

`inspectAdventureBoardScene` verifica versão, escala, dimensões máximas, IDs, coordenadas de células, limites da grade, sobreposição entre footprints e sobreposição com obstáculos. Os footprints vêm de `getTacticalCellFootprint`/`placeTacticalMiniature` de F05-H, preservando os tamanhos SRD adotados: Tiny ocupa 2,5 pés, Small e Medium 5 pés, Large 10, Huge 15 e Gargantuan 20. A ocupação é geométrica; `movement.ts` consome a mesma geometria para determinar células tocadas, colisões e alcance sem importar o compositor visual.

## Movimento e alcance (F09-A)

`src/engine/adventure/movement.ts` permanece TypeScript puro. `findReachableBoardPositions` usa busca de custo mínimo sobre os oito movimentos adjacentes da grade e retorna o caminho determinístico para cada destino alcançável. `resolveBoardMovement` recalcula e valida a rota contra a cena e o deslocamento antes de devolver uma nova cena; caminhos inválidos não mutam a cena recebida. O contrato é genérico para qualquer `BoardEntity` e recebe a velocidade efetiva do consumidor, sem manter estado em Angular.

Cada célula equivale a 5 pés. Movimento ortogonal e diagonal custa uma célula, conforme “Playing on a Grid” do [SRD 5.2.1 oficial, p. 13](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=13). Canto diagonal não pode atravessar parede, obstáculo, terreno sólido ou ocupação bloqueadora. Terreno difícil custa o dobro do movimento para cada passo que atravessa seu espaço; o atributo mecânico `difficult` é explícito e não inferido da aparência do terreno. Nas cenas de exemplo, água rasa está marcada como difícil, musgo e pedra não têm custo especial. Vários efeitos de terreno difícil não acumulam custo adicional. O motor também compõe redução/zero de velocidade, crawling e restrição de aproximação derivadas de F03-E. Crawling e terreno difícil dobram o passo uma só vez; levantar-se de Prone consome metade do deslocamento disponível.

Os resultados separam `geometricDistanceFeet` (linha de grade entre origem e destino), `distanceTravelledFeet` (segmentos efetivamente percorridos pelo caminho) e `movementCostFeet` (passos ponderados por terreno/condição). `measureBoardReach` mede a distância SRD entre as áreas ocupadas de duas entidades: conta a partir de um quadrado adjacente, usa o menor percurso na grade e não aplica custo de deslocamento. Isso serve à apresentação de alcance; F10/F11 podem consumir o contrato sem copiar a regra.

`AdventureBoardPage` calcula o movimento do personagem a partir de `CharacterRecord.movement.walk` e das condições F03-E. A interface realça destinos alcançáveis, oferece seleção direta na grade e uma lista acessível de destinos, desenha a rota e mostra distância direta, percurso, custo e restante antes da confirmação. Ao confirmar, o motor valida novamente e só então atualiza a projeção da cena; F18-A grava posição/cena e F09-B verificou a retomada após reload. As entidades estáticas não têm velocidades mecânicas auditadas no modelo de cena, então a UI ainda só inicia movimento para o personagem; o motor genérico aceita velocidades fornecidas por consumidores futuros.

Controles de célula são acessíveis por nome/teclado, e a lista de destinos mantém alvos de toque maiores que as células estreitas do tabuleiro em mobile. Em 390 px, a grade permanece dentro da viewport sem rolagem horizontal; o painel fornece confirmação/cancelamento em botões de toque.

Os arquivos de cena são a fonte de verdade serializável. A validação é executada ao instanciar a cena para garantir que os dados mostrados correspondam aos footprints. Não são armazenados `Map`, `Set`, DOM, datas ou referências a componentes no estado da cena.

## Apresentação

`AdventureBoardPage` reúne navegação entre cenas, grade interativa, painel de entidades/objetos, combate e legenda de terrenos. As opções de cena, entidade, destinos, confirmação e cancelamento são botões acessíveis por mouse, teclado e toque. F08 não contém regras de combate; F11-A/F13-A consomem a geometria e o runtime descritos em [COMBAT.md](COMBAT.md).

`TacticalMiniatureTokenComponent` reutiliza `MiniatureCompositionComponent`, a aparência persistida e o catálogo de miniaturas. O footprint visual do token usa a geometria F05-H e escala a miniatura sem distorção. `ResizeObserver` mede a largura real da grade após renderização e redimensionamentos, mantendo as posições na mesma escala em desktop/mobile. Quando arte de corpo não está disponível, o token mostra um indicador compacto e conserva seu tamanho/ocupação; não há arte substituta.

A aplicação visual é independente do estado lógico: CSS desenha piso, musgo, água, pedra, paredes, destinos alcançáveis e percurso; os motores puros definem dimensões, posições, validade e combate. A UI não calcula caminhos nem autoriza posições. Não há arraste livre. Os turnos e a sessão de combate F11 existem no runtime; F18-A persiste o estado de campanha após reload.

## Testes e limites

`board.spec.ts` cobre as duas cenas, serialização JSON, dimensões distintas, tamanhos, limites, sobreposições, obstáculos e subespaços Tiny. `movement.spec.ts` cobre desvio de obstáculos, custo mínimo/determinismo, movimento insuficiente, terreno difícil, bloqueio diagonal, paredes, alcance por footprint e os seis tamanhos. `adventure-board-page.spec.ts` cobre a grade/listas, alternância, alcance, prévia, confirmação e condições sem exigir artes finais.

F09-A introduziu movimento e posição por meio do domínio; F10-A introduziu contratos de interação e estado de exploração serializável; F11-A acrescentou combate no runtime compartilhado. As regras permanecem fora da camada visual.

## Exploração e interação (F10-A)

`src/engine/adventure/exploration.ts` mantém `AdventureExplorationState` como dado plain JSON separado das definições estáticas de cena. Cada cena inicia objetos visíveis como descobertos e objetos ocultos como desconhecidos. Descoberta, investigação, abertura e ativação são transições explícitas; ao alternar entre cenas, `AdventureBoardPage` mantém os estados indexados por `sceneId` e F18-A os grava no save versionado. A F09-B retomou estados após reload e após troca de cena.

Cada `BoardObject` pode declarar ações com ID, alcance, pré-condição, teste F03 opcional e resultado tipado. O motor revalida cena/estado, personagem, condição Incapacitado, alcance pelo footprint, linha de visão (parede/obstáculo), requisitos de descoberta/investigação e se a ação já foi consumida. Testes de atributo e perícia delegam a `resolveD20Test`, que aplica proficiências, modificadores e condições suportadas. Uma chave `commandId` guarda o evento e permite repetir a mesma solicitação sem rolar novamente ou duplicar o efeito; falhas são registradas e podem ser tentadas de novo com novo ID.

O Bosque do Luar oferece um altar oculto: Percepção o descobre, Investigação o examina e Arcanismo o ativa. O portão usa Atletismo com Força para abrir. A Cripta Afundada inclui uma porta de interação direta e um sarcófago que exige teste de Força. Estes contratos são fixtures estáticos, não um sistema de conteúdo/editor.

A interface oculta o marcador de objeto desconhecido, mantém uma entrada genérica na lista acessível, exibe distância/estado/pré-requisito e desativa ações sem alcance, com linha de visão bloqueada ou incompatíveis com condições. Alvos de ação têm altura mínima de 44 px; os testes de navegador confirmaram o fluxo em 1440×960 e 390×844 sem overflow. Capturas: `artifacts/f10-exploration-unknown-desktop.png`, `artifacts/f10-exploration-discovered-desktop.png`, `artifacts/f10-exploration-activated-desktop.png` e as variantes `*-mobile.png`.

`exploration.spec.ts` cobre estados iniciais, distância, parede bloqueadora/linha de visão, checks bem-sucedidos/falhos, pré-requisitos, condições, ações diretas, repetição/idempotência e estado inválido. A spec da página cobre descoberta, posição por cena, transição, serialização e bloqueio de ator Incapacitado. F14-A acrescenta diálogos; F14-B usa eventos de exploração bem-sucedidos como fontes do diário, descrito em [INVESTIGATION.md](INVESTIGATION.md). A F09-B estendeu `tools/f00-responsive-e2e.cjs` para checkpoints, objetos e terreno nas duas cenas, com Axe e overflow no browser. O combate está descrito em [COMBAT.md](COMBAT.md).

## Runtime de aventura (F15-A)

`AdventureBoardPage` mantém um `AdventureRuntimeState` por cena enquanto a rota está aberta. Movimentos confirmados, ações de exploração e comandos de combate recebem `commandId` no runtime; PV e condições do ator alimentam os motores F09/F11 e são sincronizados ao registro do personagem após comandos de combate confirmados. O runtime registra eventos sem acoplar a lógica a componentes ou DOM. F18-A persiste runtimes e exploração por cena; F09-B confirmou transição/reload em checkpoints e consistência da campanha. As regras do encontro estão em [COMBAT.md](COMBAT.md).

## Criaturas e turnos inimigos (F13-A)

O encontro oferece os perfis auditados Goblin Minion, Skeleton e Zombie com base nos registros de `public/data/monsters/monsters.json`. A seleção aplica nome, tamanho, PV, CA, iniciativa, deslocamento, ataques e defesas ao combatente que ocupa a posição hostil da cena; o token conserva a geometria do tamanho selecionado. A IA escolhe alvo vivo e legal, calcula rota e alcance no mesmo motor F09/F11 e encerra o turno por `endCombatTurn`. O Goblin pode usar seu Desengajar de ação bônus para recuar e atacar com a adaga à distância; Skeleton escolhe Shortbow em alcance; Zombie aproxima para usar Slam. Os 232 outros blocos permanecem sem execução; a allowlist, auditoria e limitações estão em [COMBAT.md](COMBAT.md).

A cobertura de regras é testada no runtime puro e os dados permanecem JSON-validáveis. Chromium real validou o ataque de Shortbow do Skeleton e o encerramento do turno em desktop e mobile, além do início de combate com Zombie no mobile. O viewport 390×844 não teve overflow horizontal. Capturas próprias: `artifacts/f13-enemy-desktop.png` e `artifacts/f13-enemy-mobile.png`; os testes de motor validam também turnos de Zombie e Goblin.

## Conversas com NPCs (F14-A)

`src/engine/adventure/dialogue.ts` contém os dados versionáveis de duas conversas: Guia da Clareira (`grove-guide`) no Bosque do Luar e Guardião da Cripta (`crypt-warden`) na Cripta Afundada. Nós têm texto, escolhas, próximos nós, condições por flag e consequências `set-flag`. A validação detecta IDs/referências inválidos, nós inalcançáveis, ciclos e caminhos sem escolha padrão.

O estado de conversa fica em `AdventureRuntimeState.dialogue`, junto ao runtime F15: conversas por NPC, nós visitados, escolhas tomadas e flags narrativas. Os comandos do runtime usam o ledger idempotente e só permitem abordar NPC existente no local com personagem vivo, não incapacitado, fora de combate, a até 5 pés e sem obstrução. Opções condicionais não renderizadas também são recusadas pelo motor. Ao alternar entre cenas na mesma rota, a página transfere as flags para o runtime da outra cena. O estado é JSON-serializável; F18-A grava e restaura diálogos nos snapshots de campanha por conta/personagem.

No caminho verificado, oferecer ajuda e aceitar a vigília com a Guia habilitou a opção “confiou em você” do Guardião; a transição do Guardião gravou que a passagem segura foi permitida. F14-B acrescenta o diário e as consequências do mistério ao estado serializável, sem editor ou catálogo genérico de conversas/mistérios. F18-A persiste a campanha, diálogos, pistas e deduções após reload.

Validação de navegador: Chromium desktop 1440×960 percorreu movimento e escolhas da Guia; mobile 390×844 mudou para a Cripta, desbloqueou e concluiu o ramo do Guardião. `document.documentElement.scrollWidth` permaneceu em 390 px; não foram observados erros de página/console. Capturas: `artifacts/f14-dialogue-desktop.png` e `artifacts/f14-dialogue-mobile.png`.

## Aventura integrada F16-A

O tabuleiro integra o conteúdo versionado de [ADVENTURE.md](ADVENTURE.md): três capítulos e sete objetivos acompanham exploração do Bosque do Luar e da Cripta Afundada, conversas, diário, deduções, combate e conclusão. `AdventureRuntimeState.campaign` guarda progresso idempotente e terminal junto ao runtime; mudar de cena transfere esse progresso entre os runtimes em memória. A tela sinaliza a pista/objetivo atual, deduções erradas recuperáveis, condição de sucesso e finais de derrota/fuga.

F16-A foi validada por playthrough independente em Chromium desktop 1440×1000 e mobile 390×844, com vitória, e por caminho separado de derrota. Ambos chegaram a fim terminal sem erro de console ou overflow. F18-A agora retoma a campanha; F09-B testou a integração de objetos, exploração e cenas ao redor desses checkpoints.

## Validação integrada da exploração (F09-B, 2026-12-11)

O roteiro Playwright `tools/f00-responsive-e2e.cjs --matrix` percorreu O Eco Sem Nome por controles reais nas larguras 390, 1024 e 1440 CSS px. No Bosque, o personagem descobriu, investigou e ativou o Altar Lunar, registrou pista, conversou com a Guia e abriu o portão. Na Cripta, abriu a porta de bronze e o sarcófago, percorreu a água rasa (custo de 10 pés para uma célula de 5 pés), seguiu pelo corredor alternativo e conversou com o Guardião; a aventura continuou até dedução, combate e conclusão.

O browser recusou células de parede/obstáculo e ocupadas, manteve ações fora de alcance indisponíveis, e confirmou a posição apenas em rotas legais. Checkpoints após interações e movimento foram recarregados; objetos, pistas, recompensa do altar, cena e posição permaneceram sem duplicação. A troca Bosque→Cripta→Bosque→Cripta preservou estados independentes. Axe WCAG 2.0/2.1 A/AA teve zero violações e `documentElement.scrollWidth` permaneceu igual à largura testada. Para linha de visão bloqueada por parede, alcance inválido, condição Incapacitado e replay do mesmo `commandId`, a evidência vem dos testes de engine; nenhuma interação fixa das cenas publicadas combina proximidade de alcance com parede interposta para essa reprodução apenas por UI.

Capturas por viewport: `artifacts/f09-grove-altar-restored-{390,1024,1440}.png`, `f09-grove-gate-restored-*`, `f09-crypt-door-restored-*`, `f09-crypt-water-restored-*` e `f09-crypt-sarcophagus-restored-*`. A spec de página protege transição/posição/estado JSON por cena e bloqueio de exploração por Incapacitado. Os casos de derrota e concentração não foram repetidos: não fazem parte do aceite F09-B.
