# Arquitetura

## Direção e implementação pós-MVP — pacotes e regras modulares (2026-12-12 em diante)

Esta seção registra a direção incremental e o estado implementado após o MVP `v0.1.0`. O diagnóstico de partida abaixo é uma fotografia de 12/12, anterior às etapas V02; o estado de encerramento da V0.2 está registrado adiante. O primeiro sistema ativo permanece D&D 2024 com SRD 5.2.1, carregado localmente e pronto para jogar. Angular, TypeScript, GitHub Pages e armazenamento local permanecem a base, sem backend, serviços pagos, IA externa ou novas dependências.

### Diagnóstico de partida (12/12/2026, antes da V02)

- `src/engine/rules`, `src/engine/dice`, `src/engine/characters` e `src/engine/adventure` mantêm boa parte das regras e transições em TypeScript puro, sem Angular. `src/app/features` apresenta fluxos; serviços `core` integram carregamento e persistência.
- `CatalogDataService` carrega `public/data/manifest.json` e os 15 catálogos como um bundle implícito, com validação de forma, contagem, IDs únicos e referências. O manifesto contém `formatVersion` e `sourceVersion`, mas ainda não declara identidade/versionamento de pacote, dependências, conflitos, prioridade, regras ou compatibilidade entre pacotes.
- Os IDs atuais são slugs estáveis por categoria, globalmente únicos no conjunto, sem namespace de pacote. Adaptadores e consumidores consultam esses IDs diretamente; por exemplo, criação de personagem usa catálogos globais e `magic.ts`/`combat-participants.ts` mantêm allowlists de efeitos executáveis.
- `CharacterRecord` persiste referências de catálogo e `catalogSnapshot: { formatVersion, sourceVersion }`; ainda não registra o conjunto exato de pacotes que deu origem a cada escolha. Validação pode rejeitar uma referência ausente, mas não resolve múltiplas versões do mesmo conteúdo.
- `AdventureCampaignSaveV1` conserva estado JSON e valida aventura/cenas estáticas atuais, runtime e criaturas suportadas. O personagem persistido continua autoritativo para ficha, recursos, inventário e progressão; o save da campanha é um agregado separado. O storage separa escopo de conta, personagem e aventura e preserva payloads inválidos/futuros.
- `LocalStorageService` fornece envelope v1 e `inspect()` não destrutivo. Há migradores próprios de formato para personagem, save, perfil e outros domínios, mas não um registro geral de migrações ou migração transacional de vários agregados.
- Efeitos mecânicos ainda não são conteúdo declarativo geral: regras executáveis vivem nos motores TypeScript, e o catálogo classifica os demais registros como pendentes. A execução da aventura seleciona efeitos fechados e confere os metadados de catálogo antes de aplicá-los.

Conclusão da auditoria: é possível introduzir pacotes sem reescrever os motores existentes. O risco maior é compatibilidade: identificadores globais e versões de catálogo hoje são pressupostos por saves, adaptadores e interfaces. A migração deve adicionar uma resolução de pacotes ao redor dos contratos atuais e migrar consumidores em etapas. A fotografia verificável de IDs, catálogos e consumidores V02-01 está em [V02_COMPATIBILITY_BASELINE.md](V02_COMPATIBILITY_BASELINE.md), com baseline em `official-compatibility-baseline.spec.ts`.

### Camadas propostas

1. **Shell e apresentação Angular:** rotas, componentes standalone e escolha guiada; não contém regras. A opção padrão inicia com o sistema D&D e pacote SRD já selecionados.
2. **Serviços de aplicação:** carregam conteúdo local, resolvem o conjunto ativo, coordenam comandos e persistência, traduzem erros para a interface. Não interpretam texto livre como instrução executável.
3. **Domínio/engine TypeScript puro:** mantém transições imutáveis, validação e motores atuais. O motor recebe `RulesetContext`/índices de conteúdo já resolvidos, IDs e entradas tipadas; não importa Angular, LocalStorage, rede ou componentes.
4. **Pacotes de conteúdo:** documentos JSON versionados para catálogos, aventuras, mapas, textos e declarações de efeitos. O pacote não pode trazer JavaScript, HTML executável, templates, URLs de código ou expressões avaliadas por `eval`/`Function`.
5. **Persistência local:** mantém agregados account-scoped já existentes; registra referências e versões resolvidas para reproduzir partidas e preservar dados.

O **ruleset** identifica regras e versão do motor compatível; um **content pack** fornece dados e conteúdo. A edição padrão será uma configuração empacotada e selecionada por padrão, equivalente ao estado jogável atual. Conteúdo SRD, regras de D&D e conteúdo Amandoka não devem se tornar um único catálogo mutável.

### Contrato mínimo de pacote

O contrato implementado da versão 1 está em [V02_PACKAGE_SCHEMA.md](V02_PACKAGE_SCHEMA.md): `amandoka-magicka.content-pack`, `schemaVersion`, UUID URN, SemVer do pacote, `kind` (`content`, `ruleset`, `universe`), compatibilidade de regras/engine, dependências exatas, conflitos, proveniência/licença, registros, arquivos passivos e metadados. O formato rejeita propriedades desconhecidas e não contém código executável.

- Namespaces conceituais são `srd`, `amandoka` e `homebrew`; não há campo de namespace controlável pelo pacote. A aplicação reconhece apenas IDs de pacotes builtin registrados. O SRD está reservado como `urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465`; `amandoka` fica reservado para identidade que a aplicação vier a registrar. Todo ID de pacote não registrado é pessoal/Homebrew, qualquer que seja seu nome ou autoria declarada.
- Referências continuam no contrato único da V02-02: `packageId`, `category`, `recordId`, `revision`, `relation`. Os IDs históricos dos 872 registros SRD resolvem pelo mapa [V02_ID_MIGRATION.md](V02_ID_MIGRATION.md) e [V02_LEGACY_ID_MAP.json](V02_LEGACY_ID_MAP.json). O ID legado completo fica em `recordId`: retirar seu prefixo criaria quatro colisões entre categorias e violaria a unicidade global de registros do schema v1.
- IDs são estáveis e não derivam de nome visível. Nomes/localizações podem mudar sem alterar identidade. Aliases não normalizam nem traduzem; referências legadas desconhecidas permanecem intactas para inspeção ou remapeamento explícito.
- SemVer distingue patch (correção sem alteração incompatível de contrato), minor (conteúdo/capacidade aditiva compatível) e major (quebra de esquema/semântica). `schemaVersion` do documento é independente da versão do conteúdo; `engineApi` declara capacidades/funções necessárias.
- Dependências são exatas para saves e partidas reproduzíveis. O resolvedor monta o fecho de dependências, rejeita ciclo, pacote ausente/incompatível e dependência duplicada com versão diferente. Conflitos declarados sem política de escolha são erro; não há “último arquivo vence”. Sobreposição exige substituição explícita do ID qualificado, permissão do pacote substituído, compatibilidade declarada e escolha visível. Empate ou múltiplos substitutos bloqueiam ativação.
- O conjunto resolvido é imutável durante uma sessão/campanha. Desabilitar remove o pacote de seleções futuras; não apaga arquivo nem save. A operação é bloqueada quando uma ficha/campanha ativa o referencia. Saves arquivados preservam pins; enquanto um pin não puder ser resolvido, podem ser inspecionados/exportados e não devem ser carregados com regras substitutas silenciosamente.
- Sem pacotes adicionais, a UI usa o conjunto padrão pré-resolvido e evita expor gerenciamento a quem só quer jogar.

