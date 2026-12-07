# Roadmap

Estados possíveis: **planejada**, **em andamento**, **concluída**. Só marque uma etapa como concluída após validar sua evidência.

| ID | Funcionalidade | Estado |
|---|---|---|
| F00 | Fundação do projeto | Concluída — 8 testes aprovados, build de produção e smoke test HTTP local aprovados |
| F01 | Perfil local | Concluída — 13 testes aprovados; build de produção aprovado |
| F01-R1 | Expansão do perfil | Concluída — 186 testes aprovados; build de produção e `git diff --check` aprovados; migração, 39 avatares, fotos IndexedDB, identidade local da Criadora e política de nicknames |
| F01-R2 | Política definitiva de nicknames reservados | Concluída — 190 testes em 15 arquivos e build de produção aprovados; algoritmo dinâmico, proteção local da identidade e título documentados |
| F01-R3 | Identidade, personalização e Legado do Aventureiro | Em andamento — perfil, abas, capa, símbolos, conquistas temporais, notificações/áudio e tempo visível; itens restantes descritos em `PROFILE.md` |
| F01-R4 | Correção do fluxo de acesso e criação de perfil | Concluída — 271 testes em 22 arquivos aprovados; cabeçalho contextual, retomada local sem credenciais e criação explícita com signo obrigatório |
| F01-R6 | Separação de cadastro, acesso e perfil | Em andamento — modal, credenciais locais com Web Crypto, perfis e drafts por conta; capturas reais entregues, revisão visual da Criadora pendente |
| F01-R7 | Apresentação Seu Legado | Em andamento — rota `/legado`, apresentação ilustrada e CTAs por sessão implementados; suíte com 330 testes aprovados e uma falha em F04-A; build Angular gerado com avisos; capturas Edge de visitante desktop/mobile entregues; verificação visual conectada e aprovação da Criadora pendentes |
| F02 | Motor de dados e rolagens | Concluída — motor, histórico e interface F02-R1; validação F02-R1 registrada em `DICE_ENGINE.md` |
| F02-R1 | Reformulação da interface de rolagem | Em andamento — suíte e build bloqueados por erros TypeScript preexistentes em `profile-page.ts`; detalhes em `DICE_ENGINE.md` |
| F02-R3 | Mesa arcana e resultados contextualizados | Em andamento — implementação inicial em `/dados`; validação por testes/build/capturas e aprovação visual pendentes |
| F03 | Motor de regras D&D 2024 | Concluída — F03-A–H integradas; 305 testes em 26 arquivos, TypeScript, build e checagem de catálogos/referências aprovados; limites e pendências em `RULES_INTEGRATION.md` |
| F04 | Criação de personagens | F04-A–J implementadas e validadas; exportação PNG depende das artes de miniatura pendentes em F05 |
| F04-A | Modelo e persistência de personagens | Concluída — agregado tipado, migração defensiva, referências SRD, conclusão validada, acesso por sessão; 328 testes, TypeScript e build aprovados em worktree limpo |
| F04-B | Escolha de classe e espécie | Concluída — referências F03-G validadas, classes limitadas ao suporte F03, subclasses por classe/ nível e pré-requisitos SRD de multiclasse; sem interface ou concessões automáticas; 347 testes, TypeScript, build e `git diff --check` aprovados |
| F04-C | Antecedentes, talentos e idiomas | Concluída — quatro antecedentes com benefícios estruturados por IDs F03-G, talentos categorizados/pré-requisitos/repetibilidade validados, idiomas Standard/Rare e fontes preservadas; 354 testes, TypeScript, build Pages e `git diff --check` aprovados em worktree limpa baseada na baseline `1d12e86` |
| F04-D | Distribuição de atributos | Concluída — 241 testes dos motores em 14 arquivos, TypeScript app/spec, build Pages e git diff --check aprovados; cinco falhas preexistentes de Perfil/Home registradas como pendências independentes |
| F04-E | Perícias e proficiências | Concluída — motor integrado; 369/369 testes, 245 testes de motores, TypeScript app/spec, build Pages e diff-check aprovados; deploy confirmado no run 47350162759 (SUCCESS); commit e78aff8 |
| F04-F | Equipamentos iniciais | Concluída e publicada — 382 testes, TypeScript, build Pages e diff-check aprovados; Actions Pages SUCCESS e site/bundles em HTTP 200; bloqueio CSS da Home resolvido separadamente em `f048af6` (7,81 kB < teto de 8 kB); detalhes em `CHARACTERS.md` |
| F04-G | Magias iniciais | Concluída — seleção, atributos, espaços convencionais/Pacto, multiclasse, características especiais, descansos, persistência/reconciliação; 432 testes em 40 arquivos, TypeScript app/spec, build Pages e `git diff --check` aprovados; limites em `SPELLCASTING.md` |
| F04-H | Nome, identidade e história | Concluída — identidade biográfica e narrativa persistidas, validadas na conclusão e compatíveis com registros antigos; 434 testes, TypeScript app/spec, build Pages e `git diff --check` aprovados |
| F04-I | Interface integrada | Implementada — seleção, avisos, retomada/edição, gravação sem bloqueio por regras e exportação PNG da miniatura |
| F04-J | Validação final | Concluída — 533 testes, TypeScript app/spec, build Pages, diff-check e revisão Edge desktop/mobile aprovados; estado da arte PNG documentado em `CHARACTERS.md` |
| F05 | Personalização visual de miniaturas | F05-A–I publicadas; F05-J em andamento — duas bases sem rosto e camadas iniciais de olhos, sobrancelhas, nariz, boca e cabelo curto integradas; expansão artística permanece pendente |
| F05-A | Modelo de miniaturas de personagens | Implementada — modelo visual versionado, camadas PNG alfa, ordem/cores, validação e persistência por personagem/conta; validação registrada em `CHARACTERS.md` |
| F05-B | Catálogo de componentes visuais | Implementada — JSON estático em 15 categorias, geometria, compatibilidade, âncoras, variações de cor e estado de arte |
| F05-C | Motor de composição de miniaturas | Implementada — composição pura, componente standalone, alinhamento por âncoras, PNG alfa e recoloração seletiva; 499 testes, TypeScript, build Pages e diff-check aprovados |
| F05-D | Motor de personalização de aparência | Implementada — seleção, cores, compatibilidade, reconciliação e persistência visual sem efeitos mecânicos; 506 testes, TypeScript, build Pages e diff-check aprovados |
| F05-E | Personalização visual de equipamentos | Implementada — associações tipadas com itens SRD, espelhamento de espaços equipados, compatibilidade e camadas pendentes tratadas; 511 testes, TypeScript, build Pages e diff-check aprovados |
| F05-F | Interface de personalização de miniaturas | Concluída — editor responsivo, prévia composta e salvar/cancelar; capturas desktop/mobile em `artifacts/f05-f/`; aprovação visual registrada |
| F05-G | Integração das miniaturas com a ficha | Concluída — compositor na ficha, editor, compatibilidade legada e equipamento sincronizado; capturas desktop/mobile e aprovação visual registradas |
| F05-H | Preparação das miniaturas para o tabuleiro tático | Concluída — ocupação, âncoras, token reutilizável e cache de recoloração; nenhuma regra de tabuleiro/movimento/combate |
| F05-I | Validação integrada e publicação | Concluída — 530 testes, TypeScript app/spec, build Pages e diff-check aprovados; commit e deploy registrados em `MEMORY.md`; 13 artes transparentes pendentes especificadas em `CHARACTERS.md` |
| F05-J | Bases corporais e modularização no criador | Em andamento — bases masculina/feminina sem rosto, camadas faciais e um cabelo, paleta de pele/íris e personalização; mais estilos, espécies, equipamento, perspectivas e assimetria pendentes |
| F06 | Ficha de personagem | Planejada |
| F07 | Inventário e equipamentos | Planejada |
| F08 | Tabuleiro 2D | Planejada |
| F09 | Movimentação e colisões | Planejada |
| F10 | Interação com objetos | Planejada |
| F11 | Sistema de combate | Planejada |
| F12 | Magias e habilidades | Planejada |
| F13 | Comportamento dos inimigos | Planejada |
| F14 | Diálogos ramificados | Planejada |
| F15 | Eventos e condições | Planejada |
| F16 | Missões e recompensas | Planejada |
| F17 | Progressão de personagens | Planejada |
| F18 | Salvamento de campanhas | Planejada |
| F19 | Editor de mapas | Planejada |
| F20 | Editor de campanhas | Planejada |
| F21 | Importação e exportação | Planejada |
| F22 | Comunidade online e publicação | Planejada |

