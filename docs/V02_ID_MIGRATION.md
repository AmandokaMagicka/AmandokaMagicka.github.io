# V02-03 — Identificadores legados e aliases

**Data:** 14/12/2026
**Estado:** convenção e mapa concluídos localmente; resolução pura e prévia de migração implementadas. Nenhum catálogo, personagem, save ou armazenamento foi regravado.

## Namespaces e identidade técnica

| Namespace conceitual | Uso | Regra de atribuição |
|---|---|---|
| `srd` | Conteúdo proveniente do SRD oficial de D&D | Identidade reservada `urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465`, fixada no código e no mapa v1. |
| `amandoka` | Conteúdo autoral/oficial do projeto | Reservado à aplicação. Ainda não há pacote mecânico autoral nem ID atribuído; o ID será registrado pela aplicação quando esse conteúdo for aprovado. |
| `homebrew` | Pacotes pessoais | Qualquer pacote não registrado como builtin oficial é Homebrew. Pacotes pessoais não declaram um namespace próprio no envelope v1. |

O envelope V02-02 não possui campo `namespace`; esta especificação não cria outro. A aplicação classifica o `packageId` pela lista confiável de IDs builtin. Toda identidade não registrada é `homebrew`, independentemente de `name`, `authors`, localização, nome de usuário ou texto de atribuição. Assim, nomes como “Amandoka” não reivindicam namespace. Na importação futura, qualquer `packageId` builtin reservado será rejeitado para pacote pessoal; igualdade de nome nunca concede identidade oficial.

Uma referência de conteúdo continua usando o contrato da V02-02: `packageId`, `category`, `recordId`, `revision` e `relation`. `ContentPackAddress` compartilha os quatro campos de identidade desse contrato para alvos de alias; uma referência de relacionamento acrescenta `relation`. Não se introduz formato paralelo de referência.

## Mapa SRD dos IDs legados

O mapa completo e legível por máquina está em [`V02_LEGACY_ID_MAP.json`](V02_LEGACY_ID_MAP.json). Regere-o com `node tools/export-legacy-id-map.cjs`; o exportador invoca o mesmo builder TypeScript usado pelo resolver e lê diretamente `public/data`.

- **872 IDs legados:** cada `legacyId` permanece exatamente o `record.id` atual, por exemplo `classes.wizard`.
- **872 alvos qualificados:** `(packageId SRD, category, recordId igual ao ID legado completo, revision 1)`.
- **12 relações de registro:** todas ligam uma subclasse à classe correspondente. São convertidas para `ContentPackReference` da mesma identidade SRD, com `relation: "requires"`.
- **IDs completos duplicados entre categorias:** zero, confirmado pela baseline atual.
- **Colisões ao remover o prefixo da categoria:** quatro pares: `species.halfling`/`languages.halfling`, `species.orc`/`languages.orc`, `classes.druid`/`monsters.druid` e `shields.shield`/`spells.shield`.

Por causa da regra v1 de unicidade de `records[].id` entre categorias, o alvo SRD conserva o slug global completo em `recordId`, em vez de retirar o prefixo. Assim as 872 identidades continuam únicas e não dependem de ordem/categoria implícita. Os dois registros de cada par acima permanecem distintos por `recordId` e `category`. Isso evita mudar IDs dentro dos catálogos ou personagens atuais.

As relações explícitas dos catálogos ficam integralmente mapeadas. Uma auditoria dos campos `mechanics` encontrou zero strings que sejam IDs de registro de outro catálogo; relações atuais estão no campo `relationships`.

## Aliases e resolução

O alias histórico é o ID global v1 exato — não um nome. O índice é construído dos 15 catálogos oficiais e não modifica `public/data`. A resolução:

1. compara o identificador exato, sem normalizar caixa, traduzir, gerar slug ou procurar por nome;
2. usa `category` e, quando necessário, o `packageId` de contexto;
3. retorna um alvo qualificado somente quando resta um destino;
4. sinaliza `unknown`, `ambiguous`, `cycle`, `category-mismatch` ou `package-mismatch` sem substituir o valor original;
5. trata os aliases oficiais como somente leitura. Registro pessoal não pode registrar um alias oficial nem reutilizar um ID builtin reservado.