### Efeitos mecânicos declarativos e seguros

Efeito é dado validado por um interpretador puro de linguagem pequena, fechada e versionada; nunca código do autor. Cada declaração identifica gatilho, seletores tipados, pré-condições, alvos, operações permitidas, duração, custo/recurso, stacking e proveniência. O conjunto inicial de operações reutiliza motores existentes: modificar valor derivado por chave aprovada, conceder/remover proficiência/referência, conceder recurso recuperável, alterar PV/dano tipado e adicionar/remover condição suportada. Capacidades ainda não implementadas são rejeitadas na validação, não ignoradas.

O avaliador aceita apenas nós discriminados do schema (constantes numéricas limitadas, enumerações, comparações, booleanos, referência a atributo/nível/proficiência/condição, e operações explícitas). Sem loops, chamadas, acesso a propriedades arbitrárias, I/O, relógio global, aleatoriedade implícita ou recursão não limitada. Profundidade/tamanho/listas/quantidades têm limites; aleatoriedade entra como dependência explícita do motor quando a regra permitir. Cada efeito resulta em transição validada e evento explicável com fonte. Os efeitos executáveis existentes podem ser adaptados um por um; não se promete que toda característica textual do SRD se torna executável apenas por criar editor.

### Validação e ativação

Importação/ativação validará, em ordem: JSON e limites de tamanho; versão de schema e capacidades do engine; IDs/formato; caminhos locais; origem/licença; dependências e compatibilidade; conflitos/substituições; referências após resolver todo o conjunto; tipos e intervalos dos efeitos; ciclos de referência/campanha; fixtures de domínio e consistência. Falha deixa o conjunto anterior intacto. Erros indicam pacote, arquivo, caminho e motivo de modo recuperável.

Conteúdo do próprio projeto pode passar por validação de build/testes; conteúdo criado/importado localmente passa pela mesma validação em runtime. Validar significa verificar formato e regras declaradas, não certificar equilíbrio, fidelidade legal/editorial ou confiabilidade de autoria.

### Versionamento, saves e migração

- Manter separadas a versão do envelope LocalStorage, versão do schema de agregado, versão do pacote, versão de conteúdo, versão de regra e versão do engine. Não reutilizar `schemaVersion: 1` existente com semântica nova.
- Novos campos começam opcionais/aditivos nos tipos atuais. Um campo `contentSet` (ruleset ID/version + pins do fecho de pacotes) entra primeiro em novos personagens/campanhas; registros legados recebem associação lógica ao conjunto padrão apenas após referências serem resolvidas. Não sobrescrever seu `catalogSnapshot` histórico.
- A campanha nova grava os pins de pacote e IDs qualificados; o snapshot de estado mecânico continua ser JSON simples. Catálogos pinados resolvem nomes e textos. Regras ausentes/incompatíveis bloqueiam continuação segura com saída de inspeção/exportação, sem conversão silenciosa.
- Migrações são sequenciais, puras e identificadas `from -> to`; validar o resultado antes da gravação. Para uma chave, escrever envelope novo somente após transformação completa. Para migração multi-chave, preparar todos os resultados, registrar plano/revisão e aplicar com journal recuperável; preservar originais até confirmar todas as escritas. Quota/erro/storage indisponível aborta sem apagar origem. Migração nunca reinterpreta eventos idempotentes nem reaplica recompensas.
- Importação/exportação de pacote/personagem/campanha valida todo o payload antes da gravação e não concede privilégios de conta. Conteúdo editável não altera identidade, sessão, namespace de conta nem chaves de storage.

#### V02-09 — Journal e migração explícita

`src/engine/storage/recoverable-migration-journal.ts` implementa um journal write-ahead puro para as chaves exatas allowlisted de personagens, seleção ativa e vínculos. A preparação valida o escopo da conta e persiste `beforeRaw`/`afterRaw` antes da primeira alteração; cada `step()` grava uma chave por vez e checkpointa o estado. `recover()` retoma ou reverte somente por chamada explícita, e o estado `rolling-back` mantém a direção correta após interrupção do próprio rollback. Rollback restaura apenas valores que ainda são exatamente o destino da própria transação; conflito preserva o terceiro valor encontrado. O journal terminal conserva as cópias originais.

`ContentDataMigrationService` fornece prévia e steps registrados em código para as chaves account-scoped de seleção de pacotes ativos e sidecars de vínculos. Alterações em pins/referências pedem reconhecimento explícito. `CharacterService` mantém projeção de leitura em memória para lojas legadas sem persistir conversão; a escrita normal fica bloqueada até prévia/aplicação explícitas. Seus journals podem ser inspecionados e recuperados após reload por ID. Gravações de personagem, seleção ativa e vínculos usam o mesmo bloqueio por conta; escrita de personagem também compara o snapshot bruto para recusar conflito. Saves de campanha v1 e personagens já v1 continuam nos contratos atuais. Os sidecars ativos também estão em v1, portanto não há step de produção pendente para eles. Migrações explícitas exigem Web Locks entre contextos. Arquitetura detalhada, diagnósticos e limites em [V02_MIGRATIONS_RECOVERY.md](V02_MIGRATIONS_RECOVERY.md).

### Estratégia incremental e compatibilidade

V0.2 entregou contrato, validação/resolução, pacote nativo SRD com adaptador, seleção account-scoped e vínculos versionados em sidecars. O pacote `D&D — SRD 5.2.1@1.0.0` é uma projeção somente para leitura dos 15 catálogos oficiais; não cria cópia editável. A seleção geral exige o SRD e persiste pins exatos; vínculos de personagem/campanha registram regras, pacotes e referências, com exportação complementar. Os consumidores existentes e os contratos `CharacterRecord`/`AdventureCampaignSaveV1` permanecem v1 e continuam pelo caminho legado compatível. Leituras legadas recebem uma projeção em memória; migração da loja de personagens requer prévia e aplicação explícitas, sem conversão automática.

