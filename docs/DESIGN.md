# Identidade visual

- Direção: fantasia medieval sombria com atmosfera cinematográfica de RPG de mesa, sem reproduzir elementos proprietários de outras obras.
- Paleta: carvão `#151515`, pedra `#292724`, marfim `#D8CEB7`, bronze `#B49A60`, carmesim `#823D42`.
- Títulos usam uma pilha serifada; textos usam uma pilha sem serifa legível.
- A interface usa superfícies escuras, linhas discretas, detalhes em bronze e foco visível para teclado.
- A fundação já inclui shell responsivo, navegação lateral em desktop e navegação compacta em telas estreitas.
- Elementos e ornamentos são feitos em HTML/CSS. Nenhuma ação depende de texto embutido em imagem.
- As fontes atuais podem carregar do Google Fonts; há fontes locais de fallback.

- A página de perfil usa as superfícies, tipografia e acentos da paleta existente; os 39 avatares predefinidos são glifos com molduras ornamentais por categoria. Fotos personalizadas têm pré-visualização circular e ficam no IndexedDB.
- O selo exclusivo Criadora usa contorno dourado, brilho discreto e símbolo de coroa, próximo ao nickname. Tentativas de nickname reservado mostram uma explicação objetiva junto a uma mensagem sarcástica variável, mantendo o estilo de fantasia sombria.
- A página de dados mantém a paleta escura, superfícies de pedra e destaques em bronze; as faces animam com CSS e respeitam a preferência de movimento reduzido.
- F02-R2 mantém as sete opções de dado e destaca seleção com ametista e ouro envelhecido. Normal, Vantagem e Desvantagem ficam visíveis para qualquer dado. Quantidade e modificador usam steppers horizontais simétricos [−] [valor] [+], com edição direta, alvos de 48px e sem setas nativas redundantes; em mobile os dados refluem para quatro colunas e os controles ocupam a largura disponível.

- Diretriz permanente de UX F01-R3: "A criação, edição, personalização e visualização de perfis do Amandoka Magicka devem utilizar padrões de interação familiares das redes sociais e plataformas de jogos, preservando uma identidade visual medieval sombria e original." A página de perfil inclui navegação por abas, capa temática enviável e modal simbólico; recorte fino e skeletons seguem pendentes.

- F01-R4: sem perfil ativo, **Entrar** e **Criar perfil** ficam à direita do cabeçalho; criação não aparece na navegação nem inicia automaticamente. Com perfil ativo, o cabeçalho mostra foto/avatar, nickname, notificações e menu suspenso. O editor preserva as etapas existentes, exige o signo do zodíaco e permite cancelar/retornar. A sessão ativa usa controles locais, sem credenciais ou aparência de autenticação remota.

- Navegação do perfil em telas de até 800px usa grade de duas colunas com ícone, rótulo textual e alvo mínimo de 56px; em larguras até 340px passa a uma coluna. Todas as cinco seções, incluindo Configurações, ficam visíveis e a ativa usa contorno bronze, fundo místico e marca inferior. No desktop as abas mantêm o fluxo horizontal convencional. A navegação principal do shell permite quebra de linha em mobile para que seus links não sejam cortados. Na correção de 2026-12-02, não foi possível completar a validação por navegador: não há navegador ou Playwright instalado no ambiente; a estrutura e os breakpoints foram inspecionados no código para as larguras de 320, 360, 390, 430, 768 e desktop.

- O painel de estatísticas mostra apenas tempo visível desde a instalação do monitor e dados recebidos por eventos; barras de progresso de campanha aguardam marcos narrativos confiáveis. A notificação global respeita movimento reduzido.


## F01-R4 ? mystical identity and sample art

The palette is centralized in CSS Custom Properties: obsidian #121116, night stone #1C1B23, astral blue #1E2A44, arcane wine #5A2233, hidden green #29443A, aged gold #B08D57, old ivory #DDD3BE, lunar silver #9FA8BA, and ritual amethyst #6E4A8E. Portraits use a neutral image or a user-uploaded file; zodiac and tarot remain separate identity symbols.

