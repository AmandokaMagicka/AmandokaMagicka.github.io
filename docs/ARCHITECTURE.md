# Arquitetura

## Estrutura

```text
src/
├── engine/dice/   # motor TypeScript puro, independente de Angular
├── engine/rules/  # regras puras organizadas por subetapa F03
└── app/
    ├── core/
    │   ├── dice/      # persistência do histórico local
    │   ├── profile/   # modelo e regras do perfil
    │   ├── services/  # integrações de infraestrutura
    │   └── storage/   # persistência local versionada
    ├── features/dice/ # interface de dados e rolagens
    ├── features/home/ # páginas da fundação
    ├── features/profile/ # perfil local
    ├── shared/components/
    └── app.config.ts  # provedores globais
```

## Limites

- Componentes standalone cuidam de apresentação e navegação.
- Serviços em `core` não dependem de componentes.
- `LocalStorageService` oferece `get`, `set` e `remove` com envelope de versão 1. Valores inválidos ou de outra versão são removidos e lidos como ausentes.
- LocalProfileService mantém e migra o perfil local no LocalStorage, preserva `createdAt` e a identidade migrada da Criadora ao editar. Nickname reservado e disponibilidade conhecida ficam em módulo independente. Fotos pessoais ficam no IndexedDB por `ProfileImageService`; o perfil guarda somente a referência e nunca os bytes.
- Em F01-R4, `LocalProfileService` mantém o estado ativo separado do perfil persistido e registra a sessão em uma chave LocalStorage própria. Na inicialização, só restaura a sessão se a marca existir e o perfil salvo for válido. `activate()` retoma o registro local e `deactivate()` remove somente a marca de sessão; o cabeçalho lê `activeProfile`. Criação exige signo, e o fluxo de entrada local não usa senhas nem representa autenticação.
- `src/app/core/profile/profile-avatars.ts` define os cinco avatares antigos mais 12 signos e 22 arcanos maiores, organizados por grupo. `profile-image.service.ts` valida PNG/JPEG/WebP por MIME, assinatura e limite de 5 MB, e acessa o IndexedDB sem dependências externas.
- `src/engine/dice` não importa Angular. Analisa e executa um grupo de dados com modificador inteiro, recebe uma fonte aleatória substituível e retorna faces lançadas, faces usadas, total e eventual face natural selecionada do d20. Modos Vantagem/Desvantagem em grupos de dados pertencem somente ao rolador livre; `src/engine/rules/checks.ts` conserva a resolução oficial de dois d20 para campanhas.
- Limites do motor: 100 dados por conjunto e modificador absoluto de 1.000.000. No rolador livre, Vantagem/Desvantagem lança dois conjuntos com a mesma quantidade e seleciona o de maior/menor soma; o modificador ocorre uma vez após a seleção. Essa extensão não se aplica às regras de campanha. A resolução oficial de testes d20 está em `src/engine/rules/checks.ts`.
- `DiceHistoryService` usa `LocalStorageService`, filtra entradas inválidas ao ler e conserva no máximo 100 resultados.
- `src/engine/rules/abilities.ts` implementa F03-A sem Angular: score base, modificações, valor efetivo, modificador tabelado, array padrão, point buy, rolagem 4d6 descartando o menor e aumentos de atributos de background.
- `src/engine/rules/proficiencies.ts` implementa F03-B sem Angular e reutiliza os modificadores F03-A; valida concessões externas, incluindo Expertise, sem acumular bônus indevidos.
- `src/engine/rules/hit-points-armor.ts` implementa F03-D sem Angular; reutiliza dados, atributos e treinamento com escudos e mantém cálculos de PV/CA rastreáveis.
- `PublicDataService` lê JSON tipado via `HttpClient`. Requer URL base explícita e aceita somente caminhos relativos terminados em `.json`.
- A URL pública fica sem configuração até os repositórios existirem; sem backend, autenticação ou credenciais no frontend.
- Não grave imagens em LocalStorage. Referencie arquivos por caminhos/URLs em dados estruturados.
- Rotas atuais: `/`, `/sobre`, `/legado`, `/perfil` e `/dados`; caminhos desconhecidos redirecionam para `/`. A apresentação pública `/legado` lê `LocalAccountService.signedIn` somente para escolher a chamada final e emite um evento de interface para abrir o modal de cadastro do shell; não inicializa tempo ou conquistas.
- O workflow `.github/workflows/pages.yml` publica o build estático no domínio raiz `https://amandokamagicka.github.io/` a cada push em `main`; usa `/` como base e duplica o shell em `404.html` para fallback de rotas.