O journal write-ahead suporta recuperação, retomada e rollback explícitos para mudanças multi-chave account-scoped, protegidos por Web Locks entre contextos. Pins e dados incompatíveis são preservados quando uma release não está disponível. A V04-01 adiciona autoria local de pacotes e validação/resolução, sem instalar o pacote como conjunto ativo nem importar arquivos.

Os snapshots globais de pacote, resolvedor e conjunto ativo continuam com `mechanicallyExecutable: false`. A V04-05 acrescenta capacidade por efeito somente depois de validar DSL, origem exata, release ativa, vínculo e consumidor. O dispatcher atual aceita apenas combinações fechadas e já consumidas pelo motor d20; os demais efeitos permanecem indisponíveis. Não interpretar texto, efeitos ou código de pacote como comportamento de jogo.

As verificações da homologação V02-10 e limitações da comparação com o SRD estão em [V02_COMPATIBILITY_BASELINE.md](V02_COMPATIBILITY_BASELINE.md) e [POST_MVP_ROADMAP.md](POST_MVP_ROADMAP.md). A release `0.2.0` foi preparada localmente; publicação depende da autorização final aplicável.

### V04-01 — biblioteca local e editor comum de pacotes

`LocalContentPackService` mantém releases pessoais na chave account-scoped `local-content-packs.<scope>`, dentro do envelope de `LocalStorageService`. A escrita usa o bloqueio exclusivo por conta e compara novamente a conta ativa antes de persistir. A versão de biblioteca e o wrapper de gerenciamento (`archived`, `createdAt`, `updatedAt`) ficam fora do schema JSON de pacote V0.2; exportar serializa somente o pacote validado.

Releases salvas são imutáveis. Edição e renomeação criam uma nova versão do mesmo ID, e duplicação gera outro ID UUID; arquivar altera apenas o wrapper e conserva versões. Assim, pins existentes em personagens, campanhas e sidecars não são reescritos. O editor não ativa pacotes e não altera os contratos v1 de personagem ou save.

A interface de autoria usa formulários; campos avançados permitem declarar compatibilidade, dependências exatas, conflitos e metadados simples. Proveniência de pacote é armazenada como `metadata.provenance` com documento, referência, seção e página, uma convenção inerte sobre o campo genérico do schema, sem extensão do contrato V0.2. Os validadores e `resolveContentPackSet` fornecem diagnósticos estruturais e de resolução. A biblioteca pode salvar estrutura válida mesmo se uma dependência estiver indisponível, preservando a referência e exibindo o bloqueio de resolução.

O carregamento distingue dados ausentes, inválidos, incompatíveis e indisponíveis por `LocalStorageService.inspect`. Corrupção ou versão futura não substitui dados automaticamente; a recuperação explícita arquiva os bytes brutos antes de criar uma biblioteca vazia. O SRD continua projeção oficial somente para leitura dos 872 registros e sua identidade reservada é recusada em qualquer gravação pessoal.

O estado, os testes e as evidências de navegador desta etapa estão em [V04_01_CONTENT_PACK_EDITOR.md](V04_01_CONTENT_PACK_EDITOR.md). Efeitos continuam não executáveis e editores de registros ficam para V04-02.

Não entram nesta direção: backend, sincronização, serviços pagos, IA externa, execução de script de pacote, assinatura em nuvem, reformulação visual obrigatória ou substituição em massa de saves. Decisões em aberto estão marcadas como dependentes da Criadora no Roadmap.

## Investigação F14-B

`src/engine/adventure/investigation.ts` mantém pistas, proveniência, hipóteses desbloqueadas, tentativas e consequências sem dependência da interface. `AdventureRuntimeState.investigation` integra o contrato serializável e o ledger F15; diálogo, exploração F10 e testes F03-C só revelam evidência após uma ação válida. A tela do tabuleiro consome esse domínio e não contém regras de dedução. Contratos, rotas de evidência e limites do mistério obrigatório estão em [INVESTIGATION.md](INVESTIGATION.md).

## Save/resume de campanha F18-A

`src/engine/adventure/campaign-save.ts` descreve `AdventureCampaignSaveV1` e valida o snapshot contra personagem, aventura, cenas estáticas, runtime, exploração e allowlist de criaturas. O estado do runtime por cena contém capítulos/objetivos, posições, diálogos, escolhas, pistas, hipóteses, deduções, combate/iniciativa, condições, concentração, recursos temporários e ledger de comandos/eventos; exploração é guardada em agregado paralelo indexado pela mesma cena. Os dados são JSON simples.

`AdventureCampaignStorageService` usa o `LocalStorageService.inspect` para diferenciar ausente, válido, malformado e versão incompatível. As chaves delimitam conta local (nickname normalizado + criação), personagem e aventura. Saves inválidos/futuros são preservados e bloqueiam sobrescrita; não existe migração automática entre versões. Isso é isolamento dentro deste navegador/perfil local, não segurança remota nem sincronização.

`CharacterService` mantém o personagem vinculado enquanto a campanha está ativa e impede edição concorrente. O personagem persistido continua autoridade para progressão, inventário/economia e ficha; após cada ação aceita, o tabuleiro salva o snapshot e reconcilia deltas no registro do personagem. Ledgers de XP/moedas/inventário e `eventIds` do runtime impedem efeitos duplicados após reload. Ao abrir rota protegida, runtime e cena são hidratados antes de comandos; a biblioteca lista data/objetivos e oferece retomar ou rever desfecho.

No fechamento do MVP em 2026-12-11, F18-A foi concluída no recorte documentado: Chromium desktop/mobile demonstrou retomada, inclusive concentração de Hunter’s Mark; detalhes e limites históricos estão em [ROADMAP.md](ROADMAP.md), [ADVENTURE.md](ADVENTURE.md) e [MEMORY.md](../MEMORY.md). Essa homologação do MVP não valida a arquitetura de pacotes proposta nesta seção.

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
- Em F00-R1-ACC-01, conta, perfil e personagens usam `inspect()` antes de ler dados recuperáveis. O resultado distingue `missing`, `invalid`, `incompatible` e `unavailable`; payload corrompido/futuro não vira store vazia e não pode ser sobrescrito automaticamente. O `get()` geral conserva a migração antiga de remover valores malformados, portanto serviços com dados recuperáveis devem preferir inspeção não destrutiva.
- `LocalAccountService` restaura sessão somente quando a conta referenciada é válida; erro de leitura não bloqueia o shell, mas cadastro/login não substituem o catálogo. Logout persiste a remoção antes de limpar o estado em memória. Rotas de personagem continuam protegidas pelo `CharacterCreatorGuard`. A preferência opcional `experienceMode` (`standard`/`advanced`) é salva no registro da conta; ausente, resolve para `standard`, sem migração nem chave de armazenamento adicional. Seu contrato de apresentação está em [V03_03_EXPERIENCE_MODES.md](V03_03_EXPERIENCE_MODES.md).
- `DiceHistoryService` usa chave por nickname normalizado e data de criação quando existe conta ativa; o histórico sem sessão continua no namespace legado. Preferências de aparência/áudio continuam globais ao navegador por serem configurações do dispositivo, enquanto conquistas, tempo, perfil, personagens e campanhas são associados à conta.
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

