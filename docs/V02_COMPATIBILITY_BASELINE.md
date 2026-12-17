# V02-01 — Baseline de compatibilidade e inventário de consumidores

**Data da baseline:** 14/12/2026
**Estado inicial (V02-01):** inventário e baseline automatizada congelados. **Fechamento V02-10:** pacote padrão, seleção, vínculos e recuperação homologados localmente; contratos de personagem/campanha v1 preservados. Ver a seção final para evidências e limites da certificação.

## Escopo e fonte de verdade

O sistema padrão continua sendo D&D 2024 com SRD 5.2.1. Os dados executados pela aplicação estão empacotados em `public/data`, carregados por `CatalogDataService` a partir de `manifest.json`. Os registros estruturados foram transcritos de Open5e API v2, filtrados para `srd-2024`; a fonte normativa e licença são o [SRD oficial da Wizards of the Coast](https://www.dndbeyond.com/srd), sob CC BY 4.0, com atribuição em `public/data/ATTRIBUTION.txt`. A fonte estruturada não substitui a autoridade do SRD.

Os 15 arquivos contêm 872 registros. Os IDs são slugs globais como `classes.wizard` e `spells.cure-wounds`: não têm identidade de pacote. Manifesto e arquivos usam `formatVersion: 1`; cada registro tem `id`, `name`, `category`, `mechanics`, `source`, `relationships` e `execution`. Localização fica separada por ID estável. O marcador `execution: pending` está em todos os registros oficiais; ele não descreve as allowlists mecânicas específicas que alguns engines já consomem.

| Categoria | Arquivo | Registros |
|---|---|---:|
| Espécies | `character/species.json` | 9 |
| Classes | `character/classes.json` | 12 |
| Subclasses | `character/subclasses.json` | 12 |
| Antecedentes | `character/backgrounds.json` | 4 |
| Talentos | `character/feats.json` | 17 |
| Perícias | `rules/skills.json` | 18 |
| Idiomas | `rules/languages.json` | 19 |
| Armas | `equipment/weapons.json` | 38 |
| Armaduras | `equipment/armor.json` | 12 |
| Escudos | `equipment/shields.json` | 1 |
| Ferramentas | `equipment/tools.json` | 39 |
| Equipamentos e itens | `equipment/equipment.json` | 104 |
| Magias | `spells/spells.json` | 339 |
| Criaturas | `monsters/monsters.json` | 235 |
| Tipos de dano | `rules/damage-types.json` | 13 |
| **Total** | **15 arquivos** | **872** |

`CatalogDataService` verifica formato, categoria, forma básica, caminho relativo, quantidade declarada, IDs duplicados e alvos de `relationships`. Isso não valida completamente a semântica mecânica de cada campo nem a fidelidade SRD linha a linha. Os dados e a cobertura descritos abaixo são a fotografia da baseline, não uma certificação integral do SRD.

## Inventário dos registros e compatibilidade com conteúdo personalizado

Nenhuma categoria pode ser criada, importada ou instalada por um usuário hoje: os 15 catálogos vêm dos arquivos estáticos do build, não há resolvedor de pacotes nem armazenamento de conteúdo pessoal. A coluna final avalia somente o que aconteceria se um registro compatível fosse incluído manualmente no bundle atual; ela não descreve uma capacidade Homebrew disponível na interface.

| Conteúdo | Contrato, origem e consumidores mecânicos atuais | Capacidade atual para registro personalizado no bundle v1 |
|---|---|---|
| Espécies | `CharacterRecord.species` referencia o catálogo. `class-species.ts`, `proficiencies.ts` e `special-spells.ts` consomem seleção, tamanho e concessões estruturadas; características sem consumidor continuam descritivas. O tamanho também alimenta footprint e movimento tático. | **Parcial:** referência e alguns metadados podem ser usados; traços novos não são interpretados genericamente. Não há regras/visuais próprios por pacote. |
| Classes | `classProgression` guarda IDs de classe. `toEngineClassReference` retira o prefixo e exige `SrdClassId`; `CLASS_HIT_DICE`, seleção de atributo mágico, proficiências, recursos, magias, progressão e combate têm contratos por classe. | **Não para classe nova:** a enumeração de 12 classes e o dado de vida são fechados. Um ID novo não ganha progressão ou comportamento por estar no catálogo. |
| Subclasses | Relação `subclass_of` valida a classe. Concessões de perícia/magia podem ler metadados, mas efeitos dependem de reconhecedores no engine. | **Parcial/descritiva:** vínculos e referências são possíveis; uma subclasse nova não ganha efeitos mecânicos. |
| Antecedentes | `mechanics.creation` alimenta `origins.ts` e `starting-equipment.ts`: atributos elegíveis, perícias/ferramentas, talento de origem e pacotes A/B; concessões mantêm proveniência. | **Mais orientado a dados:** registros com a forma de criação existente podem entrar no fluxo estático; não há instalação pessoal, e campos/efeitos fora do contrato são recusados ou não executados. |
| Talentos | `origins.ts` reconhece tipos, pré-requisitos conhecidos, repetibilidade e escolhas estruturadas. Benefícios são descrições `pending`; efeitos mecânicos não são inferidos de texto. | **Parcial:** seleção e pré-requisitos conhecidos; efeito novo permanece descritivo e pré-requisito desconhecido falha de forma fechada. |
| Magias | `spell-selection.ts`, `spell-slots.ts`, `special-spells.ts` e reconciliação suportam escolhas, listas, círculos, espaços e recursos. `adventure/magic.ts` permite somente Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark, verificando seus metadados antes da execução. | **Seleção sim; efeito não:** uma magia com metadados válidos pode participar de escolha; efeito de aventura novo exige capacidade explicitamente implementada. |
| Equipamentos e itens | Inventário guarda referência, quantidade, origem e equipamento. `inventory-economy.ts` usa preço, peso e categoria para compra, consumo, carga e moedas; efeitos de item não têm interpretador geral. | **Parcial:** itens de dados compatíveis podem ser inventariados/comprados; não recebem efeito especial automático. |
| Armas | `starting-equipment.ts` projeta propriedades, custo, carga e proficiência. `combat-participants.ts` lê dados de dano/propriedades para ataques equipados, mas rejeita munição individual e campos não suportados. | **Parcial:** perfis com campos existentes podem alimentar os cálculos cobertos; propriedades e ações novas não têm execução geral. |
| Armaduras e escudos | Perfis de armadura e escudo são lidos pelos motores genéricos de CA, treinamento, requisito de Força e impedimento de armadura. A chave de categoria e a fórmula mecânica são tipadas. | **Parcial:** novos perfis que respeitem o contrato estático podem ser projetados; fórmulas/categorias novas exigem engine. |
| Ferramentas e proficiências | Ferramentas aparecem em escolhas de origem/classe e concessões rastreadas. F03-B resolve proficiência recebida; a categoria não constitui uma regra autônoma de uso da ferramenta. | **Parcial:** uma ferramenta pode ser referenciada por ID em escolhas existentes; perícias e tipos de proficiência continuam limitados por contratos tipados. |
| Perícias | `toEngineSkillReference` mapeia cada ID legado explicitamente para uma das 18 `SKILL_NAMES` e seu atributo; não deriva mais identidade do nome em inglês. `resolveD20Test` usa os IDs tipados. | **Não para perícia nova:** a tabela reconhece IDs oficiais; mudar/traduzir nome não altera identidade, e uma perícia nova exige contrato de engine. |
| Idiomas | Referências e fontes são persistidas; `languageCategory` distingue Standard/Rare e a criação exige Comum e duas escolhas padrão. Não há consumidor geral de idioma em diálogo/interação. | **Parcial/descritiva:** uma referência com categoria pode ser selecionada; não altera comunicação nem libera diálogos. |
| Criaturas | O catálogo preserva blocos estáticos. `buildSupportedCreature` confere ID, campos essenciais e ações de uma allowlist de três registros: Goblin Minion, Skeleton e Zombie. | **Não para criatura nova em combate:** perfis fora da allowlist ficam sem execução, mesmo se tiverem bloco no catálogo. |
| NPCs | Não há catálogo geral de NPCs. Conversas, entidades, cenas e conteúdo de O Eco Sem Nome são dados estáticos em TypeScript (`adventure-content.ts`, `dialogue.ts`, cenas). Runtime valida atores, distância, estado e flags. | **Não:** não existe registro/pacote de NPC ou editor. NPC narrativo só existe no conteúdo compilado; perfil de combate também exige allowlist própria. |
| Tipos de dano | O catálogo enumera 13 tipos; `DAMAGE_TYPES` é a enumeração aceita por PV, defesas, magias e ataques. | **Não para tipo novo:** dano recebido fora do union tipado é rejeitado. |
| Condições | Os 15 IDs são definidos em `conditions.ts`; `CONDITION_EFFECT_CONTRACTS` distingue domínios implementados e pendentes. Checks, movimento, combate, dano, descanso e runtime consomem somente esses contratos. | **Não para condição nova:** o ID e os consumidores são tipos/implementações de engine, não registros do catálogo atual. |
| Recursos recuperáveis | `RecoverableResource` guarda ID, máximo/atual, fonte e regras de recuperação. `rests.ts`, conjuração e recursos de classe preservam uso gasto e aplicam recuperação declarada. | **Persistível, sem poder novo:** um contador estruturado pode usar a recuperação genérica; ações e consequências precisam de consumidor tipado. |
| Características e traços | O catálogo guarda texto e estrutura. `class-features.ts` classifica as 53 características das 12 classes nos níveis 1–2 como suportadas/parciais/indisponíveis; Action Surge e partes de Cunning Action têm consumidores. | **Não para execução genérica:** nomes/IDs de efeito são contratos de código. Novas características ficam indisponíveis até existir operação validada. |
| Progressão | `LEVEL_XP_THRESHOLDS`, `SrdClassId`, tabelas de espaços e escolhas de avanço estão em motores TypeScript. `progression.ts` aplica XP idempotente e um nível por operação; nem todas as escolhas de níveis são cobertas. | **Não para ruleset novo:** limiares e classes são D&D tipado; o catálogo sozinho não define uma curva ou progressão alternativa. |

## Inventário de consumidores

| Consumidor | Fluxo atual e fronteira | Conteúdo descritivo / execução |
|---|---|---|
| Criador de personagens | `CharacterCreatorPage` carrega `CatalogDataService`, mantém seleções no rascunho e chama `CharacterService`; o motor valida referências, escolhas obrigatórias e conclusão. | Nome/descrição/localização são apresentação. Atributos, proficiências, antecedentes, equipamentos e seleção de magias têm contratos estruturados; traços sem consumidor não se aplicam. |
| Ficha | `character-sheet.ts` projeta valores a partir de `CharacterRecord`, catálogo e engines; `CharacterSheetPage` chama serviços/motores e não duplica fórmulas. | Atributos/CA/PV/perícias/inventário/recursos são derivados. Ações de magia ou característica só aparecem quando há consumidor suportado; pendências mostram indisponibilidade. |
| Biblioteca | `CharacterLibraryPage` lista, edita, retoma, importa/exporta e abre ficha/tabuleiro via `CharacterService`, sob conta local ativa. | Exibe referências e estado persistido; não interpreta efeitos. |
| Engines de regras | `src/engine/rules`, `dice`, `characters` e `adventure` são TypeScript puro. Adaptadores e serviços passam entradas/catalog records aos domínios. | Rolagens, testes, proficiências, condições cobertas, PV/dano, CA, descanso, movimento, inventário, magias selecionadas, combate e progressão têm transições testadas; os limites são por contrato/allowlist. |
| Inventário/economia | `inventory-economy.ts` compõe `starting-equipment.ts`, dados de equipamento e persistência do personagem. | Quantidade, moeda, preço, peso, slots, CA e eventos idempotentes são mecânicos. Texto/efeitos não reconhecidos não se executam. |
| Sistema de magia | Criação/reconciliação F04-G guarda origem, lista, atributo, escolhas, espaços e recursos; F12 executa cinco magias. | Seleção e disponibilidade não significam execução do efeito. |
| Progressão | `progression.ts`, `class-features.ts`, dados de vida e `CharacterService.updateProgress` atualizam XP, nível, recursos e concessões. | Concessões conhecidas são reconciliadas; escolhas ainda não implementadas não são inventadas nem ativadas. |
| Combate | `combat.ts`, `combat-state.ts`, `combat-participants.ts` e `magic.ts` compõem dados de personagem, armas, condições, runtime e allowlists. | Ataques, dano, iniciativa, ações/recursos e três criaturas suportadas executam; traits e perfis restantes não. |
| Tabuleiro | `board.ts`, `board-scenes.ts`, `movement.ts` e a página Angular exibem cenas/entidades estáticas e chamam motores puros. | Geometria, movimento, obstáculos e objetos com ações declaradas executam; não há editor genérico nem criador de cena. |
| Runtime de aventuras | `runtime.ts` compõe comandos, eventos/ledger, exploração, diálogo, investigação, combate e campanha; `adventure-content.ts` contém O Eco Sem Nome. | Runtime serializável e comandos idempotentes são reutilizáveis; conteúdo e várias referências/allowlists continuam específicos à aventura atual. |
| Persistência | `LocalStorageService` usa envelope v1/inspeção não destrutiva. `CharacterService` mantém `CharacterStoreV1` por conta; `AdventureCampaignStorageService` persiste `AdventureCampaignSaveV1` por conta/personagem/aventura. | Personagem é a fonte de XP, recursos, inventário e ficha; save guarda runtime/cenas. Payloads malformados/futuros bloqueiam sobrescrita. Não há migração transacional entre agregados. |
| Importação/exportação | `character-transfer.ts` oferece JSON de personagem `amandoka-magicka.character`, versão 1, validado pelo serviço. Saves de campanha são checkpoints internos; não há exportação de pacote ou campanha. | Exportação do personagem carrega referências globais, não pacote/dependências. Não há validador de conteúdo externo. |

### Conteúdo descritivo versus comportamento executável

`CatalogRecord.execution` não basta para dizer se um efeito executa: os 872 registros estão `pending`, enquanto adaptadores fechados executam recortes sem mudar o dado. Uma descrição pode ser consultada, localizada, selecionada e persistida sem ter efeito de regra. O relatório de execução deve acompanhar cada operação e consumidor, não inferir comportamento pelo registro existir.

Mecanismos reutilizáveis já disponíveis: rolagem com RNG injetável; resolução d20; cálculo de atributo/proficiência; fonte e duração de condição; PV/cura/dano tipado/defesas; CA e chaves de empilhamento; `RecoverableResource` e descansos; movimento por footprint/terreno; inventário/economia e ledgers idempotentes; estado de combate/aventura serializável; progressão de XP e persistência validada. O que ainda é específico: IDs e recursos de classe, classes/subclasses e proficiências reconhecidas, efeitos de magia e criatura nas allowlists, nomes/ações de campanha e conteúdo/cenas fixos. Reutilizar um motor exige traduzir conteúdo validado a um desses contratos; não basta anexar texto ou JSON.

## Dependências diretas de IDs e constantes

- IDs de catálogo precisam ser únicos globalmente no bundle v1. `validateCatalogReferences` rejeita qualquer duplicata entre categorias; subclasses, equipamento inicial, criaturas e personagens guardam IDs sem namespace.
- `toEngineClassReference` depende do prefixo `classes.` e `CLASS_HIT_DICE`; progressão e recursos também comparam strings como `classes.fighter`/`classes.rogue`.
- `LEGACY_SKILL_ENGINE_BINDINGS` mapeia IDs oficiais de perícia para `SkillName`/atributo. `SKILL_ABILITIES` e `ABILITY_NAMES` continuam enums, não resolvidos por um pacote.
- `SPELL_ABILITY`, escolhas especiais, recursos de classe e progressão contêm IDs de classe/característica específicos. `ADVENTURE_EXECUTABLE_SPELLS` fixa cinco magias; `SUPPORTED_CREATURES` fixa três blocos e seus campos/ações auditados.
- `DAMAGE_TYPES`, IDs de condição, `F17B_CLASS_FEATURES` (53 registros de características de níveis 1–2) e `LEVEL_XP_THRESHOLDS` são contratos de TypeScript. Alterar catálogo sem o correspondente contrato não adiciona capacidade.
- O criador, a ficha, a biblioteca e o tabuleiro consultam IDs por igualdade direta. Relações entre registros são strings globais.

## Baseline automatizada entregue

`src/engine/catalog/official-compatibility-baseline.spec.ts` congela o contrato atual sem alterar código de produção:

1. Confere as 15 categorias, caminhos, contagens, versão SRD 5.2.1, total de 872, unicidade/fechamento de referências e estado `pending`.
2. Calcula SHA-256 canônico por categoria sobre registros ordenados por ID e chaves JSON ordenadas. Formatação e ordem física de registros não causam falha; qualquer alteração em ID, nome, mecânica, relação, origem ou marcador exige revisar a diferença no SRD e atualizar a baseline conscientemente. Locales não são congelados por esse hash.
3. Compara todos os 18 mapeamentos de perícias e 12 dados de vida com a API do engine.
4. Congela tipos de dano, condições, thresholds de XP e as allowlists de cinco magias/três criaturas, verificando que as magias e blocos continuam ligados aos registros oficiais.
5. Confere que o personagem D&D padrão continua sem `contentSet`, conserva o `catalogSnapshot` v1 e round-trippa na transferência JSON v1; fixa também a versão do save de campanha v1. Os testes de serviço/save existentes validam round-trip completo, isolamento de conta e preservação de payload incompatível.

O teste complementa, não substitui, `catalog-types.spec.ts`, `catalog-adapters.spec.ts`, `catalog-localization.spec.ts`, `rules/integration.spec.ts`, `characters/class-features.spec.ts`, testes de seleção de magias, combate, progressão, transferência de personagem e save de campanha. O fingerprint detecta mudança; revisão de uma mudança intencional continua necessária. A matriz não reivindica auditoria linha a linha dos 872 registros contra o SRD.

## Arquitetura recomendada para conteúdo modular

### Camadas e resolução

1. **Catálogo oficial imutável:** manter o pacote SRD versionado somente para leitura, selecionado automaticamente junto ao ruleset D&D. O caminho padrão não deve exigir Homebrew. Correções SRD entram como nova versão explícita e nova baseline, preservando releases/pins antigos.
2. **Catálogo pessoal separado:** pacotes locais ficam em storage account-scoped, fora de `public/data` e sem permissão de alterar registros oficiais. O contexto atual é local ao navegador; isso não implica identidade ou sincronização remota.
3. **Conjunto resolvido:** um resolvedor puro recebe ruleset e conjunto explícito de pacotes, resolve dependências exatas, aliases legados e conflitos, valida referências depois de montar o conjunto e devolve um `ContentIndex` imutável para personagem/campanha. Não usar ordem de carregamento ou “último vence”.
4. **Fachada de compatibilidade:** `CatalogDataService` e os tipos globais atuais permanecem como adaptadores durante a migração. Consumidores são conectados ao `ContentIndex` aos poucos, com testes de paridade por fluxo, sem reescrever motores nem IDs de personagens em lote.

Um **ruleset** identifica regras e a versão de API/capacidades do engine; um **content pack** fornece dados. O conjunto padrão combina D&D e SRD. Conteúdo Amandoka futuro deve formar ruleset/pacote separado, não modificar o SRD.

### Modelo conceitual

```text
ContentPack
  id, version, schemaVersion, kind, metadata, provenance/license
  engineCompatibility, dependencies[], conflicts[], files[]
ContentRecord
  category, id, revision, name/description, source
  mechanics: união discriminada por categoria, relationships[]
  effects[]: nós tipados de capacidades declarativas suportadas
ContentSet
  ruleset { id, version, engineApi }
  packages[] { packageId, exactVersion, contentHash }
ResolvedReference
  packageId, category, recordId, revision, relation
```

O ID de pacote é um UUID URN estável conforme V02-02; IDs locais são imutáveis, exclusivos por pacote até entre categorias e não derivam de nomes. A referência resolvida usa `packageId`, `category`, `recordId`, `revision` e `relation`; release exata fica no conjunto de conteúdo/dependências. Para os aliases SRD, `recordId` preserva o ID global legado completo para evitar quatro colisões de sufixo entre categorias. Importação que encontrar ID de pacote existente com conteúdo diferente falha explicitamente; duplicar como pacote novo gera identidade nova e reescreve apenas referências internas do arquivo importado. Nunca reivindicar ID oficial por igualdade de nome.

Os IDs globais v1 continuam como aliases inequívocos para os registros oficiais SRD. A decisão V02-03 está especificada em [`V02_ID_MIGRATION.md`](V02_ID_MIGRATION.md): namespaces conceituais `srd`, `amandoka` e `homebrew`; o SRD usa o packageId estável `urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465`; `amandoka` fica reservado à aplicação, sem ID atribuído ainda; pacotes não registrados são Homebrew. Nomes visíveis/traduzidos não são aliases. O mapa dos 872 IDs e das 12 relações está em [`V02_LEGACY_ID_MAP.json`](V02_LEGACY_ID_MAP.json).

### Criação, versões e dependências

- **A partir de modelo:** copiar dados de apresentação e campos mecânicos compatíveis para um registro novo. Não editar o registro fonte; gerar novos IDs para o pacote/registro e validar referências antes de salvar.
- **Do zero:** iniciar um formulário por categoria com campos mínimos e ajuda contextual. Campos mecânicos são unions tipadas; campos textuais não viram comandos. O usuário escolhe capacidades de regra reutilizáveis na lista que o engine aceita.
- **Versões:** `schemaVersion` governa a forma; SemVer do pacote governa release de conteúdo; versão do ruleset e `engineApi` são independentes. Registro guarda `recordRevision` crescente, começando em 1. Uma release publicada do pacote é imutável; editar duplica/atualiza uma revisão e gera nova release. Pins identificam `(packageId, packageVersion, localId, recordRevision)`.
- **Dependências:** pacotes declaram dependências exatas. Resolver calcula fecho determinístico, rejeita ausência, incompatibilidade, ciclo ou versão conflitante. Relações de catálogo usam referências qualificadas; ciclos são rejeitados quando o tipo de relação não os permite.
- **Conflitos/substituição:** colisão não é resolução. Override exige alvo qualificado explícito, permissão do pacote alvo, compatibilidade declarada e seleção visível. Mais de um substituto ou política ambígua bloqueia ativação.
- **Efeitos:** dados somente; sem JavaScript arbitrário, `eval`, `Function`, templates executáveis, chamadas, loops, I/O ou acesso dinâmico. Começar por operações fechadas já suportadas: modificadores aprovados, proficiências, recursos recuperáveis, testes com contexto explícito, dano/PV e condições/domínios executáveis, descanso/recuperação. Limites de tamanho, profundidade, listas, números, duração e RNG explícito são validados. Capability ausente ou efeito não suportado rejeita ativação; não é ignorado.

### Persistência, compatibilidade e recuperação

- Manter separado envelope de storage, versão do agregado, schema do pacote, release do pacote, revisão do registro, versão do ruleset e `engineApi`.
- Acrescentar `contentSet` opcional a novos personagens e campanhas. Registros atuais mantêm `catalogSnapshot`, IDs, `reservedIds`, ledgers e JSON existentes. Um registro legado só recebe associação lógica ao pacote padrão se todos os IDs/relações resolverem sem ambiguidade; não gravar migração apenas por abrir.
- Personagem padrão não depende de instalar Homebrew. Se usar registro personalizado, salva pins exatos e snapshot recuperável dos registros referenciados. Campanha também pinna todo o conjunto necessário. A migração é aditiva; nenhuma conversão ocorre por nome/slug parecido.
- Conteúdo referenciado não é fisicamente apagado: arquivar/desabilitar impede novas seleções; referências ativas bloqueiam remoção. Registro ausente/incompatível continua inspecionável/exportável e bloqueia mecânica segura até recuperar exatamente o pacote ou fazer remapeamento explícito validado. Não trocar por substituto nem remover a referência silenciosamente.
- Alteração de versão não atualiza personagem/campanha automaticamente. Versão pinada continua carregável se schema e capacidade forem suportados; do contrário, abre em modo de inspeção/exportação e pede migração explícita, pura e validada.
- Importação valida bytes/limites, schema, caminhos locais, origem/licença declarada, IDs, dependências, compatibilidade, conflitos, referências e efeitos antes de gravar. A ativação é atômica: falha mantém conjunto e dados atuais. Dependência ausente mantém pacote/payload preservado em estado não ativado e oferece instalar/restaurar a dependência.
- Colisão de ID de registro no mesmo pacote é inválida. Colisão entre pacotes não substitui: sem override permitido, rejeitar. Registro inválido ou capability não implementada fica fora do conjunto ativo e seu payload não é descartado; mostrar erro com pacote/arquivo/caminho e permitir exportar/corrigir.
- Storage de pacotes pessoais segue a chave/escopo local de conta já usado por `CharacterService`; conta secundária não lista/usa pacotes primários. Isso é isolamento de dados no perfil do navegador, não segurança contra titular do dispositivo. Exportar pacote/personagem/campanha valida o arquivo completo e nunca altera sessão, conta ou namespace de storage.
- Migração multi-chave prepara e valida todas as novas versões antes da escrita, mantém cópias originais e usa journal recuperável. Quota/interrupção/erro aborta sem apagar origem. Reexecução não duplica recompensa, consumo ou evento.

### Paridade e ordem incremental

| Ordem | Trabalho | Critério de compatibilidade |
|---:|---|---|
| V02-01 | Baseline/inventário — **concluída nesta tarefa** | Esta matriz, fingerprints oficiais e mapeamentos de consumidores; engines/saves inalterados. |
| V02-02 | Fechar schema de pacote — **concluída localmente em 14/12/2026** | Contrato, limites, exemplos e validação estrutural em [`V02_PACKAGE_SCHEMA.md`](V02_PACKAGE_SCHEMA.md); sem persistência/runtime. |
| V02-03 | IDs/aliases legados — **concluída localmente em 14/12/2026** | Mapa [`V02_LEGACY_ID_MAP.json`](V02_LEGACY_ID_MAP.json), política/resolver/prévia [`V02_ID_MIGRATION.md`](V02_ID_MIGRATION.md); 872 IDs, 12 relações, sem regravar registros. |
| V02-04 | Validador de pacote/path — **concluída localmente em 14/12/2026** | Fachada pura de diagnóstico, contexto de dependências, resolução de referências/revisões e política segura de assets; não instala, grava ou ativa. Ver [`V02_PACKAGE_VALIDATION.md`](V02_PACKAGE_VALIDATION.md). |
| V02-05 | Resolver dependências/conflitos — **concluída localmente em 14/12/2026** | Plano puro e determinístico; ciclos, ausências, pins incompatíveis, identidades duplicadas, conflitos e aliases ambíguos bloqueiam o conjunto sem override. Ver [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md). |
| V02-06 | Pacote SRD e adaptador — **concluída localmente em 14/12/2026** | Projeção dos 872 registros, aliases e consultas compatíveis; consumidores legados continuam sem migração em lote. Ver [`V02_SRD_PACKAGE.md`](V02_SRD_PACKAGE.md). |
| V02-07 | Conjunto ativo — **concluída localmente em 14/12/2026** | SRD obrigatório e pré-selecionado; resolução é atômica e pins indisponíveis são preservados. Ver [`V02_ACTIVE_CONTENT_SET.md`](V02_ACTIVE_CONTENT_SET.md). |
| V02-08 | Pins em personagem/campanha — **concluída localmente em 14/12/2026** | Sidecar versionado por conta; personagens/saves/autoria v1 permanecem intactos; pins exatos, referências ausentes e prévia de update sem migração. Ver [`V02_CONTENT_BINDINGS.md`](V02_CONTENT_BINDINGS.md). |
| V02-09 | Migrações e recuperação — **concluída localmente em 14/12/2026** | Journal multi-chave com backup byte a byte, prévia explícita, retomada/rollback, diagnóstico de conflito e migração legada de personagem sem escrita durante leitura. V1 e os 872 registros permanecem intactos. Ver [`V02_MIGRATIONS_RECOVERY.md`](V02_MIGRATIONS_RECOVERY.md). |
| V02-10 | Homologação do pacote padrão | **Concluída localmente em 14/12/2026:** suíte completa, build Pages, jornadas browser e critérios de compatibilidade aprovados dentro dos limites da seção final. |

O editor de pacote/registros permanece V04-01/V04-02, após V02-10. Não fazem parte desta tarefa o editor de campanhas, o motor genérico de RPG Solo ou uma implementação de DSL/efeitos.

## Critérios de aceitação da V02-01

- [x] Todos os 15 catálogos, suas categorias, formatos, contagens, IDs e referências têm baseline automatizada.
- [x] Conteúdos pedidos estão classificados por capacidade atual de receber registros e execução mecânica.
- [x] Criador, ficha, biblioteca, engines, inventário, magia, progressão, combate, tabuleiro, runtime, persistência e transferência têm consumidores identificados.
- [x] Acoplamentos por IDs, constantes, listas e regras D&D estão explicitados.
- [x] Estratégia de resolver, versionar, preservar e migrar dados legados está documentada sem alterar runtime.
- [x] O teste novo e a suíte completa passaram; build Pages e checks de whitespace/UTF-8 terminaram sem erros impeditivos.

## Validações desta execução

| Verificação | Resultado |
|---|---|
| `npm.cmd test -- --watch=false --include=src/engine/catalog/official-compatibility-baseline.spec.ts` | Passou: 1 arquivo, 4 testes. |
| `npm.cmd test -- --watch=false` | Passou: 84 arquivos, 770 testes. |
| `npm.cmd run build:pages` | Passou. Emite avisos de orçamento CSS em `character-creator-page.css` (22,05 kB/20 kB) e `character-sheet-overview.css` (27,20 kB/20 kB); ambos os arquivos já tinham alterações locais antes desta tarefa e não foram modificados por V02-01. |
| `git diff --check` e whitespace nos arquivos desta tarefa | Passaram sem erros. Git informou avisos de conversão LF/CRLF em arquivos preexistentes da árvore local. |
| UTF-8 estrito nos documentos e spec desta tarefa | Passou para os seis arquivos verificados. |

**V02-09 concluída localmente:** seleção ativa e vínculos v1 continuam sem transformação pendente; definições futuras exigem prévia/aplicação explícitas. Lojas legadas de personagem continuam legíveis por projeção em memória, sem regravação, e têm prévia, reconhecimento explícito, inspeção e recuperação por journal. Gravações de personagem/vínculos/seleção são serializadas por conta e recusam snapshots concorrentes. Personagem/save v1, pacote/adaptador SRD, 872 registros/fingerprints oficiais e `mechanicallyExecutable: false` foram preservados; detalhes e validações finais estão em [`V02_MIGRATIONS_RECOVERY.md`](V02_MIGRATIONS_RECOVERY.md) e na atualização V02-09 do [`POST_MVP_ROADMAP.md`](POST_MVP_ROADMAP.md).

**Registro histórico ao concluir V02-09:** a próxima tarefa era V02-10. Essa homologação foi concluída conforme a seção abaixo; editores V04 permanecem no roadmap futuro.

## Homologação V02-10 — 14/12/2026

| Critério | Resultado e evidência |
|---|---|
| 15 categorias / 872 registros | **Aprovado estruturalmente.** A spec `official-compatibility-baseline.spec.ts` confere categorias, caminhos, contagens, versão SRD 5.2.1, unicidade, fechamento das relações e estado `pending`; a geração do pacote nativo reutiliza os mesmos registros como projeção somente para leitura. |
| Integridade e fingerprints | **Aprovado contra a baseline congelada.** SHA-256 canônico por categoria cobre conteúdo estruturado; schema e validação verificam forma, IDs, aliases e referências. Não houve alteração da fonte oficial nem dos assets oficiais. |
| Identificadores, aliases e dependências | **Aprovado.** O mapa qualificado contém 872 aliases e 12 relações; os IDs globais v1 são mantidos e aliases ambíguos/desconhecidos não são inferidos. O resolver valida pins SemVer exatos, fecho transitivo, ciclos, conflitos, ausências, compatibilidade e referências. |
| Seleção, ativação e resolução | **Aprovado.** SRD `1.0.0` é obrigatório e pré-selecionado. Specs do `ActiveContentSetService` cobrem seleção, persistência/reload, conta, recuperação e rejeição atômica; specs do resolver cobrem resultados válidos e bloqueios sem substituição silenciosa. |
| Vínculos versionados | **Aprovado.** Specs do `ContentUsageBindingService` cobrem personagens/campanhas, regras e versões exatas, referências qualificadas, compatibilidade entre vínculos, exportação/importação complementar, recarga, isolamento e preservação de pins ausentes. |
| Personagens e saves v1 | **Aprovado.** A baseline congela transferência JSON de personagem e save de campanha v1. Vínculos são sidecars e não mudam `CharacterRecord`, `catalogSnapshot`, ledger, save ou JSON legado. |
| Migração, recuperação, rollback e isolamento | **Aprovado para as operações entregues.** Suíte completa inclui journal write-ahead, falhas/interrupções, retomada, rollback, conflitos concorrentes e account scope. Conversão da loja legada de personagem exige prévia e aplicação explícitas; migração multi-contexto requer Web Locks. |
| Homebrew não executável | **Aprovado.** Resolver e vínculos reportam `mechanicallyExecutable: false`; a projeção SRD usa `effects: []`; não há interpretação mecânica de efeitos declarativos Homebrew. |

### Limite da certificação SRD

Os fingerprints demonstram integridade/reprodutibilidade em relação à baseline local aprovada e a paridade da projeção de pacote com `public/data`. Os dados foram estruturados a partir da Open5e API v2 filtrada por `srd-2024`, com o SRD oficial como autoridade e atribuição CC BY 4.0. **A homologação automatizada não fez revisão editorial/mecânica linha a linha dos 872 registros contra o documento oficial.** Portanto, não certifica a exatidão normativa individual de cada descrição ou campo mecânico; uma auditoria editorial desse tipo permanece fora deste fechamento.

Suíte e aplicação: 98 arquivos / 889 testes aprovados; build de produção Pages aprovado; Playwright Chromium percorreu criação/edição/importação/exportação/persistência, ficha, jornada de campanha, recuperação após reload e editor de miniatura em desktop e mobile, com Axe sem violações nos estados percorridos. Evidências detalhadas, critérios e notas de release estão em [POST_MVP_ROADMAP.md](POST_MVP_ROADMAP.md) e [RELEASE_NOTES_v0.2.0.md](RELEASE_NOTES_v0.2.0.md).

**Resultado:** critérios de compatibilidade V0.2 aprovados dentro dos limites acima; release `0.2.0` preparada para revisão/autorização final. Nenhum commit, tag, push ou publicação foi feito. A próxima tarefa oficial após V02-10 é **V03-01 — Levantar fricções na jornada padrão**.