F00 limita-se ao shell, navegação, tema, serviços de infraestrutura, testes e documentação. Nenhuma mecânica de jogo foi implementada.

| Subetapa | Escopo | Estado |
|---|---|---|
| F03-A | Atributos e modificadores | Concluída — correções do domínio 1–30 e limites contextuais validadas por testes de regressão |
| F03-B | Perícias, proficiência e especialização | Concluída — revalidada; 186 testes, build de produção e `git diff --check` aprovados |
| F03-C | Testes de atributo e salvaguardas | Concluída — revalidada; 187 testes, build de produção sem avisos e `git diff --check` aprovados |
| F03-D | Pontos de vida e classe de armadura | Concluída — 206 testes em 16 arquivos, build de produção sem avisos e `git diff --check` aprovados |
| F03-E | Condições e estados | Concluída — 246 testes em 19 arquivos; build de produção e `git diff --check` aprovados |
| F03-F | Descansos e recuperação | Concluída — 267 testes em 22 arquivos e build aprovados em worktree limpo; working tree compartilhado bloqueado por erro preexistente no perfil |
| F03-G | Catálogos e modelos de dados SRD | Concluída — 15 catálogos/867 registros; contagens e referências verificadas na integração final |
| F03-H | Validação integrada | Concluída — 305 testes, TypeScript e build aprovados; 15 catálogos/867 registros e referências conferidos; aviso CSS da home registrado |