Motores de regra continuam independentes do Angular; interfaces e serviços os consomem sem recalcular resultado mecânico.

F03-A é documentada em [Atributos e modificadores](ABILITY_RULES.md). F03-B está documentada em [Perícias e proficiências](PROFICIENCIES.md); seu motor reutiliza os cálculos de F03-A. F03-C está documentada em [Resolução de testes](CHECK_RESOLUTION.md) e compõe os motores F02/F03-A/F03-B sem dependência Angular. As subetapas seguintes permanecem fora do escopo até autorização.

F03-D está documentada em [Pontos de vida e classe de armadura](HIT_POINTS_ARMOR.md); seu motor reutiliza F02/F03-A/F03-B; o consumo e a recuperação de dados de vida foram integrados na F03-F.

`src/engine/rules/checks.ts` registra resolução d20, modificadores com fontes, CD e margem; reutiliza `rollDiceExpression`, `calculateAbilityModifier`/`effectiveAbilityScore` e regras de proficiência existentes. Inspiração Heroica substitui um dado por chamada e não gerencia o recurso persistente. Entradas inválidas de listas e índices de rerrolagem são rejeitados antes da rolagem.

F01-R3 acrescenta campos opcionais de identidade simbólica e referência futura de capa ao modelo local, sem alterar nem eliminar campos legados. `LocalProfileService.updatePersonalization` atualiza esses campos. `AchievementService` mantém catálogo e contrato de eventos idempotente fora da apresentação; os sistemas de jogo ainda não emitem eventos. Estado e limitações em [Legado do Aventureiro](ACHIEVEMENTS.md).

`TimeTrackingService` inicializado no shell usa Page Visibility API, checkpoints de um segundo, relógio injetável, lease entre abas e persistência local. `VisibleTimeAccumulator` é determinístico e limita checkpoints atrasados. Tempo por campanha/personagem não está ligado ao motor de aventura; `FutureCampaignTimeContract` é preparatório. `LegacyNotificationService` enfileira desbloqueios e pausa o timeout enquanto há foco/interação.

F01-R1 está documentada em [Perfil local e expansão](PROFILE.md), incluindo migração do perfil legado, fotos no IndexedDB e limites de segurança do título local.

F01-R2 centraliza a reserva de `Amandoka`, `Amandoka Magicka` e `Amandoka Mágicka` em `src/app/core/profile/reserved-nickname.ts`. A validação separa normalização e similaridade: NFKD remove diacríticos; homoglifos comuns e leetspeak são mapeados; pontuação, espaços, caracteres invisíveis e demais separadores são removidos; sequências duplicadas são reduzidas. Janelas do nickname são comparadas contra cada nome por Damerau–Levenshtein: até uma edição para `amandoka` e até duas para os nomes compostos. Essa política heurística local tem falsos positivos/negativos possíveis e não fornece prova de identidade ou unicidade global. A autorização de título continua vinculada ao marcador local migrado do perfil legado; exclusividade efetiva exige validação remota autenticada.