O motor de regras futuro deve permanecer independente do Angular e será definido quando sua funcionalidade for autorizada.

F03-A é documentada em [Atributos e modificadores](ABILITY_RULES.md). F03-B está documentada em [Perícias e proficiências](PROFICIENCIES.md); seu motor reutiliza os cálculos de F03-A. F03-C está documentada em [Resolução de testes](CHECK_RESOLUTION.md) e compõe os motores F02/F03-A/F03-B sem dependência Angular. As subetapas seguintes permanecem fora do escopo até autorização.

F03-D está documentada em [Pontos de vida e classe de armadura](HIT_POINTS_ARMOR.md); seu motor reutiliza F02/F03-A/F03-B; o consumo e a recuperação de dados de vida foram integrados na F03-F.

`src/engine/rules/checks.ts` registra resolução d20, modificadores com fontes, CD e margem; reutiliza `rollDiceExpression`, `calculateAbilityModifier`/`effectiveAbilityScore` e regras de proficiência existentes. Inspiração Heroica substitui um dado por chamada e não gerencia o recurso persistente. Entradas inválidas de listas e índices de rerrolagem são rejeitados antes da rolagem.

F01-R3 acrescenta campos opcionais de identidade simbólica e referência futura de capa ao modelo local, sem alterar nem eliminar campos legados. `LocalProfileService.updatePersonalization` atualiza esses campos. `AchievementService` mantém catálogo e contrato de eventos idempotente fora da apresentação; os sistemas de jogo ainda não emitem eventos. Estado e limitações em [Legado do Aventureiro](ACHIEVEMENTS.md).

`TimeTrackingService` inicializado no shell usa Page Visibility API, checkpoints de um segundo, relógio injetável, lease entre abas e persistência local. `VisibleTimeAccumulator` é determinístico e limita checkpoints atrasados. Tempo por campanha/personagem não está ligado ao motor de aventura; `FutureCampaignTimeContract` é preparatório. `LegacyNotificationService` enfileira desbloqueios e pausa o timeout enquanto há foco/interação.

F01-R1 está documentada em [Perfil local e expansão](PROFILE.md), incluindo migração do perfil legado, fotos no IndexedDB e limites de segurança do título local.

F01-R2 centraliza a reserva de `Amandoka`, `Amandoka Magicka` e `Amandoka Mágicka` em `src/app/core/profile/reserved-nickname.ts`. A validação separa normalização e similaridade: NFKD remove diacríticos; homoglifos comuns e leetspeak são mapeados; pontuação, espaços, caracteres invisíveis e demais separadores são removidos; sequências duplicadas são reduzidas. Janelas do nickname são comparadas contra cada nome por Damerau–Levenshtein: até uma edição para `amandoka` e até duas para os nomes compostos. Essa política heurística local tem falsos positivos/negativos possíveis e não fornece prova de identidade ou unicidade global. A autorização de título continua vinculada ao marcador local migrado do perfil legado; exclusividade efetiva exige validação remota autenticada.