Atualização F03-E (2026-12-01): concluída — 246 testes em 19 arquivos, build de produção aprovado e `git diff --check` aprovado. Escopo, efeitos que aguardam sistemas futuros e referências estão em `CONDITIONS.md`.


F01-R4 — mystical visual redesign and player identity: in progress. Palette, four-step profile flow, zodiac requirement, four zodiac art samples, and original illustrations for all 22 Major Arcana are implemented. Remaining zodiac art awaits Creator approval.

F01-R4 art integration validation (2026-12-02): all 300 tests in 25 files passed; production build passed with a 1.67 kB CSS warning over budget on the home page; `git diff --check` passed. Browser rendering was not available for this validation.

| F01-R5 | Complete visual redesign | In progress — original brand SVG, cinematic home scene, shared shell/profile/dice visual treatment, and responsive navigation implemented; eight zodiac medallions and approved-reference comparison remain pending. Major Arcana art is delivered under F01-R4 |

F01-R5 update (2026-12-02): the written brief was supplied without the approved mockup image. Do not mark the redesign complete. Current implementation and static asset provenance are documented in `DESIGN.md`; browser captures are saved under `artifacts/`. Validation observed 299 passing tests and a successful production build with a home CSS budget warning; final mobile recapture is still pending. All 22 Major Arcana art assets were added and approved in the later F01-R4 art integration.

F01-R5 MesaQuest pass (2026-12-02): public reference inspected in Edge and captured at `artifacts/mesaquest-projetos-reference.png`. Horizontal player-facing shell and a home catalog of implemented destinations are in place. Build passed with a home CSS budget warning (7.87 kB / 4.00 kB); tests not run. Desktop app capture reviewed; headless mobile capture clips and is not accepted as responsive validation. Approved mockups were not supplied. Creator visual approval remains outstanding; see `DESIGN.md`.

Validation update: final production build passes after CSS cleanup (8.00 kB home stylesheet, at the 8.00 kB error threshold, and 4.00 kB over the warning budget). Narrow Edge capture `artifacts/visual-home-mobile-mesaquest-390css.png` uses a 500px window at 1.28 device scale factor to render an approximately 390 CSS-pixel layout. This later capture is reviewed; Creator approval is still pending. See `DESIGN.md`.

Emergency stabilization (2026-12-02): 6,383 local Edge profile/capture files under `artifacts/` caused the apparent Git change flood; `.gitignore` now excludes the generated directory while preserving its files on disk. Git history contains 17 PNG captures and no browser profiles or credentials. The full test suite and Pages build pass. Production routes use the Pages HTML fallback, but route statuses remain 404 and browser interaction, console, and full network validation remain open. Do not start another feature until the Creator reviews production evidence.