Vantagem e desvantagem foram conferidas no [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf), seção “Playing the Game — D20 Tests”. Consulte também o [hub oficial do SRD](https://www.dndbeyond.com/srd). Detalhes em [Motor de dados e rolagens](DICE_ENGINE.md).

F03-E adiciona `conditions.ts`, motor independente do Angular para as 15 condições 2024, múltiplas fontes, imunidades, durações, condições implicadas e contratos de efeito. `checks.ts` depende do motor de condições em uma direção e consome efeitos d20. Traduções pt-BR ficam isoladas em `condition-labels.pt.ts`; F09-A consome redução/zero de velocidade, crawling, levantar-se de Prone e fontes de medo. F10-A também passa condições ao resolvedor de testes e bloqueia ações de um personagem Incapacitado. Ataques e aplicações de efeitos de dano continuam pendentes. Detalhes, regras por condição, referências e validação estão em [Condições e estados](CONDITIONS.md).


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

O editor visual da miniatura (MiniatureAppearanceEditorComponent) é reutilizado na etapa de aparência do criador e na edição pela biblioteca. Suas configurações continuam dentro de CharacterRecord.miniatureAppearance; o catálogo `public/data/character/miniature-components.json` declara artes, compatibilidade, âncoras, cores e estado de produção. Há três bases corporais sem rosto (masculina, feminina e andrógina), reutilizadas genericamente pelas nove espécies catalogadas, e camadas faciais/cabelo iniciais com recoloração sombreada. Componentes sem arte e os estudos ainda não aprovados permanecem indisponíveis para seleção.

O Estúdio interno de Assets fica na rota de desenvolvimento `/dev/estudio-assets`, bloqueada em build de produção. Ele usa o mesmo `MiniatureCatalogService` e `composeCharacterMiniature` do editor normal. O overlay `MiniatureAssetStudioConfig` (versão 1) guarda pontos normalizados e ajustes por ID de asset/base corporal: deslocamento, escala, rotação, opacidade, visibilidade, compatibilidade, âncora e máscaras registradas. O navegador persiste rascunhos localmente; os mapas anatômicos validados da Fase 2 também ficam no catálogo versionado `public/data/character/miniature-components.json`, de modo que todos os dispositivos os carregam. Os botões exportam o overlay versionado ou um JSON de catálogo combinado. Com dois ou mais pares de âncoras distintos, o compositor infere uma transformação proporcional de escala, rotação e posição; assets com uma referência útil usam o encaixe calibrado por asset e base. A prévia de retrato e o zoom alteram somente o enquadramento.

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

O contrato de publicação das imagens é definido em `public/data/character/miniature-components.json`: quadro transparente RGBA de 1024×1024 px, origem no topo esquerdo, `position` atual (0, 0), âncoras normalizadas e caminhos individuais. A árvore atual contém 22 componentes catalogados: 9 com arte disponível e 13 pendentes; os 42 caminhos declarados em `availableImagePaths` existem, incluindo 15 mascaras PNG vinculadas por asset e base corporal. Os 9 componentes disponíveis incluem as três bases e uma opção de olhos, sobrancelhas laterais, nariz, boca e um cabelo; o catálogo também fornece paleta de pele. O editor mantém categorias de pele e face expostas para a revisão visual. A disponibilidade catalogada não equivale a variedade ou aprovação: as combinações atuais foram capturadas em desktop/mobile e aguardam a Criadora. As nove espécies compartilham as bases humanoides; traços específicos continuam pendentes. Os critérios e evidências atuais estão em [CHARACTERS.md — F05-J](CHARACTERS.md#f05-j-bases-corporais-e-modularização-inicial), [MINIATURE_ART_DIAGNOSIS.md](MINIATURE_ART_DIAGNOSIS.md) e [HEAD_CATALOG_STUDY.md](HEAD_CATALOG_STUDY.md). O token segue preparatório: tabuleiro, movimento e combate não fazem parte da F05.

## F06-A — ficha de jogo e estado de ações

`/personagens/:id/ficha` é uma rota protegida ligada à biblioteca. A página carrega o registro pela `CharacterService`, exige sessão local e rejeita rascunhos; como a chave de personagens já é isolada por conta, a ficha lê e grava apenas o agregado pertencente à conta ativa. `src/engine/characters/character-sheet.ts` é uma projeção pura: reutiliza os motores F03/F04 para atributos, modificadores, perícias, salvaguardas, percepção passiva, CA, PV/Dados de Vida, movimento, condições, recursos, equipamento e conjuração.

Os controles de teste d20, dano, cura, PV temporários e gasto de espaço de magia chamam os motores existentes e persistem o resultado no mesmo `CharacterRecord` via `CharacterService.updateProgress`; valores derivados não são copiados para outro estado nem calculados no template. Personagens completos com 0 PV ou morte continuam legíveis e persistidos; não podem iniciar jogo, e um rascunho nessas condições não pode ser concluído. A integração também alinhou as salvaguardas do registro Fighter no catálogo (Força e Constituição) com o motor F04 e o SRD 5.2.1. O compositor de miniatura é opcional e não bloqueia a ficha quando as artes não estão disponíveis. F05-J artística foi transferida para pós-MVP por decisão expressa e continua sem aprovação; a ficha não depende dessa homologação.

Validação local em Edge: 557 testes em 60 arquivos, build Pages concluído, leitura/ação/reabertura e isolamento entre duas contas confirmados em 1440×960 e 390×844. Capturas estão em `artifacts/f06-sheet-desktop.png` e `artifacts/f06-sheet-mobile.png`. A implementação não cria ainda o ciclo de aventura, combate ou execução dos efeitos de magias.

## F07-A — inventário e economia

`src/engine/characters/inventory-economy.ts` compõe os catálogos e as operações F04 de loadout: compra usa o preço cadastrado e debita moedas em uma transição; achados e ajustes de moeda aceitam IDs idempotentes; remoção/consumo mantém a quantidade positiva e impede retirar unidades equipadas; equipagem só aceita categorias/slots compatíveis. A ficha persiste as mudanças no mesmo agregado account-scoped pelo `CharacterService`. A projeção F04 recalcula CA, carga e efeitos suportados.

O histórico mantém as concessões de origem em `currencyGrants`, os deltas em cobre em `currencyTransactions` e IDs de saque em `inventoryEventIds`. O saldo precisa corresponder à carteira inicial mais os lançamentos, sem saldo negativo. Na primeira transação de personagem legado, o saldo já materializado é registrado como concessão de abertura para que reload e reconciliação não o percam. Catálogos sem preço não são compráveis; efeitos de itens não executados não são simulados.

Validação F07-A no Edge: compra de itens, consumo de uma unidade, armadura equipada com CA recalculada (13), crédito/gasto de moedas, reload persistente e isolamento da segunda conta local. Viewport mobile 390×844 sem overflow; sem erros de página ou console. Capturas: `artifacts/f07-inventory-desktop.png` e `artifacts/f07-inventory-mobile.png`. A suíte passou com 561 testes em 60 arquivos; build Pages aprovado com o aviso CSS preexistente do editor de miniatura.

## F08-A — tabuleiro 2D

`src/engine/adventure/board.ts` define o modelo serializável de cena e valida limites, obstáculos e ocupação em coordenadas de célula. `board-scenes.ts` fornece duas cenas estáticas distintas. `inspectAdventureBoardScene` reutiliza `getTacticalCellFootprint` de F05-H, e `getCreatureSizeCategory` lê o tamanho SRD da espécie do personagem para posicionar seu token. `movement.ts` usa footprints e coordenadas do domínio para busca de caminho, custo de terreno, colisões, alcance e aplicação validada de movimento; não importa Angular nem a representação dos tokens.

A rota protegida `/personagens/:id/tabuleiro` carrega o `CharacterRecord` account-scoped, usa a aparência/equipamento persistidos e reutiliza `TacticalMiniatureTokenComponent`/`MiniatureCompositionComponent`. O resize observer alinha footprints à grade responsiva. A interface lê o deslocamento de caminhada e condições do personagem, chama o motor para destacar destinos, mostrar preview e confirmar a rota. Posições confirmadas são salvas no estado de campanha por F18-A. Os dados de cena ainda não declaram velocidades para NPCs/criaturas, embora o motor aceite velocidade como entrada e mova qualquer entidade. F10-A conecta objetos a ações de exploração; F11-A consome a geometria por um motor de combate puro. Contratos e limites em [BOARD.md](BOARD.md) e [COMBAT.md](COMBAT.md).

Validação: 568 testes em 62 arquivos; build Pages aprovado; Edge percorreu ficha→tabuleiro e as duas cenas em desktop 1440×960 e mobile 390×844, com escala de token alinhada à grade, controles visíveis, sem overflow, erro de console/página ou falha de rede. Capturas: `artifacts/f08-board-desktop.png` e `artifacts/f08-board-mobile.png`.

## F10-A — estado de exploração e interação

`src/engine/adventure/exploration.ts` mantém a lógica pura e independente de Angular. O estado de exploração é separado da definição estática do mapa, serializável e indexado por cena. Cada objeto declara ações por ID, alcance, requisito de descoberta, teste opcional e resultado tipado (`discover`, `investigate`, `open`, `activate`). `resolveBoardObjectAction` valida os dados da cena e do runtime, o tipo de ator, as condições, a distância pelo footprint e obstrução por parede/obstáculo. Testes de habilidade/perícia delegam a `resolveD20Test` de F03-C com atributos, proficiências, condições e aleatoriedade injetável.

O histórico de interações registra chave de comando, ator, objeto, ação, resultado e rolagem. Repetir o mesmo comando devolve o evento anterior sem gastar outro dado nem reaplicar o resultado; uma ação terminal (objeto aberto/ativado/investigado) não pode ser executada novamente por outra chave. Falhas de teste entram no histórico mas podem ser tentadas novamente com novo comando. A página mantém o estado das cenas visitadas durante sua sessão e o reinicializa após reload; persistência/retomada pertence a F18-A.

Validação F10-A: 593 testes em 64 arquivos, build Pages aprovado com bundle inicial 645,61 kB e aviso CSS preexistente do editor de miniaturas. Chromium confirmou descoberta, aproximação, investigação e ativação em desktop 1440×960 e mobile 390×844, sem overflow ou erros de página. Capturas em `artifacts/f10-exploration-*.png`. F14-A acrescenta diálogos com NPCs; F14-B conecta flags de diálogo, ações válidas de exploração e testes de perícia ao diário. F10 continua independente do motor de investigação.

## F15-A — runtime de aventura, condições e eventos

`src/engine/adventure/runtime.ts` é o agregado lógico puro do runtime. `AdventureRuntimeState` guarda versão, ID da aventura, tempo decorrido, cena mutável, atores, condições, trilhas de PV, perfil de descanso, contadores de turno e ledger de eventos. O estado é serializável e F18-A o checkpointa por cena; PV/condições/recursos que pertencem à ficha são reconciliados no registro persistido do personagem após ações aceitas.

Comandos imutáveis recebem `commandId`, fingerprint da operação e registram fontes, resultado e momento do jogo. Repetir a mesma chave devolve a resposta armazenada sem novo teste, dano, movimento, descanso ou expiração; usar a chave para outro comando é erro. Eventos de cenário têm também ID de domínio para evitar emissão repetida. Na entrega F15-A, turnos gerais eram contados por ator; F11-A agora compõe iniciativa/ciclo de combate neste runtime.

O runtime orquestra aplicação/remoção de condições, expiração por turno/tempo/evento, testes F03-C, movimento F09-A, dano F03-D com mitigações F03-E e descansos F03-F. `AdventureBoardPage` cria uma sessão runtime por cena e submete movimentos/interações a esse estado; alternar entre cenas preserva o estado de cada cena até a página ser fechada. `CharacterSheetPage` usa dano tipado e apresenta domínios de condições sem consumidor como indisponíveis.

## F11-A — ciclo de combate

`src/engine/adventure/combat-state.ts` define o estado serializável v1 de iniciativa, rodada, participantes, recursos por turno e salvaguardas contra a morte. `combat.ts` compõe `AdventureRuntimeState`, movimento F09, condições F03/F15, dano/PV compartilhados e exploração para fuga; todos os comandos usam o ledger idempotente do runtime. Ataques, CA, alcance, obstáculos, deslocamento, reações, dano, cura, 0 PV e encerramento são calculados no domínio. `combat-participants.ts` deriva ficha/equipamento e adaptadores de criaturas a partir de perfis explicitamente auditados.

`AdventureBoardPage` apresenta a ordem/turno, recursos, ações compatíveis e histórico. O runtime é a fonte ativa durante a sessão e, a cada comando confirmado, PV, condições, recursos de magia/habilidade e seleções com usos gratuitos são reconciliados no mesmo `CharacterRecord` account-scoped via `CharacterService.updateProgress`. Cena/combate/relógio/concentração/ledger são agora gravados pelo adaptador F18-A; validação browser completa de todos esses campos continua pendente. O adaptador de magia e habilidades está em [SPELLCASTING.md](SPELLCASTING.md) e [COMBAT.md](COMBAT.md); suporte de outras criaturas em F13-A.

## F12-A — execução de magias e habilidades

`src/engine/adventure/magic.ts` é um motor TypeScript puro que consome personagem, catálogo e runtime. Uma lista fechada de cinco magias valida os metadados completos do registro contra o efeito implementado antes de ofertar conjuração: ataque mágico/dano, salvaguarda/dano, cura ou Hunter’s Mark com concentração. A lista e as opções indisponíveis são apresentadas na ficha de aventura; alcance, tipo de alvo, tempo de conjuração, requisitos, espaço ou uso gratuito são validados no comando antes de confirmar consumo. O ledger idempotente do runtime registra a execução e impede custo duplicado.

Second Wind usa `RecoverableResource` já existente, cura pelo motor de PV e respeita recuperação de descanso curto/longo. Recursos de magia gratuitos e espaços seguem a reconciliação do personagem e o motor de descanso. Hunter’s Mark guarda alvo, origem e minuto de expiração no ator serializável; dano em combate acrescenta 1d6 de força e dano sofrido faz teste de concentração. A experiência individual de exploração atualmente executa cura no próprio personagem; conjuração de alvo, salvaguardas e efeitos hostis são integrados ao combate. Áreas e efeitos não auditados permanecem indisponíveis. F18-A persiste esse estado; o reload de Hunter’s Mark ativa foi confirmado em Chromium desktop/mobile. A expiração por relógio permanece coberta no motor, pois a UI não avança o relógio.

F13-A adiciona uma allowlist fechada de Goblin Minion, Skeleton e Zombie. O adaptador verifica identidade, atributos auditados, ataques e bônus no catálogo antes de montar `CombatantDefinition`; só propriedades mapeadas para o motor compartilhado são liberadas. A decisão inimiga escolhe alvo legal, respeita alcance/linha de visão/obstáculos/condições, usa deslocamento e recursos, e registra a ação e encerramento no runtime serializável. A interface pode aplicar os três perfis à entidade de encontro atual; os dados restantes do catálogo continuam sem comportamento. Detalhes, campos, fontes e limites em [COMBAT.md](COMBAT.md).

Validação F13-A: 628 testes em 68 arquivos aprovados; build Pages compilado com aviso CSS preexistente de `miniature-appearance-editor.css` (25,80 kB/20 kB). Testes integrados exercitam ataques e encerramentos de turno de Skeleton, Zombie e Goblin e validam o JSON resultante. Chromium real registrou o Skeleton acertando com Shortbow e encerrando seu turno em desktop e mobile; também iniciou combate com Zombie no mobile. O viewport 390×844 ficou sem overflow horizontal. Evidências em `artifacts/f13-enemy-desktop.png` e `artifacts/f13-enemy-mobile.png`. Nenhuma publicação ocorreu.

## Diálogos ramificados (F14-A)

`src/engine/adventure/dialogue.ts` declara conversas como dados, valida referências de nós/condições, detecta ciclos e escolhas indisponíveis e aplica consequências tipadas `set-flag` por transição imutável. `AdventureDialogueProgress` contém NPC ativo, flags e progresso de cada conversa, sem dependência de Angular; pode ser convertido diretamente em JSON para o futuro adaptador F18-A.

`runtime.ts` adiciona o campo `dialogue` ao agregado F15 e comandos de iniciar, escolher e fechar conversa. O runtime valida ator, cena, estado vivo/incapacitado, combate ativo, distância de 5 pés e obstrução/linha de visão; escolhas indisponíveis não avançam estado. Eventos são registrados no ledger de comandos e a página sincroniza flags entre as sessões por cena enquanto a rota está aberta. F18-A persiste e restaura esse agregado nos snapshots de campanha versionados.

O conteúdo cobre a Guia da Clareira no Bosque do Luar (três escolhas iniciais e dois nós de continuação) e o Guardião da Cripta na Cripta Afundada (duas perguntas e uma opção condicional). A escolha de confiar ao personagem a vigília libera uma resposta específica do Guardião. A interface usa nomes acessíveis, mensagens de estado e controles de toque com 44 px mínimos. F14-B usa as flags de diálogo como fontes de pistas e mantém dedução/mistério em um domínio próprio; diálogos ainda não abrem portas nem concedem recompensas.

Validação F14-A: 637 testes em 70 arquivos; builds `build`/`build:pages` aprovados. Chromium percorreu a abordagem e o diálogo ramificado da Guia em 1440×960 e a mudança para Cripta, escolha condicional e resposta do Guardião em 390×844. Não houve erro de página/console nem overflow (390 px de largura de viewport e documento). Capturas: `artifacts/f14-dialogue-desktop.png` e `artifacts/f14-dialogue-mobile.png`.

## F17-A — recompensas e progressão

`src/engine/characters/progression.ts` mantém regras puras de XP, limiares do SRD 5.2.1, recompensas idempotentes, ASI e transição de um nível. `CharacterRecord.experienceEventIds` é opcional para preservar compatibilidade v1; `applyAdventureReward` grava XP no personagem e compõe os ledgers existentes de moedas e inventário com IDs filhos derivados do evento. O estado resultante pode ser serializado como JSON.

O tabuleiro aciona recompensas em vitória de combate (XP lido do catálogo de criatura), ação de exploração bem-sucedida, dedução correta e conclusão do objetivo do mistério. A progressão de nível chama `gainHitPointLevel` e persiste apenas campos alterados via `CharacterService.updateProgress`, que reutiliza reconciliação de proficiências, conjuração/espaços e equipamentos. A ficha segue como projeção dos valores persistidos. As regras permanecem no engine e a interface só apresenta as escolhas e o resultado.

Limites de execução estão intencionalmente visíveis: o valor fixo/rolado do PV, classe a avançar, subclasse no 3º nível e ASI +2 ou +1/+1 são escolhas fornecidas. A alternativa de escolher talento no ASI e novas escolhas de magias aprendidas/preparadas não estão integradas. Características novas sem consumidor mecânico são listadas como indisponíveis; o motor não as aplica automaticamente. A persistência após reload cobre personagem e recompensas, enquanto cena e estado da campanha continuam em memória para F18-A.

Validação F11-A: 615 testes em 66 arquivos aprovados, builds padrão e Pages aprovados (bundle inicial 645,62 kB); aviso CSS preexistente em `miniature-appearance-editor.css` (25,80 kB para 20 kB). Chromium desktop 1440×1000 e mobile 390×844 confirmou vitória, sincronização/reabertura dos PV e ausência de overflow horizontal; desktop também confirmou derrota e morte após salvaguardas. Capturas: `artifacts/f11-combat-desktop.png`, `artifacts/f11-combat-mobile.png` e `artifacts/f11-combat-defeat-desktop.png`. Nenhuma publicação ocorreu.

## Conteúdo e campanha F16-A

O conteúdo de O Eco Sem Nome fica em `src/engine/adventure/adventure-content.ts`, separado dos motores. `adventure-validation.ts` valida referências às cenas, diálogos, pistas, recompensas e às allowlists de criatura, magia e característica executáveis. `adventure-campaign.ts` define a máquina de estados pura; `AdventureRuntimeState.campaign` em `runtime.ts` a integra ao agregado de domínio e usa IDs de evento para idempotência. O tabuleiro só apresenta comandos/resultados e transfere o agregado de campanha entre runtimes de cena na sessão ativa.

O agregado é serializável e F18-A agora persiste checkpoints por conta/personagem/aventura. Conteúdo, caminhos e limites estão em [ADVENTURE.md](ADVENTURE.md); a homologação parcial e evidências estão em [ROADMAP.md](ROADMAP.md).

## F00-R1 — Playwright e CI sem deploy (2026-12-11)

`tools/f00-responsive-e2e.cjs` usa Playwright com Chromium e parametriza os viewports 320, 768 e 1024 CSS px. A suíte opera os controles reais para cadastro local, wizard completo de um Ladino, edição/reabertura, miniatura, tabuleiro, movimento por teclado, diálogo e pista; verifica overflow, erros de página e `prefers-reduced-motion`. Axe Core audita WCAG 2.0/2.1 A/AA em início, cadastro, criador, revisão, editor, biblioteca, tabuleiro e diálogo/clue. O recorte não atesta WCAG manual integral nem toda a aventura em cada viewport; critérios pendentes e próximos casos estão no Roadmap.

`.github/workflows/ci.yml` roda em `pull_request` ou dispatch manual, instala Chromium, executa testes, builds padrão/Pages e E2E sem job nem permissão de deploy. `.github/workflows/pages.yml` continua isolado como workflow de publicação, com teste e build como gates do artefato. O workflow CI foi verificado localmente por comandos equivalentes, mas ainda não executado no GitHub Actions; não houve push, deploy ou smoke test do domínio.

Nesta auditoria, as verificações Axe encontraram e a implementação corrigiu nomes acessíveis divergentes na home/cabeçalho, `role=list` incompatível com botões no editor e nome de perícia não localizado no tabuleiro. Regressões e capturas estão relacionadas em [ROADMAP.md](ROADMAP.md).

A revisão de catálogo também corrigiu dois nomes ingleses do SRD 5.2.1 por chave estável do traço: Monk `Unarmored Movement` e Warlock `Magical Cunning`. `catalog-localization.spec.ts` protege esses campos contra regressão.

## Auditoria F00-R1 — recuperação e compilação (2026-12-11)

`CharacterService.catalogIndex()` remove a promessa compartilhada do cache quando o carregamento falha, permitindo retry após falha transitória; o teste do serviço verifica erro seguido de sucesso. `CharacterCreatorPage.loadRouteDraft()` também restaura `nameDraft` do registro selecionado ao abrir edição da biblioteca. Os testes de regressão ficam em `character.service.spec.ts` e `character-creator-page.spec.ts`.

O workflow `.github/workflows/pages.yml` executa `npm test -- --watch=false` antes de `build:pages`. A fallback `404.html` foi simulada localmente com navegação direta, carregamento do bundle/manifest e guarda da rota; a nova execução remota e publicação não foram feitas. O CSS do editor foi reduzido por remoção de declarações duplicadas/sobrescritas e seletores sem consumidor; o orçamento não mudou e ambos os builds locais passaram sem aviso daquele componente. Ver [ROADMAP.md](ROADMAP.md) para resultados e limitações por critério.

## V03-04 — orientação contextual e retomada segura (2026-12-15)

`ContextualGuidanceComponent` oferece explicações em telas existentes. `GuidancePreferenceService` persiste apenas a dispensa por conta local e ID de tópico, usando a infraestrutura de inspeção do armazenamento para preservar registros inválidos ou incompatíveis. A preferência do modo de experiência é lida da mesma `LocalAccountService`: modo padrão inicia a orientação aberta, modo avançado inicia recolhido; ambos mantêm os mesmos controles de consulta e regras.

O progresso visual do criador é um sidecar local, não uma nova versão de `CharacterRecord`. `CharacterDraftProgressService` guarda etapa e escolhas temporárias vinculadas a `draftId` e `sourceUpdatedAt`; o serviço valida a forma e o namespace da conta antes de ler/escrever. As escolhas são reaplicadas somente quando a data de origem ainda coincide com o registro principal. Uma versão de origem diferente marca o sidecar como obsoleto, mantém a ficha mais recente e ignora apenas as escolhas temporárias incompatíveis. Dados corrompidos/futuros permanecem preservados para inspeção.

`CharacterService.saveDraftProgressIfCurrent` realiza autosave dos campos editados só se a conta ativa e o `updatedAt` ainda forem aqueles do editor que iniciou a gravação. Assim, um autosave atrasado não substitui silenciosamente uma edição mais nova feita em outra aba. A distribuição parcial de atributos também é armazenada no sidecar, não é tratada como resultado mecânico válido até a validação existente completar.

Campanhas oficiais não recebem sidecar adicional: a retomada reutiliza `AdventureCampaignSaveV1`, conta local, IDs de personagem/aventura e a validação de compatibilidade que já existiam em V0.2. A interface descreve o checkpoint e o próximo passo para exploração, combate, conclusão e desfecho terminal interrompido. Não há reabertura ou retentativa automática de derrota/fuga, pois o save v1 não define um caminho seguro para restaurar combate sem repetir efeitos/recompensas. Mapas e aventuras em autoria seguem as lojas/autosave existentes, acompanhados de orientação sobre o que é editável, exportável e executável.

O componente é visualmente funcional, sem novos assets ou animações. Sua verificação V03-04 usou Chromium/Axe, teclado, movimento reduzido, troca entre duas contas e viewports 390/768/1440 px. Contratos, fluxos, evidências e limitações estão em [V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md](V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md). Nenhuma regra de D&D, dado de personagem/campanha ou capacidade mecânica Homebrew foi alterada.

## V03-05 — acessibilidade da jornada inicial (2026-12-15)

Cadastro e acesso local levam ao painel pessoal ou ao destino interno validado antes da autenticação. O perfil é opcional: painel, perfil vazio, biblioteca e criador indicam a ação disponível, enquanto os estados de erro oferecem tentativa alternativa. A criação de personagem pode começar diretamente do painel e não depende de completar a identidade do perfil.

A infraestrutura de orientação da V03-04 e o seletor de modo da V03-03 são compartilhados. O modo padrão prioriza explicação e próximo passo; no avançado, a orientação começa recolhida e continua consultável. Orientações e preferências permanecem isoladas por conta local. Rascunhos de personagem e checkpoints de campanha continuam nas persistências existentes; a etapa não cria migração, contrato ou esquema novo.

Na camada de apresentação, o shell oferece link de salto e região principal, estados de foco visíveis e adaptação a movimento reduzido. Foram revisados semântica e rótulos, leitura de estados, grupos de opções, dimensões de controle, foco em diálogos e retorno ao elemento de origem. Ajustes de contraste e legibilidade mantêm a identidade Arcano Onírico. Não foram alteradas regras de D&D nem a execução Homebrew.

Validação V03-05: suíte com 101 arquivos/908 testes, build Pages e Axe para WCAG 2.0/2.1/2.2 A/AA em 14 estados sem violações; teclado, foco, retomada, isolamento, texto a 200% e movimento reduzido; sem overflow nos estados capturados em 320/390/768/1440 px. A reexecução de V03-04 também confirmou retomada da campanha oficial após reload/retorno à biblioteca. A documentação de fluxos, capturas locais e limites de AT manual está em [V03_05_INITIAL_JOURNEY_ACCESSIBILITY.md](V03_05_INITIAL_JOURNEY_ACCESSIBILITY.md).

## Integração Homebrew V04-01 a V04-07

A biblioteca Homebrew `/pacotes` reaproveita os contratos V02 e persiste releases locais no namespace da conta ativa. V04-02 edita registros tipados; referências externas exigem dependências e revisões exatas. A projeção dos 872 registros SRD é somente leitura e não é copiada para a biblioteca pessoal.

V04-03 mantém a DSL v1 em `ContentPackRecord.mechanics.homebrewEffects`, separada de `ContentPackRecord.effects` (formato legado V02) e do campo legado `behavior`. O editor V04-04 valida e preserva a DSL em round-trip. O runtime V04-05 revalida cada declaração e exige release ativa, pin de pacote/registro/revisão e consumidor suportado. Hoje apenas `passive`/`d20-test`, alvo `self`, modificador `test-roll`, custo sem consumo e as pré-condições disponíveis no snapshot podem executar no consumidor d20 existente. Custos de ação/recursos, outros alvos, operações e contextos sem consumidor continuam bloqueados com diagnóstico; a capacidade global permanece desligada.

O simulador V04-06 é uma função pura sobre fixture descartável. Ele chama o mesmo validador, avaliador de capacidade, estado de runtime e resolução d20 da V04-05; injeta face d20 e relógios controlados e retorna valores antes/depois e proveniência. Não acessa serviços de persistência, não ativa pacotes nem altera personagem, campanha, recursos, inventário ou saves. Sua comparação de aceitação usa o mesmo efeito, snapshot, comandos e aleatoriedade que a execução mecânica real.

V04-07 persiste aventuras e mapas de autoria por conta local. Importações válidas tornam-se cópias independentes com IDs e referências de NPC remapeados. A sessão de teste continua sendo uma projeção narrativa/de tabuleiro, sem save de campanha ou transição mecânica. A política de compartilhamento remoto segue pendente de decisão da Criadora. Contratos, evidências e validações das integrações estão em [V04_INTEGRATION.md](V04_INTEGRATION.md) e nos documentos V04 individuais.