Vantagem e desvantagem foram conferidas no [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf), seção “Playing the Game — D20 Tests”. Consulte também o [hub oficial do SRD](https://www.dndbeyond.com/srd). Detalhes em [Motor de dados e rolagens](DICE_ENGINE.md).

F03-E adiciona `conditions.ts`, motor independente do Angular para as 15 condições 2024, múltiplas fontes, imunidades, durações, condições implicadas e contratos de efeito. `checks.ts` depende do motor de condições em uma direção e consome efeitos d20. Traduções pt-BR ficam isoladas em `condition-labels.pt.ts`; movimento, ataques, ações e dano são contratos pendentes. Detalhes, regras por condição, referências e validação estão em [Condições e estados](CONDITIONS.md).


F03-F compõe `rests.ts` com os motores F02/F03-A/F03-D/F03-E. Restituições são determinísticas dado estado, relógio de jogo e fonte aleatória; `RestResult` registra snapshots, consumo, benefícios e fontes. Recursos recuperáveis declaram restauração parcial ou integral, sem catálogos de classe/magia. Detalhes em [Descansos e recuperação](RESTS.md).


F01-R4 keeps symbolic identity in the profile model but separates it from portrait options. LocalProfileService.save validates the mandatory zodiac at the persistence boundary; migration/read paths continue to accept legacy profiles without a sign. The selector serves four static sample images from public/assets/mystic. No art generation runs in the application.

Major Arcana art is a static catalog of 22 PNG assets under `public/assets/mystic`, resolved by `ProfilePage.sampleArt()` from the stable avatar IDs. Accessible names and Roman card numbers are interface text; art remains separate from portrait selection and has no gameplay effect.

## Emergency stabilization audit (2026-12-02)

The 6,383 local pending entries (about 503 MB) came from temporary Edge profiles and captures under `artifacts/`. `.gitignore` now excludes that directory, `test-results/`, `playwright-report/`, and common automation profile/cache paths. The local files were preserved, and all 49 real assets in `public/` remain in the build. History contains 17 tracked PNG captures but no browser profiles, databases, cookies, or credentials.

Validation: 300 tests across 25 files passed; `npm run build:pages` passed with the existing home CSS warning (7.97 kB / 4 kB); `git diff --check` passed with line-ending notices. The Pages workflow uses `/amandoka-magicka/` and copies `index.html` to `404.html`. The homepage and two primary assets returned 200. `/perfil` and `/dados` return HTTP 404 although the fallback serves the Angular shell and current bundle. Browser interaction review, console logs, and a complete network trace remain outstanding.

## F01-R5 — Complete visual redesign

The 2026-12-02 visual pass introduces an original SVG moon sigil, a generated static cinematic citadel scene, a home experience that links only to currently available profile and dice features, and shared visual treatments across the application shell, profile, and dice views. The two-column mobile navigation preserves visibility without horizontal scrolling. It changes presentation only and preserves the existing profile, creator-protection, persistence, notification, achievement, time-tracking, audio, and dice systems.

The written brief arrived without its approved mockup image; visual comparison to that reference remains open. Four zodiac samples and all 22 Major Arcana illustrations are retained. Eight zodiac medallions remain on the art backlog; target dimensions and visual direction are recorded in `DESIGN.md` and `MEMORY.md`. Browser evidence is saved in `artifacts/`.

## F03 — catálogos e fronteiras dos motores (2026-12-02)

`src/engine/catalog` contém validadores de manifesto, registros e referências, mais adaptadores para perícias F03-B e classes/dados de vida F03-D. `CatalogDataService` carrega os 15 JSON locais versionados; `PUBLIC_DATA_BASE_URL` continua sem configuração. Os 867 registros preservam status de execução; conteúdo pendente é dado de referência e não deve ser tratado como regra executável.

A auditoria final integrou F03-G e F03-H. Testes e limites estão em [RULES_INTEGRATION.md](RULES_INTEGRATION.md), dados e proveniência em [SRD_CATALOGS.md](SRD_CATALOGS.md). F04 pode compor os contratos de atributos, perícias, PV e dados de vida, mas precisa definir o modelo agregado de personagem, suas invariantes e concessões automáticas por espécie/classe/antecedente. Combate, movimento, resistência a dano, magia, características e progressão detalhada permanecem sistemas futuros.

## F01-R6 — contas locais e perfil (2026-12-02)

LocalAccountService mantém múltiplas contas locais, nickname normalizado e verificador de senha PBKDF2/SHA-256 com salt aleatório gerado por Web Crypto. A senha original nunca é persistida. A sessão persistente só é marcada quando a opção de manter conectado está ativa. Cada conta usa uma chave de perfil isolada; o registro legado global continua migrável e a migração canônica continua sendo a única origem de creatorIdentity. A proteção local de nickname reservado não demonstra identidade e não garante unicidade fora deste navegador.

O modal é parte do shell e alterna cadastro/login sem navegação. Após cadastro, a rota de perfil inicia apenas a personalização; nickname é herdado da conta, e foto/capa são opcionais. Signo validado continua obrigatório no salvamento final. Draft estruturado de opções fica em LocalStorage dentro do registro da conta; bytes de imagem ficam no IndexedDB via ProfileImageService. Logout remove somente a sessão ativa. Exclusão de conta remove a credencial e o perfil associado, preservando contas irmãs.

Esta autenticação é uma camada de teste local, sujeita a alteração pelo próprio navegador e sem recuperação, e-mail, provedor social, verificação remota ou proteção de identidade global. Credenciais de publicação não entram no frontend. A URL PUBLIC_DATA_BASE_URL segue null; não há exportação/publicação de JSON de teste até aprovação de dados e destino externos.

## F04-A — modelo e persistência de personagens

`src/engine/characters` contém modelo, validação, derivação e migração puros, compostos pelos tipos dos motores F02/F03. `CharacterService` exige sessão ativa local e persiste uma coleção mult personagem por conta via `LocalStorageService`, com namespace pela conta e sua data de criação; IDs usados permanecem reservados mesmo após exclusão. `CatalogDataService.loadBundle()` fornece catálogo e manifesto para validar IDs e registrar compatibilidade do snapshot. Rascunhos só ficam jogáveis pela operação validada `complete`; campanhas não são vinculadas nesta etapa.

O editor visual da miniatura (MiniatureAppearanceEditorComponent) é reutilizado na etapa de aparência do criador e na edição pela biblioteca. Suas configurações continuam dentro de CharacterRecord.miniatureAppearance; o catálogo public/data/character/miniature-components.json declara as artes, compatibilidade, âncoras, cores e estado de produção. A F05-J disponibiliza duas bases corporais sem rosto e camadas iniciais independentes para olhos, sobrancelhas, nariz, boca e cabelo curto, com recoloração sombreada de pele e íris. As versões corporais originais com rosto fechado foram preservadas. Componentes sem arte permanecem pendentes.

Esquema, estados, migração e limites estão em [CHARACTERS.md](CHARACTERS.md). F04-A não altera interface, perfil ou imagens. Progressão detalhada de XP e integração de campanha permanecem pendentes.

## F02-R4 — fronteira da física 3D
`ArcaneDiceTable` encapsula a dependência visual Dice Box e só inicializa após solicitação explícita de rolagem. A página passa a expressão/modo, recebe faces encerradas e encaminha os valores a `resolveDiceRollFromFaces`; fallback chama o motor aleatório normal. Os assets MIT do tema são servidos de `public/assets/dice-box/`, e o caminho via `document.baseURI` atende subdiretórios do GitHub Pages. O bundle e renderer são lazy; não afetam outras rotas.

## F04-B — referências de classe e espécie

`src/engine/characters/class-species.ts` é uma regra TypeScript pura. Deriva opções de classe/espécie/subclasse dos catálogos carregados por `CatalogDataService`, usa `toEngineClassReference` do adaptador F03 e `effectiveAbilityScore` do motor F03-A. `validateCharacter` aplica validação estrutural a rascunhos; `validatePlayableCharacter` exige espécie/classe, limite de nível, subclassificação no marco SRD e elegibilidade de multiclasse. Concessões e características não são executadas nesta etapa.

## F04-C — escolhas de origem

`src/engine/characters/origins.ts` é TypeScript puro e projeta `mechanics.creation` dos quatro registros de antecedente F03-G em aumentos F03-A, concessões F03-B, talentos de origem e pacotes de equipamento referenciados por ID. `replaceCharacterBackground` remove apenas concessões cuja fonte identifica o antecedente anterior; outros grants permanecem. Idiomas e talentos usam referências de catálogo existentes com proveniência opcional validada pelo agregado `CharacterRecord`.

Talentos expõem categoria, pré-requisitos, repetibilidade e benefícios pendentes. O consumidor valida pré-requisitos de nível, atributos e nomes de features presentes na progressão catalogada. F04-F aplica pacotes iniciais e referências de itens ao inventário sem executar efeitos de talentos, aumento de atributo ou benefícios gerais de classe/espécie. O registro `languageCategory` diferencia Standard/Rare no catálogo; seleção inicial e concessões adicionais mantêm suas fontes, sem entradas repetidas pelo mesmo idioma.

## F04-D — distribuição e projeções de atributos

O motor puro `src/engine/characters/ability-distribution.ts` coordena métodos de criação sem replicar regras: array e distribuição aleatória passam por F03-A/F02, point-buy reutiliza custos F03-A e aumentos de antecedente usam o contrato F04-C/F03-A. O método e o pool aleatório são persistidos no personagem; leitura valida apenas os dados salvos e nunca rola novamente. Scores base/modificações permanecem a fonte de verdade; efetivos e derivados são projeções dos motores F03. A validação do agregado já aciona os contratos de atributos para multiclasse e talentos.

## F04-E — concessões rastreadas

O motor de personagem mantém escolhas de proficiência separadas das concessões efetivas. CharacterService reconcilia fontes de classe, espécie, antecedente, talento e subclasse antes da validação/persistência; concessões não geridas permanecem intactas. Conclusão valida todas as escolhas obrigatórias de F04-E e os contratos F03-B/C seguem calculando proficiência efetiva, perícias, salvaguardas e Percepção passiva.

## F04-F — equipamento inicial

`src/engine/characters/starting-equipment.ts` modela os pacotes de classe inicial e antecedente sobre os catálogos existentes. A seleção grava itens, quantidades, moedas e proveniência; reconciliar uma mudança de origem em um rascunho remove apenas concessões iniciais obsoletas. Classes adicionadas por multiclasse não dão pacote, e personagens concluídos não recebem outro pacote por alterações posteriores. Inventário inicial, espaços equipados, carga, armadura/escudo, treinamento, impedimentos, propriedades de armas e proficiência de ferramenta são projeções puras. Regras, catálogos e limites estão em [EQUIPMENT.md](EQUIPMENT.md).

## F04-G — conjuração

`src/engine/characters/spell-selection.ts`, `spell-slots.ts`, `special-spells.ts` e `spell-reconciliation.ts` mantêm regras em TypeScript puro, reutilizam os catálogos de magias e `RecoverableResource` de F03-F, e não importam Angular. `CharacterService` compõe a reconciliação antes de validar e persistir; referências de escolha guardam fonte e atributo, e recursos preservam gastos entre atualizações. Espaços convencionais e Pact Magic têm identidades distintas, e a progressão multiclasse não altera os círculos que cada classe aprende.

A descrição dos contratos, características cobertas, regras SRD e limites de execução está em [SPELLCASTING.md](SPELLCASTING.md). Esta etapa não inclui telas de seleção ou conjuração durante campanhas.

## Miniaturas táticas preparatórias (F05-H)

`getCreatureSizeCategory` lê tamanho estruturado da espécie/monstro e aceita o traço legado `Size`. `getTacticalCellFootprint` e `placeTacticalMiniature` são projeções geométricas puras: retornam dimensões da ocupação e posição ancorada em pixels, sem regras de movimento ou combate. `fitMiniatureComposition` mantém o aspecto da miniatura dentro da ocupação. `TacticalMiniatureTokenComponent` é uma camada reutilizável para tokens de personagens, NPCs e criaturas; recebe os indicadores de seleção/estado sem alterar o modelo mecânico e delega as imagens a `MiniatureCompositionComponent`. `MiniatureImageProcessorService` deduplica recolorações em andamento e concluídas por asset/paleta, com limite de 256 resultados.

O contrato de publicação das imagens é definido em `public/data/character/miniature-components.json`: quadro transparente RGBA de 1024×1024 px, origem no topo esquerdo, `position` atual (0, 0), âncoras normalizadas e caminhos individuais. Os 13 componentes catalogados seguem pendentes (`availableImagePaths` vazio); os requisitos de transparência, posicionamento e âncoras por arquivo estão em [CHARACTERS.md — F05-I](CHARACTERS.md#especificação-para-as-artes-definitivas-pendentes). Composição, editor, persistência e projeções táticas funcionam sem os PNGs finais e informam a ausência de arte. O token é preparatório: tabuleiro, movimento e combate não fazem parte da F05.