IDs locais iguais em pacotes diferentes são válidos porque a identidade inclui `packageId`; uma consulta sem contexto que encontre vários aliases retorna ambiguidade. IDs iguais em categorias diferentes também exigem categoria. Nomes traduzidos/de exibição nunca entram no índice. Aliases legados não são removidos enquanto houver dados compatíveis; remoção futura exigiria prova de que versões e saves suportados não dependem deles.

Os catálogos SRD atuais não contêm colisões nos IDs completos. A cobertura de colisão/ambiguidade é exercitada com índices pessoais sintéticos nos testes, inclusive pacote e categoria explícitos. Referências circulares de alias retornam erro de ciclo e não entram num resultado parcial. O schema de pacote v1 não deixa o usuário declarar aliases; `withPersonalPackageAliases` é uma fronteira pura para conversores/formatos legados, não uma nova capacidade de autoria/importação.

## IDs de engine e dados que carregam referências

| Consumidor/contrato | Identificadores observados | Tratamento nesta etapa |
|---|---|---|
| `CharacterRecord` | Espécie, antecedente, classes/subclasses, talentos, idiomas, itens de inventário, loadout, magias e escolhas de proficiência guardam IDs/referências de catálogo; `catalogSnapshot` permanece v1. | `collectCharacterLegacyReferences` coleta referências tipadas para uma prévia. IDs desconhecidos ficam escritos no resultado como legado preservado. |
| Transferência de personagem | `amandoka-magicka.character` v1 carrega o registro e os mesmos IDs. | `readCharacterExport` continua aceitando o envelope existente; não altera JSON nem persiste uma associação nova. |
| Save de campanha | `AdventureCampaignSaveV1` v1 usa `selectedCreatureId`; snapshots de runtime podem carregar referências de item, magia e concentração. `adventureId`, `currentSceneId`, entidades, eventos e comandos são identidades de aventura/runtime, não IDs dos 15 catálogos. | `collectCampaignLegacyReferences` pré-visualiza os campos tipados conhecidos; dados opacos de cena/evento não são reescritos. O save continua validado contra a aventura e cenas atuais. |
| Engines de classe | 12 IDs `classes.*` alimentam `SrdClassId`, `CLASS_HIT_DICE`, escolhas de classe, recursos e progressão. | O sufixo estável do ID legado continua sendo o contrato atual. Nenhum identificador é renomeado. |
| Engine de perícias | 18 IDs `skills.*` alimentam `SkillName`/`SKILL_ABILITIES`. Antes, o adaptador derivava o ID de engine do nome inglês. | `LEGACY_SKILL_ENGINE_BINDINGS` mapeia cada ID legado explicitamente para o enum/atributo. Alterar ou traduzir o nome visível não muda a identidade; IDs novos falham de forma fechada. |
| Engine de aventura | Allowlist de cinco magias e três criaturas usa IDs globais completos; saves e concentração persistem esses valores. | IDs e allowlists permanecem intactos e cobertos pela baseline. O alias resolve a referência para conteúdo, mas não amplia comportamento executável. |
| Outros enums de regra | 18 perícias, 15 condições, 13 tipos de dano e 20 thresholds de XP são contratos de engine; condições/tipos de dano não são catálogos SRD com 872 registros. | Permanecem IDs de enumeração/contrato, não recebem aliases de registro sem catálogo correspondente. |
| Localização | Bundles de locale usam IDs de catálogo como chaves. | Chaves existentes continuam intactas; textos traduzidos nunca participam da resolução de identidade. |

Recursos, proveniências, fontes de escolhas, IDs de cena e ledger podem conter strings estáveis como `class:classes.fighter` ou `class-resource:...`. Não são `ContentPackReference`; V02-03 preserva-os literalmente. V02-08/09 deverá piná-los ou migrá-los somente com adaptadores de domínio e regras explícitas, sem substituição por busca textual genérica.