Original static PNG engravings illustrate Aries, Libra, Scorpio, and Pisces; the other eight zodiac signs remain selectable and await art approval. All 22 Major Arcana now have original static sample illustrations in the selector, with names and Rider–Waite–Smith numerals kept in interface text rather than embedded in the images. The tarot reference tradition was initially published in 1909; see the [Victoria and Albert Museum history](https://www.vam.ac.uk/articles/tarot-cards).

## F01-R5 visual direction and asset inventory (2026-12-02)

The application now uses the requested obsidian, astral-black, night-stone, deep-amethyst, aged-gold, luminous-gold, old-ivory, and lunar-silver palette. The shell uses an original crescent/constellation SVG mark. The home hero uses a static, original generated landscape with HTML text and actions layered above it. The existing profile and dice views receive the shared color and surface treatment. Layouts retain keyboard focus, reduced-motion behavior, and responsive navigation. Do not add art or motion using WebGL, engines, runtime AI, or large DOM constructions.

Asset provenance: `public/assets/brand/moon-sigil.svg` was authored as original project SVG. `public/assets/scenes/astral-citadel-hero.png` was generated specifically for this project on 2026-12-02 using the built-in image generator; no external reference artwork was supplied or used. Both are static assets. The written redesign brief was supplied, but the approved visual mockup itself was not attached, so no pixel-level comparison is claimed.

Pending art deliverables (all original, with individual scenes and a consistent visual system):

- Zodiac medallions: Taurus, Gemini, Cancer, Leo, Virgo, Sagittarius, Capricorn, and Aquarius. Each 1024×1024 square asset, with a recognizable traditional sign subject, correct astrological symbol, ornate circular frame, celestial background, and restrained gold details. Four existing samples (Aries, Libra, Scorpio, Pisces) remain.
- Major Arcana: all 22 cards are now illustrated by approved original static portrait PNGs in `public/assets/mystic/arcana-*-sample.png`; their individual dimensions vary around a 5:7 portrait ratio. The Fool (0), Magician (I), High Priestess (II), Empress (III), Emperor (IV), Hierophant (V), Lovers (VI), Chariot (VII), Strength (VIII), Hermit (IX), Wheel of Fortune (X), Justice (XI), Hanged Man (XII), Death (XIII), Temperance (XIV), Devil (XV), Tower (XVI), Star (XVII), Moon (XVIII), Sun (XIX), Judgement (XX), World (XXI). Render numbering and titles as HTML for clarity and accessibility.
- Approved mockup: attach the actual image for visual comparison before making claims about fidelity.

The current profile exposes all symbol choices and identifies pending zodiac art as pending. No generic CSS geometry is claimed as finished zodiac art. Tarot art approval and implementation are complete for this catalog stage. Browser captures are in `artifacts/`; visual comparison against the unattached mockup remains outstanding.

## MesaQuest visual reference pass (2026-12-02)

The public MesaQuest Projects page and its public How It Works, Tables, Systems, and Learn pages were inspected. A real Edge desktop capture of `/projetos` is in `artifacts/mesaquest-projetos-reference.png`. The reference contributes a compact horizontal header, clear page introduction, image-led catalog cards with supporting details, and responsive content organization. The Amandoka adaptation uses its own moon-sigil, obsidian/amethyst/gold palette, original static citadel and mystic art, and only routes that currently exist.

The Amandoka shell now uses a horizontal, responsive header; account actions remain contextual. The home is player-facing and presents the local profile, the existing dice tool, and profile achievements. The footnote explicitly keeps unavailable campaigns out of the playable catalog. Edge application captures: `artifacts/visual-home-desktop-mesaquest.png` and `artifacts/visual-home-mobile-mesaquest.png`.

The written prompt refers to previously approved mockups, but no mockup image was present in the workspace or supplied conversation attachments. No visual comparison against those mockups is claimed. The desktop capture was reviewed at 1440px. A narrow Edge capture was also reviewed at an approximately 390 CSS-pixel layout width (500px window at 1.28 device scale factor): `artifacts/visual-home-mobile-mesaquest-390css.png`. The earlier 390px raster capture clips because Edge's headless window uses a wider layout viewport; it is not used for review. Creator approval of the available captures is still pending.

Account-flow limitation observed during code review: the current `/perfil?mode=create` route shows the existing multi-step profile creation flow in-page, and the login route shows the local resume flow. It is not the requested simple signup modal, and it is local profile reactivation rather than credential-based login. This visual pass retained those existing behaviors and does not represent remote authentication. Resolve that account-flow requirement only in an explicitly scoped account-flow stage.

The production build after the responsive CSS refinement completed successfully. Angular reports a home component stylesheet budget warning at the 8.00 kB error threshold (8.00 kB total against the 4.00 kB warning budget). `git diff --check` passed with line-ending notices. No tests were run for this visual task.

## F02-R3 arcane dice table (2026-12-02)

The dice view pairs a compact configuration panel with an amethyst-black virtual table. The approved magic wheel is the table's only moving ornament: it turns slowly while idle and faster during a roll. Its light scales with the calculated total, with static color treatments for natural 1 and 20 on a d20. The result panel stays visible from the initial state and reserves the same content area for an idle quip, a rolling quip, and the complete result, avoiding layout shifts. Forty ironic messages rotate without consecutive repeats; the rolling state adds only a subtle violet-gold opacity pulse. Result cards show selected/discarded sets, modifier, and final total. The primary roll action keeps 3D animation and synthesized dice audio; `prefers-reduced-motion` resolves the result without animated physics. All outcomes continue to come from the existing pure rules engine.

Context controls offer free roll, ability check, saving throw, and attack. Rule contexts force a normal d20 and require an explicit DC/AC. The free roller preserves the house option of comparing full sets for advantage/disadvantage. History entries can be selected to review prior results. UX reference inspected: https://clubmartech.com.br/ferramenta/jogar-dados-online/ . The adaptation uses proximity of controls/results/history and prior-roll review; no external brand, copy, code, or artwork was reused. Real Playwright Chromium captures of idle, rolling, and result states at 1440×960, 1024×768, and 390×844 are saved in `artifacts/dice-result-panel/`. The same result panel node retains its dimensions and position through idle, roll, and result at each viewport; no horizontal overflow or browser errors were observed, and reduced motion disables both wheel and message-glow animation. The build and all 855 tests passed. Changes remain local pending Creator approval before publication.

## F01-R6 — separação entre conta e perfil (2026-12-02)

O shell apresenta Entrar e Criar conta para visitantes. Cada ação abre um modal compacto sobre a página, com abas de acesso, nickname e campos de senha; os campos incluem mostrar senha, confirmação no cadastro, foco acessível, Escape, retorno de foco e navegação por teclado. A paleta de obsidiana, ametista e ouro envelhecido, bordas finas e ornamentação discreta preservam a identidade da aplicação. Em telas estreitas o modal ocupa a largura disponível e continua centralizado.

Depois do cadastro, a personalização mostra foto/capa opcionais, signo obrigatório, arcano opcional e prévia. Não repete credenciais nem inclui áudio. Configurações reúnem áudio, teste, volume, redução de animações, alteração de senha e exclusão. As imagens continuam no IndexedDB; o rascunho local é retomável. A conta finalizada não volta ao wizard ao entrar novamente.

Capturas reais de Edge estão em artifacts/account-register.png, account-login.png, account-personalization-photo.png, account-personalization-zodiac.png, account-profile-preview.png, account-profile-final.png e account-register-mobile.png. O anexo desta etapa continha o pedido escrito, mas não a imagem aprovada do pop-up MesaQuest. As capturas não são comparação com esse mockup; a aprovação visual permanece com a Criadora.

## F01-R7 — apresentação Seu Legado (2026-12-02)

A rota pública `/legado` apresenta a proposta em seções ilustradas, com o banner estático existente da cidadela, amostras zodiacais/tarô e arte conceitual existente. A página diferencia recursos disponíveis, recursos em desenvolvimento e exemplos demonstrativos; não inventa estatísticas e declara que tempo/conquistas exigem sessão ativa. O CTA final mostra “Começar minha jornada” e abre o modal de cadastro para visitantes; contas conectadas recebem “Meu legado”, que leva ao perfil. A navegação Seu Legado e o cartão da home apontam para a apresentação.

Capturas reais Edge da apresentação em estado visitante: `artifacts/legado-guest-desktop.png` e `artifacts/legado-guest-mobile.png` (janela 500px com escala 1,28 no Edge headless para a composição estreita usada neste ambiente). O estado conectado foi inspecionado no template/serviço, mas não foi capturado: o ambiente bloqueou o lançamento do Edge com depuração remota. A captura desktop foi revisada e levou a um ajuste no tamanho do título; a captura mobile foi revisada. O mockup aprovado da Criadora não está disponível, então não há comparação visual alegada. A aprovação visual da Criadora permanece pendente.

Validação da etapa: suíte Angular compilou e executou 331 testes — 330 aprovados e uma falha fora desta funcionalidade em `character.service.spec.ts` (F04-A, atualização de personagem completo aceita `abilities: undefined`). O build Angular produziu os bundles com avisos do orçamento inicial, da home e da nova folha de estilos de Legado, além d A saída de `npm` reportou erro de pós-processamento `chmod` em asset do diretório `dist`, embora o build Angular tenha informado geração concluída. Verificação visual de desktop e mobile feita por capturas Edge; estado conectado não capturado. Aprovação visual pendente.

## F02-R4 — tema 3D Ametista Arcana (2026-12-02)
A mesa `/dados` substitui as ilustrações dos resultados por dados físicos Dice Box. O tema local usa malhas do pacote MIT `@3d-dice/theme-gemstone`, com texturas estáticas recoloridas em ametista e ouro envelhecido; suporta d4, d6, d8, d10, d12, d20 e d100. As capturas desta implementação ficam em `artifacts/f02-r4-d20-desktop.png`, `artifacts/f02-r4-advantage-desktop.png` e `artifacts/f02-r4-d20-mobile.png`. Elas documentam a implementação, sem alegar comparação com mockups aprovados. Captura crítica natural 20/1 não foi obtida; a Criadora ainda precisa revisar as capturas reais antes de aprovar a etapa.

## Pr�via informativa de signos e arcanos (2026-12-02)

O seletor de identidade m�stica reutiliza `app-symbol-preview` para consultar informa��es dos signos e dos 22 Arcanos Maiores. Foco ou ponteiro inicia a pr�via ap�s 300 ms; a caixa flutuante usa obsidiana, moldura dourada, acento ametista e arte est�tica existente. O conte�do informa nome, elemento/per�odo ou numera��o/arqu�tipo, significado, palavras-chave e descri��o. A consulta n�o aplica a sele��o: os bot�es Aplicar e Voltar permanecem no modal de confirma��o. Escape fecha a pr�via e o modal conforme o foco/evento.

Em telas estreitas a pr�via fica fixa na parte inferior, com largura e altura limitadas � viewport; o seletor e seus itens continuam dispon�veis. A informa��o selecionada aparece no modal ao toque, sem depender de hover. Os oito signos ainda sem ilustra��o mant�m texto informativo e sele��o, sem glifos ou arte geom�trica substituta; faltam as imagens originais 1024�1024 desses medalh�es para completar o enquadramento ampliado.

Valida��o solicitada em 2026-12-02: `npm.cmd test -- --watch=false` aprovou 336 testes em 30 arquivos. `npm.cmd run build` compilou e falhou no or�amento Angular j� definido para `home-page.css` (8,33 kB contra limite de erro de 8 kB); avisos tamb�m apontaram bundle inicial de 549,04 kB e CSS legado. N�o foi poss�vel obter captura real de hover nesta execu��o: h� Edge instalado, mas o ambiente n�o tem Playwright ou outro controlador de navegador dispon�vel. Aprova��o visual da Criadora e valida��o visual desktop/mobile permanecem pendentes; n�o iniciar outra funcionalidade antes dessa revis�o.

## F01-R4 � apresenta��o de cartas de tar� (2026-12-02)

`TarotCardComponent` aplica uma moldura comum com propor��o 5:8, filete dourado e cantos ornamentais, arte enquadrada, numera��o e t�tulo HTML. Foi aplicado �s cartas do cat�logo/modal de arcano e ao s�mbolo equipado no perfil, � Sacerdotisa da home e �s cartas demonstrativas de Seu Legado. Os medalh�es zodiacais mant�m sua apresenta��o pr�pria. A arte PNG original existente foi preservada. As rota��es da composi��o do legado foram reduzidas a inclina��es discretas; sele��o, obrigatoriedade do signo, arcano opcional, persist�ncia e regras n�o foram alteradas.

Capturas reais do Edge local: `artifacts/tarot-legacy-desktop.png` e `artifacts/tarot-legacy-mobile.png`; mostram a se��o de identidade em desktop e mobile, incluindo a moldura aplicada. N�o foram produzidas capturas de cat�logo/modal com intera��o nem do perfil com arcano equipado nesta execu��o. A Criadora ainda deve revisar capturas reais dos quatro contextos antes da aprova��o visual; nenhum crit�rio visual est� marcado como aprovado. Valida��o t�cnica: `npm.cmd test -- --watch=false` � 336 testes em 30 arquivos aprovados; `npm.cmd run build` � compila��o conclu�da, com avisos do or�amento do bundle inicial (548.57 kB / 500 kB), CSS da home (7.97 kB / 4 kB) e Seu Legado (7.87 kB / 4 kB); `git diff --check` aprovado, com avisos de convers�o LF/CRLF.

## Cabe�alho de sess�o e menu da conta (2026-12-02)

No estado visitante, o topo apresenta Entrar e Criar conta � direita; o item Perfil n�o aparece na navega��o principal. Sem conta conectada, o shell n�o mostra notifica��es toast nem nickname/foto local salvos. O estado conectado usa foto circular com moldura dourada, imagem neutra SVG como fallback, sauda��o �Ol�, [nickname]!� e �cone de notifica��es. Clique na foto/sauda��o abre um menu compacto com Meu perfil, Editar perfil, Conquistas, Configura��es e Sair. Hover e foco usam um contorno dourado discreto; Escape, clique fora e sele��o de op��o fecham o menu.

O mesmo cabe�alho se adapta ao mobile: a��es de visitante permanecem vis�veis, o nickname conectado tem largura suficiente para n�o truncar nomes comuns, e o menu se ancora � direita sem exceder a viewport. Capturas Edge revisadas em `artifacts/header-guest-desktop.png`, `artifacts/header-connected-desktop.png`, `artifacts/header-menu-desktop.png`, `artifacts/header-guest-mobile.png`, `artifacts/header-connected-mobile.png` e `artifacts/header-menu-mobile.png` (1440x960 e 390x844). N�o houve compara��o com mockup aprovado.
## Correção artística — imagens de Seu Legado (2026-12-02)

A página agora usa ilustrações estáticas diretamente relacionadas ao assunto de cada seção. “Um universo de RPG” mostra um grupo de aventureiros explorando ruínas; “Sua identidade mística” mantém o medalhão zodiacal e a carta de tarô existentes; “Crie seus personagens” mostra heróis de espécies/classes distintas com miniaturas; conquistas mostra troféu, brasão e medalhas; coleção mostra miniaturas, cartas em branco, relíquias e cosméticos; histórico mostra diário, mapa, ampulheta e registros; o editor mostra mapa, pergaminhos, grimório e ferramentas cartográficas. Não há arquivo repetido entre assuntos.

As cinco cenas novas e a arte de exploração são originais, estáticas e foram produzidas para este projeto. Os PNGs estão organizados em `public/assets/legacy/` (1024×683 cada): `rpg-universe.png`, `character-heroes.png`, `achievement-reliquary.png`, `legacy-collection.png`, `adventure-journal.png` e `campaign-workbench.png`. As imagens da nova pasta carregam sob demanda (`loading="lazy"`), usam decodificação assíncrona e têm dimensões HTML explícitas; a resolução foi reduzida dos originais 1536×1024 para 1024×683. O total publicado é 11,79 MB; continuam sendo assets raster detalhados e o carregamento adiado evita baixá-los até a aproximação à tela. No servidor estático do build Pages, `/amandoka-magicka/legado` respondeu 200 e cada um dos seis URLs de arte respondeu 200 com MIME `image/png`.

Capturas reais Edge da página completa após a correção, incluindo as sete seções, CTA e viewport móvel: `artifacts/legado-art-sections-desktop.png` e `artifacts/legado-art-sections-mobile.png`. Para capturar a página longa de uma vez, os atributos de carregamento sob demanda foram temporariamente antecipados durante a captura e restaurados logo depois; as imagens e dimensões visuais correspondem ao código final. Build de produção para Pages (`ng build --base-href /amandoka-magicka/`) concluído; os seis PNGs foram confirmados na pasta `dist/amandoka-magicka/browser/assets/legacy/`. Avisos registrados: bundle inicial 553,84 kB (limite recomendado 500 kB), CSS da home 7,97 kB e CSS de Seu Legado 7,87 kB (orçamento recomendado individual 4 kB). `git diff --check` passou, com somente avisos de normalização LF/CRLF. Testes não foram executados nesta correção artística. Aprovação visual da Criadora pendente.

## Banner principal da home — composição de marca (2026-12-02)

O banner usa o arquivo oficial `assets/brand/arcane-emblem.png` do cabeçalho numa composição vertical à direita, com Amandoka, MAGICKA, filetes dourados, ornamento, aura violeta, brilho dourado e partículas discretas em CSS. O layout usa duas colunas no desktop e empilha marca e conteúdo em telas estreitas; as animações respeitam `prefers-reduced-motion`. Foram removidos o selo lunar, órbitas e a legenda de astrologia/tarô/aventura. Fundo, textos, botões, rotas e demais seções da home foram preservados.

Após a referência visual ser anexada, a escala do emblema e de Amandoka foi ampliada para acompanhar a proporção da composição apresentada. Validação: `npm.cmd test -- --watch=false` — 338 testes em 30 arquivos aprovados. `npm.cmd run build` concluído após o ajuste; CSS de `home-page.css` em 7,18 kB, abaixo do limite de erro de 8 kB, com aviso sobre o orçamento recomendado de 4 kB. O bundle inicial também emite aviso (555,11 kB / 500 kB). Não foi gerada captura real de navegador, então a comparação renderizada e a revisão da Criadora permanecem pendentes.

## Emblemas vetoriais dos signos no perfil (2026-12-02)

Os doze signos usam emblemas SVG originais e transparentes em `public/assets/mystic/zodiac-icons/`, cada um com `viewBox="0 0 128 128"`. Traços dourados e detalhes violeta discretos identificam cada signo; os arquivos são usados no resumo do perfil, nos botões da identidade, na prévia final e nas opções zodiacais do seletor. No resumo e na prévia, o emblema é 54×54 px, ao lado da carta compacta com proporção 5:8 e altura equivalente; no seletor, o emblema é 58×58 px. Não houve mudança na estrutura ou nos dados persistidos do perfil.

Os oito assets de ilustração zodiacal completa continuam pendentes: Touro, Gêmeos, Câncer, Leão, Virgem, Sagitário, Capricórnio e Aquário. São entregáveis distintos dos emblemas: ilustrações estáticas de medalhão, alvo 1024×1024 px, para as prévias artísticas do seletor e a apresentação temática. Os quatro assets existentes para Áries, Libra, Escorpião e Peixes foram preservados. Não houve execução de testes/build nem captura de navegador para esta alteração; aprovação visual da Criadora pendente.

## Validação visual de integração (2026-12-02)

Edge com Playwright verificou a home de produção antes da correção: resposta 200, título/base corretos, cinco imagens carregadas e nenhuma falha de console, página ou rede. O banner publicado ainda mostrava a composição anterior. A versão local usa o emblema oficial de 1254×1254 em 340×340 no hero; a captura mobile tem 390 px sem rolagem horizontal. Os doze signos carregam como SVG (58×58), sem emojis; carta de tarô 60×96 (proporção 5:8).

No fluxo local, cadastro, seleção de signo/arcano, conclusão do perfil e novo login em `/perfil` foram executados em contexto Edge temporário; o login restaurou o nickname. D4, D6, D8, D10, D12, D20 e D100 instantâneos ficaram dentro da faixa e coincidiram com o histórico; viewport de 390 px sem overflow. Mesa física foi conferida para os sete dados com capturas individuais. Corrigido prompt ocioso sob resultado instantâneo; regressão em `dice-page.spec.ts`.

Capturas: `artifacts/validation-home-updated-desktop.png`, `validation-home-updated-mobile.png`, `validation-account-register.png`, `validation-profile-zodiac.png`, `validation-profile-tarot.png`, `validation-profile-preview.png`, `validation-dice-desktop.png`, `validation-dice-mobile.png` e `validation-dice-3d-d4.png` a `validation-dice-3d-d100.png`. Confirmar produção novamente depois do deploy.


Confirmação pós-publicação (workflow `46951143940`, commit `70a89b8`): Edge/Playwright abriu a home publicada (HTTP 200), carregou emblema oficial no hero (340×340) e cabeçalho (44×44), confirmou seis imagens sem falha e layout 390 px sem overflow. Em sessão temporária, o cadastro percorreu a escolha de signo SVG e arcano, finalizou o perfil e autenticou novamente; nickname, signo e arcano foram restaurados. Não houve erros de console/rede. Evidências: `artifacts/validation-home-published-final.png`, `validation-home-published-final-mobile.png`, `validation-published-register.png`, `validation-published-profile-preview.png` e `validation-published-profile.png`.

## Visão geral do perfil — identidade mística e atividade (2026-12-04)

O cabeçalho do perfil reserva a faixa superior à capa e posiciona retrato, nickname, título e edição em área separada. Seis métricas de atividade aparecem em cartões compactos no topo e se adaptam a três colunas no tablet e duas no mobile. A seção especial de identidade mística apresenta emblema zodiacal, interpretações tradicionais e carta real do arcano quando escolhida; a opção ausente recebe estado textual sem ilustração substituta. Abaixo, detalhes operacionais mantêm sessão, último acesso e estado de atividade. A apresentação preserva as estatísticas existentes e não adiciona funcionalidades sociais.

Capturas reais: antes desktop `artifacts/validation-published-profile.png`; depois desktop e mobile `artifacts/profile-layout-desktop.png` e `artifacts/profile-layout-mobile.png`. O material prévio disponível não inclui mobile. Revisão e aprovação visual da Criadora pendentes. Testes: 349/354 aprovados; 5 falhas pré-existentes/fora da alteração em arquivos de conta, persistência do perfil e home. Build concluído com avisos de orçamento no bundle inicial, home e Seu Legado; `git diff --check` passou.

## Redesign do perfil — cabeçalho e identidade (2026-12-04)

Integração de estilos específicos em `profile-page.css`: capa ampla, retrato circular sobreposto, nickname e metadados centralizados, estatísticas em grade compacta, abas com seleção ametista e filete dourado, e cartões simbólicos responsivos para signo e arcano. As ilustrações existentes e os componentes de perfil foram preservados. `src/styles.css` já continha alterações locais; foram mantidas intactas. Diretriz permanente adicionada ao AGENTS.md: mudanças preexistentes devem ser inspecionadas e integradas, não tratadas como impedimento.

Validação solicitada não pôde ser executada neste ambiente: `npm.cmd test -- --watch=false` e `npm run build` falharam porque `npm` não está disponível como comando (`O termo 'npm' não é reconhecido...`). `git diff --check` terminou sem erro; Git emitiu avisos de normalização LF/CRLF. Capturas reais desktop/mobile não foram geradas porque não há runtime de navegador/testes acessível sem Node/npm. Revisão visual da Criadora pendente.

## Perfil social do aventureiro — 2026-12-04

A visão geral foi reorganizada em sequência de perfil social: capa e cabeçalho com avatar circular parcialmente sobreposto, identidade e ação; barra de abas imediatamente abaixo; estatísticas de jornada em faixa compacta; identidade mística com emblema zodiacal, carta real do arcano e textos simbólicos; detalhes operacionais ao final. Desktop dispõe avatar à esquerda do nome; mobile centraliza avatar sobre a borda da capa e nome abaixo, mantendo métricas em grade de duas colunas. Foram removidos os rótulos de retrato que ocupavam o subtítulo; agora há uma breve descrição de perfil. Capturas Edge com dados fictícios: `artifacts/profile-social-desktop.png` e `artifacts/profile-social-mobile.png`, sem overflow horizontal. Build Angular terminou a compilação, mas o processo falhou porque `src/app/features/home/legacy-page.css` excede o limite rígido de 8 kB (8,41 kB), em alteração preexistente e fora desta tarefa. Aprovação visual da Criadora pendente.

## F06-A — ficha de jogo

A ficha mantém a identidade escura ametista e dourada do projeto. No desktop, o resumo do personagem, os indicadores de nível/CA/percepção e a miniatura opcional ocupam o cabeçalho; vitalidade e ações ficam em painel próprio; atributos e perícias recebem grades; condições, recursos, equipamento e magias ficam em colunas. Em telas estreitas, os painéis e colunas são empilhados e as grades reduzem suas colunas sem rolagem horizontal.

A miniatura usa o compositor disponível quando houver catálogo compatível. Sem arte final, a área informa “Arte final da miniatura pendente”; essa ausência não esconde ou desativa controles de jogo. A homologação artística F05-J foi transferida para pós-MVP por decisão expressa e continua sem aprovação.

Validação Edge em 1440×960 e 390×844 confirmou a hierarquia, os controles e a leitura vertical sem overflow horizontal. Capturas: `artifacts/f06-sheet-desktop.png` e `artifacts/f06-sheet-mobile.png`.

## Tabuleiro tático — F08/F09/F10

O tabuleiro mantém a paleta de carvão/pedra, marfim e bronze. Durante o movimento, células alcançáveis usam preenchimento verde e contorno claro; a rota pré-visualizada usa bronze/amarelo para se distinguir do alcance total. Estados mecânicos continuam sendo texto acessível: a pessoa confere percurso, distância geométrica, custo e deslocamento restante antes do botão explícito de confirmação. Cancelar remove a prévia sem alterar posição.

A grade usa células proporcionais à viewport e pode ser tocada diretamente; em mobile, a lista de destinos e os botões de ação fornecem alvos de pelo menos 44 px quando a célula é menor. A lista mostra oito destinos próximos inicialmente e permite expandir; foco de teclado recebe contorno claro. A arte de token ausente continua indicada como pendente sem bloquear o uso de movimento.

Capturas reais da F09-A, em Chromium desktop 1440×960 e mobile 390×844: `artifacts/f09-movement-preview-desktop.png`, `artifacts/f09-movement-confirmed-desktop.png`, `artifacts/f09-movement-preview-mobile.png`, `artifacts/f09-movement-details-mobile.png` e `artifacts/f09-movement-confirmed-mobile.png`. São evidência de validação local; a funcionalidade não foi publicada.

Na F10-A, a lista de objetos mostra estado de descoberta/investigação e distância; a interface não revela o nome nem o marcador visual de um elemento oculto. Ações mostram o teste e a CD, ou indicam ação direta, e são desativadas quando falta alcance ou linha de visão. A confirmação do efeito aparece em uma mensagem acessível. Ícones de estado do objeto variam de cor, mantendo também texto para não depender só da cor. Os botões mantêm área mínima de 44 px em mobile.

Capturas Chromium desktop 1440×960 e mobile 390×844: `artifacts/f10-exploration-unknown-desktop.png`, `artifacts/f10-exploration-discovered-desktop.png`, `artifacts/f10-exploration-activated-desktop.png` e variantes mobile. A validação não depende das artes finais pendentes; nenhuma publicação ocorreu.

## Editor de aparência — orçamento e layouts na auditoria F00-R1 (2026-12-11)

`miniature-appearance-editor.css` foi reduzido de 26.172 para 20.113 bytes por remoção de declarações duplicadas/sobrescritas, seletor sem elemento no template e regras responsivas sem consumidor. O orçamento Angular de 20 kB foi mantido; `build` e `build:pages` concluíram sem aviso de CSS para o editor. Capturas Edge/Chromium do editor em 320, 768 e 1024 CSS px (`artifacts/f00-editor-320.png`, `f00-editor-768.png`, `f00-editor-1024.png`) confirmam a largura sem overflow. Esta verificação é mecânica/responsiva e não substitui a aprovação visual F05-J pela Criadora.

## Cenário arcano para miniaturas da ficha — 2026-12-13

`public/assets/miniatures/character-stage.webp` é uma arte original de fundo, gerada com a ferramenta de imagem integrada a partir da referência fornecida pela Criadora e otimizada para WebP (1254×1254; 267.974 bytes). O prompt final definiu uma composição quadrada de vitrais góticos roxos, magenta e rubi, moldura dourada, rosas e borboletas; o selo mágico foi colocado junto à base e as joias foram mantidas nas laterais. A arte não contém personagem.

O compositor recebe o fundo por uma opção visual explícita, ativada somente na revisão da Etapa 9 do criador/edição e na miniatura da seção expandida “Ver ficha” em “Meus personagens”. O personagem permanece nas camadas transparentes existentes. A opção não é ativada no editor de aparência, miniaturas de combate ou exportação PNG.

Validação real com Chromium: rascunho sem camadas e aparência padrão de sete camadas, todas carregadas; Etapa 9 e biblioteca em 1440, 1024, 768 e 390 CSS px, sem overflow horizontal, falhas de rede ou erros de JavaScript. Capturas locais ignoradas pelo Git: `artifacts/miniature-step9-empty-390.png`, `artifacts/miniature-step9-configured-page-1440.png`, `artifacts/miniature-step9-configured-page-390.png` e `artifacts/miniature-library-configured-390.png`.

## Criação de personagens — área de trabalho

O criador usa uma estrutura compartilhada com navegação lateral, conteúdo rolável, resumo recolhível e ações inferiores. Em telas estreitas, navegação e resumo começam recolhidos. As opções de espécie, classe e antecedente têm busca; o catálogo de equipamentos pode ser consultado sem alterar as regras de concessão, e o catálogo de magias pode ser explorado sem uma fonte ativa. Alterações da aparência são preservadas ao trocar de etapa.

A matriz visual de 13/12/2026 foi renovada após a estabilização das nove etapas nas resoluções 1920×1080, 1440×900, 1024×768, 768×1024 e 390×844; as capturas estão em `artifacts/creator-workspace/`. O editor de aparência adapta suas colunas à largura disponível no painel. A seleção de equipamentos, filtros, magia, navegação, salvamento e reabertura foram exercitados em navegador. A comparação com as duas referências mencionadas permanece pendente: as imagens não estavam no anexo recebido. A aprovação visual da Criadora continua necessária antes de publicar.

## Extensão artística Arcano Onírico — 2026-12-14

A direção artística permanente, paleta complementar, hierarquia de ornamentação, assets, limites de referência e processo de criação estão em [ARTISTIC_IDENTITY_ARCANO_ONIRICO.md](ARTISTIC_IDENTITY_ARCANO_ONIRICO.md). O catálogo visual de desenvolvimento fica em `/dev/arcano-onirico`; inventário de componentes, rotas e categorias está em [ARTISTIC_ASSETS_CATALOG.md](ARTISTIC_ASSETS_CATALOG.md). O registro de fontes e da disponibilidade local das imagens fornecidas fica em [artistic-references/README.md](artistic-references/README.md). A imagem de interface aprovada estava visível na conversa e orientou a revisão qualitativa; os três anexos locais são cópias idênticas do briefing textual, sem os arquivos de imagem. Não foi feita comparação pixel a pixel.

O sprite compartilhado de 25 ícones, quatro ornamentos SVG e as duas manifestações originais de Véu-lume ficam em `public/assets/artistic/`. O catálogo apresenta os tratamentos compacto/ornamentado, joia, moldura, roda, ramo de rosa e animação sob foco/ponteiro; a animação fica estática com movimento reduzido. A extensão preserva artes e fluxos existentes. A mesa de dados passou a usar ramos discretos nos cantos inferiores; o painel pessoal inclui a joia decorativa prevista no espaço já reservado do hero. A matriz real de Chromium, em [capture-index.md](../artifacts/arcano-onirico/review-final/capture-index.md), contém 40 capturas individuais de 20 vistas em desktop (1440 × 960) e mobile (390 × 844), além da prévia animada. Inclui home pública e autenticada, sobre, legado, dados, catálogo, estúdio, cinco abas do perfil, biblioteca e criação de personagens, ficha, tabuleiro, bibliotecas e editores de aventura/mapa. Não houve erro de console, rede inesperado ou overflow horizontal. Com `prefers-reduced-motion`, a prévia reportou `transition-duration: 0s` e `transform: none`.

O TS2345 em `legacy-id-aliases.ts` foi corrigido resolvendo cada destino de alias antes de compor os candidatos da ambiguidade por categoria; um teste de regressão cobre um alias redirecionado para o catálogo oficial e outro para um pacote pessoal. Os dados dos catálogos e as regras do RPG foram preservados. Também foi corrigida a importação compartilhada do ícone usado no resumo da ficha.

Validação da revisão: `npm.cmd run build:pages` passou; o build ainda emite avisos existentes de orçamento CSS em `character-sheet-overview.css` (26,43 kB; limite 20 kB) e `character-creator-page.css` (22,05 kB; limite 20 kB). `npm.cmd test -- --watch=false` passou (88 arquivos, 801 testes) e `git diff --check` passou. A homologação foi local; nenhuma publicação foi feita.

## Navegação principal condicionada à sessão — 2026-12-14

Visitantes continuam vendo o atalho Seu Legado para a página institucional `/legado`. Com sessão ativa, o mesmo terceiro item do header passa a ser Personagens e aponta para a biblioteca existente em `/personagens`; seu ícone segue o traço dourado dos demais itens. O menu da conta deixa de repetir o acesso à biblioteca e mantém Criar personagem. A troca reutiliza os estados de autenticação existentes e preserva tooltip, indicador ativo e posicionamento responsivo do header.

## Revisão visual de ornamentos — Arcano Onírico (2026-12-14)

A revisão removeu ornamentos repetidos nos títulos, nos cantos dos painéis, entre informações e em cards e controles nas rotas públicas, autenticadas, de jogo e de autoria. No painel pessoal, foram retirados cantos raster, crescentes periféricos, divisórias e acabamentos ornamentais dos botões. A moldura fina, a paisagem noturna, a névoa, as camadas do selo central e suas animações e interações foram preservadas. Os assets removidos da interface continuam disponíveis na biblioteca e em `/dev/arcano-onirico`; nenhum substituto decorativo foi criado. Os espaços resultantes foram recompostos nos títulos, na atividade recente e nos cards.

Capturas reais de Chromium em [ornament-review/capture-index.md](../artifacts/arcano-onirico/ornament-review/capture-index.md): 60 vistas de 20 rotas/abas em desktop (1440 × 1000), tablet (768 × 1024) e mobile (390 × 844). Todas carregaram imagens sem overflow horizontal ou erros de console/rede; foco de teclado e movimento reduzido também foram conferidos. O painel pessoal recebeu inspeção visual final nos três viewports. `npm.cmd run build:pages` passou sem avisos. Validação local; nenhuma publicação foi feita.