F01-R6 (2026-12-02): cabeçalho abre modais de cadastro/login sem navegar; cadastro cria uma conta local e segue para personalização com nickname já preenchido. Senhas são derivadas com PBKDF2/SHA-256 e sal aleatório via Web Crypto; várias contas têm perfis e drafts isolados no navegador. O signo é obrigatório para concluir. O draft mantém escolhas e referências de imagens no LocalStorage/IndexedDB e permite retomada. Configurações concentram sons, volume, teste de notificação, redução de animações, alteração de senha e exclusão local. Capturas reais Edge estão em artifacts/account-*.png. O mockup específico do pop-up MesaQuest não veio anexado; a aprovação visual da Criadora continua pendente. Autenticação é somente local e não prova identidade remota. Publicação de JSON de teste criptografado aguarda dados fictícios aprovados e infraestrutura/destino/chaves fora do frontend.
Validação F01-R6: 317 testes em 28 arquivos aprovados; npm run build aprovado com o aviso CSS preexistente da home (7,97 kB, orçamento recomendado 4 kB); git diff --check sem erros (avisos de conversão LF/CRLF). As capturas Edge foram geradas novamente após a validação final.

| F02-R4 | Dados físicos 3D Dice Box, tema Ametista Arcana, integração de faces no motor e compatibilidade com Pages | Implementação e validação técnica concluídas; revisão visual da Criadora pendente |

A Criadora deve revisar as capturas reais desktop, vantagem e mobile de F02-R4. Não iniciar a próxima funcionalidade antes dessa revisão. A captura de crítico natural não foi obtida e não é critério visual validado.

## UX — prévia de identidade mística (2026-12-02)

Implementado componente standalone compartilhado para a consulta informativa de zodíaco e arcanos durante a criação/personalização. A seleção final continua no modal Aplicar/Voltar; signo obrigatório, arcano opcional, identidade separada de foto e efeitos mecânicos preservados. Testes: 337 executados, 336 aprovados e 1 falha em `LocalAccountService` (rollback de persistência de sessão). Build bloqueado pelo orçamento de `home-page.css` (8,33 kB > 8 kB); nenhuma captura de navegador real foi gerada nesta execução por falta de controlador de navegador instalado. Desktop/mobile e aprovação visual aguardam capturas revisáveis da Criadora.

## Perfil — P01 aprovada (2026-12-04)

O cabeçalho RF-01 foi aprovado visualmente pela Criadora. A implementação separa a capa da área informativa, usa retrato parcialmente sobreposto (aprox. 20%), mantém título, nickname, descrição e data alinhados à esquerda e ação “Editar perfil” no canto inferior direito. O layout suporta nickname longo em desktop e mobile. Capturas: `artifacts/p01-layout-desktop.png`, `artifacts/p01-layout-mobile.png`. Testes: 382/382; build aprovado; revisão de diff sem erros. P02 — fotos de perfil e capa — autorizada após publicação e verificação da P01.

### P02 — Gerenciamento das fotos (aprovada visualmente; não publicada)

Implementados controles de câmera para capa e retrato no cabeçalho; upload e substituição por arquivo validado; enquadramento temporário em prévia retangular/circular com eixos ajustáveis; confirmação/cancelamento; remoção da capa e retorno ao retrato neutro. Persistência é seletiva: salvar a nova imagem no IndexedDB, confirmar referência/enquadramento no perfil e descartar a anterior após sucesso. Falha de gravação conserva o dado antigo. Perfis sem os metadados opcionais preservam enquadramento central. Capturas da composição atual: `artifacts/p02-mobile-approved-desktop.png` e `artifacts/p02-mobile-approved-mobile.png`; editores: `artifacts/p02-isolated-cover-editor.png` e `artifacts/p02-isolated-avatar-editor.png`. O redesign mobile centraliza o retrato com sobreposição de 50%, dados do jogador e ações; o layout desktop P01 foi mantido. Em 390 px, 364 px de área de capa no contêiner, avatar de 136 px com 68 px de sobreposição e sem overflow; em 320 px também não há overflow. Menu de ações e modo de visualização testados no Edge. Suíte: 385/385 em 36 arquivos; build de produção aprovado (bundle inicial 616,06 kB, aviso 650 kB, erro 1 MB). A Criadora aprovou visualmente a composição mobile e autorizou o início da P03. P02 ainda não foi publicada.


### P03 — Modal de edição independente (aprovada visualmente; não publicada)

Modal na página atual com seis seções: perfil/capa, nickname, descrição, signo e arcano. Rascunhos independentes para nickname e descrição, validação de nickname reservado, limite de descrição, reutilização dos editores de fotos e seletores místicos, cancelamento por Voltar e remoção opcional do arcano. Persistência seletiva e bloqueio quando não há sessão ativa; armazenamento com falha mantém dados anteriores. Navegação por teclado e foco de retorno conferidos.