## Prévia de migração e recuperação

`planLegacyReferenceMigration` é uma transformação pura de uma lista de referências candidatas. Para `CharacterRecord`, `collectCharacterLegacyReferences` inclui referências tipadas dos campos documentados acima; para saves, `collectCampaignLegacyReferences` inclui os campos de catálogo conhecidos. O resultado inclui caminho, valor legado original, status e, quando resolvido, endereço qualificado. `allReferencesResolved` é somente evidência de resolução do plano — não autoriza gravação.

- Importações de personagem v1 e saves v1 permanecem legíveis pelo contrato atual. A associação ao pacote SRD é lógica, não gravada ao abrir.
- A prévia não altera objeto de origem, catálogo, snapshot, personagem ou save; executar duas vezes com a mesma entrada produz o mesmo plano.
- Referência ausente/ambígua mantém o ID antigo e caminho para inspeção, exportação ou remapeamento manual validado. Nunca se escolhe substituto por nome ou por ID parecido.
- A implementação de persistência continua futura: V02-08 acrescentará pins de conteúdo de modo aditivo; V02-09 fará transformação completa, validação prévia e escrita multi-chave com journal recuperável, mantendo cópia de origem até confirmação. Quota, interrupção e erro abortam sem apagar dados.
- Pacotes antigos sem dependências resolvidas permanecem preservados/inativos; importação não altera o catálogo oficial nem o conjunto ativo.
- O mapa cobre registros SRD e relações de catálogo; não tenta inferir pacote para ID pessoal desconhecido nem migra conteúdo estático de campanha para pacote.

O isolamento por conta permanece a cargo do storage account-scoped existente. O resolver e a prévia são funções puras e não abrem nem escrevem armazenamento. A associação de pacote não concede identidade, privilégio ou acesso a outra conta.

## Validação e próximas etapas

`legacy-id-aliases.spec.ts` confere os 872 destinos e os 12 vínculos, cruza o mapa gerado, resolve aliases históricos, testa colisões por categoria/pacote, bloqueia apropriação de IDs oficiais, detecta ciclos, preserva IDs desconhecidos e valida prévias de personagem/save repetíveis. `official-compatibility-baseline.spec.ts` continua congelando fingerprints SRD e contratos v1.

| Verificação | Resultado |
|---|---|
| `node tools/export-legacy-id-map.cjs` | Passou; mapa gerado com 872 IDs e 12 referências qualificadas. |
| `npm.cmd test -- --watch=false --include=src/engine/catalog/**/*.spec.ts` | Passou: 6 arquivos, 32 testes, incluindo schema/pacote, adaptadores, mapa, aliases e fingerprints oficiais. |
| `npm.cmd test -- --watch=false` | Passou: 88 arquivos, 800 testes. |
| `npm.cmd run build:pages` (execução isolada) | Passou. Exibe avisos CSS existentes: `character-sheet-overview.css` 26,43 kB/20 kB e `character-creator-page.css` 22,05 kB/20 kB. Uma tentativa paralela à suíte reportou ENOENT transitório durante cópia de `character-stage.webp`; o asset existe e a repetição isolada passou sem alterações. |
| UTF-8 estrito e `git diff --check` | Passaram nos arquivos desta entrega; Git também emite avisos de normalização LF/CRLF em arquivos locais rastreados. |

V02-05 resolve dependências e conflitos em uma prévia pura; V02-06 acrescenta a release SRD nativa e o adaptador somente para leitura. Ainda não existe armazenamento de pacotes, campo `contentSet`, importação Homebrew, conjunto ativo persistido ou migração persistida; esses itens continuam em V02-07..10. A próxima tarefa executável é **V02-07 — conjunto ativo e seleção persistida**. Veja [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md) e [`V02_SRD_PACKAGE.md`](V02_SRD_PACKAGE.md).