Capturas: artifacts/p03-edit-modal-desktop.png e artifacts/p03-edit-modal-mobile.png. Validação Edge inclui fluxo de edição, cancelamentos, imagens, seletor e rota de edição sem formulário; overflow mobile ausente a 320 px. 391/391 testes; build aprovado com 631,92 kB inicial. A Criadora aprovou visualmente a P03. Não publicada.

### P04 — Separação da personalização inicial (aprovada visualmente; não publicada)

RF-05 mantém o formulário atual para novas contas sem perfil salvo. O acesso direto a `?mode=create` agora verifica o perfil persistido antes de mostrar o formulário: um perfil existente e ativo permanece na página de perfil; um perfil existente e inativo recebe a opção de retomada; apenas uma conta sem perfil segue para a personalização inicial. A detecção usa o `zodiacId` obrigatório como marcador já existente, sem migração e sem alteração de autenticação ou persistência. Perfis legados incompletos preservam dados e usam o caminho de edição do perfil.

Capturas Edge reais com estados isolados: `artifacts/p04-creation-desktop.png`, `artifacts/p04-creation-mobile.png`, `artifacts/p04-existing-profile-desktop.png` e `artifacts/p04-existing-profile-mobile.png`. O navegador confirmou ausência de formulário inicial para um perfil legado incompleto em `?mode=create`, presença do formulário para conta nova e ausência de erros de página. Suíte completa: 395/395 em 36 arquivos; build de produção aprovado (632,03 kB inicial, aviso 650 kB, erro 1 MB); `git diff --check` sem erros, apenas avisos LF/CRLF. P04 aprovada visualmente pela Criadora; não publicada.

### P05 — Grade dos arcanos maiores (visualmente aprovada pela Criadora; não publicada)

A grade de seleção usa 22 SVGs próprios, associados individualmente aos IDs existentes. Os ícones dourados têm dimensões e molduras circulares uniformes; os nomes permanecem completos e quebram linha. A mudança se limita à grade: cartas ilustradas completas, numeração e metadados permanecem no perfil e no preview. Com um preview de arcano aberto, a troca do cursor atualiza o conteúdo sem atraso e não modifica a seleção; Aplicar e Voltar mantêm seus comportamentos.

Capturas reais Edge com perfil de teste: `artifacts/p05-arcana-grid-desktop.png` (grade completa, 22 itens), `artifacts/p05-arcana-grid-mobile.png`, `artifacts/p05-arcana-grid-mobile-lower.png` e `artifacts/p05-arcana-preview-desktop.png`. Edge confirmou 22/22 SVGs carregados, zero nomes cortados, scrollWidth de 390 px e aplicação explícita sem seleção por hover. A prévia preservou a carta completa, número, arquétipo, significado e palavras-chave; ao alternar O Mago → O Louco, atualizou imediatamente. Suíte: 399/399 em 36 arquivos; build de produção aprovado (bundle inicial 632,55 kB; aviso 650 kB; erro 1 MB). Aprovação visual da P05 registrada; não publicada.

### P06 — Catálogo zodiacal (implementada e validada; aguardando aprovação visual)

Foram produzidas as oito ilustrações ausentes de signos (Touro, Gêmeos, Câncer, Leão, Virgem, Sagitário, Capricórnio e Aquário), cada uma em PNG 1024×1024, mantendo a moldura de medalhão astral em ouro, ametista e obsidiana. Os quatro PNGs zodiacais existentes e os 12 emblemas SVG foram preservados. O seletor associa cada arte ao ID correspondente e não exibe mais a mensagem obsoleta de ilustração pendente para esses signos. Períodos, elemento, palavras-chave, significados e botões existentes foram mantidos.

Capturas reais Edge: `artifacts/p06-zodiac-desktop.png` e `artifacts/p06-zodiac-mobile.png`; catálogo completo em `artifacts/p06-zodiac-contact-sheet.png`. O navegador carregou os 12 PNGs e os 12 SVGs sem falhas, e a viewport mobile de 390 px não apresenta overflow. Testes: 403/403 em 37 arquivos; build de produção aprovado com bundle inicial de 633,74 kB e os 12 PNGs copiados ao output para Pages na raiz. `git diff --check` aprovado, com avisos apenas de normalização LF/CRLF. Aprovação visual pendente; P07 e publicação aguardam aprovação.
