# V02-02 — Schema de pacotes Homebrew

**Data:** 14/12/2026
**Estado:** contrato da versão 1 implementado e validado localmente. Não há persistência de pacotes nem resolução em runtime.

## Fonte de verdade e artefatos

- [`content-pack-schema.ts`](../src/engine/catalog/content-pack-schema.ts) declara o contrato uma vez. O descritor produz os tipos TypeScript, o JSON Schema 2020-12 e as regras estruturais do validador.
- [`content-pack-v1.schema.json`](schemas/content-pack-v1.schema.json) é o artefato interoperável para ferramentas externas. Regere com `node tools/export-content-pack-schema.cjs`; a spec compara o arquivo ao schema gerado para impedir divergência.
- [`content-pack-schema.spec.ts`](../src/engine/catalog/content-pack-schema.spec.ts) valida fixtures válidas/inválidas e invariantes que dependem de referências entre registros ou de contexto do engine.
- Os arquivos em [`fixtures/content-packs`](../src/engine/catalog/fixtures/content-packs) são dados de teste isolados. Não são inseridos nos catálogos oficiais, no bundle de conteúdo ou em opções do produto.

## Envelope e versões

```json
{
  "format": "amandoka-magicka.content-pack",
  "schemaVersion": 1,
  "kind": "content",
  "id": "urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111",
  "version": "1.0.0",
  "name": "Meu universo",
  "authors": ["Autoria"],
  "rulesCompatibility": {
    "systemId": "dnd-2024",
    "rulesVersion": "SRD 5.2.1",
    "engineApi": { "minimum": 1, "maximumExclusive": 2 }
  },
  "dependencies": [],
  "records": []
}
```

| Campo | Significado | Política |
|---|---|---|
| `schemaVersion` | Versão da forma do documento | Inteiro `1`; somente o schema governa nomes, tipos e estrutura dos campos. Versão não reconhecida é recusada. |
| `kind` | Intenção do pacote | `content` acrescenta registros, `ruleset` declara um conjunto de regra e `universe` agrupa ambientação/conteúdo. É classificação, não ativa regras nem altera compatibilidade. |
| `version` | Release imutável deste pacote | SemVer `MAJOR.MINOR.PATCH`, inclusive pré-release/build. Uma edição futura gera outra release; não reescreve a que já foi usada. |
| `rulesCompatibility.rulesVersion` | Versão exata das regras usadas pelo conteúdo | Texto identificado pelo `systemId`, por exemplo `SRD 5.2.1`; não é a versão do pacote nem do schema. |
| `rulesCompatibility.engineApi` | Faixa compatível da API de operações do engine | Intervalo `[minimum, maximumExclusive)`. O validador aplicado ao app recebe a política de compatibilidade atual; a faixa deve conter a API suportada. |
| `id` | Identidade persistente do pacote | URN com UUID v4 em minúsculas. Não deriva do nome; duplicata de identidade na futura importação será conflito explícito. |
| `records[].id` / `revision` | Identidade e revisão do conteúdo dentro do pacote | ID local opaco e imutável, exclusivo no pacote; revisão inteira inicia em 1. O pin completo inclui pacote, versão, categoria, ID e revisão. |
| `dependencies` | Conteúdo externo obrigatório | Cada item `{ packageId, version }` prende uma release SemVer exata. |
| `conflicts` | Pacotes mutuamente exclusivos | Opcional; `{ packageId, reason? }` exclui qualquer release daquele pacote e não pode se repetir nem também ser dependência. |
| `files` | Manifesto opcional de mídia passiva | V02-04 limita caminhos a `assets/<covers|illustrations|icons|thumbnails|creatures|maps|other>/<nome>.png|webp`; declara MIME, tamanho e SHA-256. O pacote é o único escopo do caminho; nenhum arquivo é carregado ou executado. |

`dependencies` contém `{ packageId, version }` com versão SemVer **exata**. `conflicts` declara incompatibilidade pela identidade do pacote e se aplica a todas as releases daquele ID; o motivo é opcional e descritivo. V02-04 confere dependências e ciclos no inventário explicitamente fornecido; V02-05 acrescenta o plano determinístico de conjunto, sem ativá-lo. `rulesCompatibility` declara a regra; uma dependência declara conteúdo externo. Não são intercambiáveis. O contrato v1 não aceita intervalos SemVer nem escolhe automaticamente a release mais recente.

`name` e `authors` são obrigatórios. `description`, `conflicts`, `files`, `license` e `metadata` são opcionais no envelope. `source` e `derivedFrom` são campos de registro, não do envelope. Licença aceita `spdxId`, URL HTTPS e atribuição; precisa declarar SPDX ou URL. A validação verifica formato básico do identificador e protocolo HTTPS, não consulta catálogo externo de licenças. Proveniência/licença não muda autoria ou licença do conteúdo de origem.

## Registros e os 15 catálogos

Cada registro mantém a forma útil do `CatalogRecord` atual — `category`, `name`, `mechanics`, `source` e relações — sem editar nem converter os 872 registros oficiais. O pacote substitui o ID global por `(packageId, category, localId, revision)` e qualifica referências. `CONTENT_PACK_CATEGORIES` deriva de `CATALOG_CATEGORIES` e acrescenta somente os dois tipos locais identificados abaixo:

| Categoria | Conteúdo | Observação para a versão 1 |
|---|---|---|
| `species` | Espécies | Forma e traços em `mechanics`; efeitos adicionais são nós declarativos. |
| `classes` | Classes e características | `mechanics` guarda a forma do catálogo; recursos e níveis podem ser declarados por efeitos `resource` e `progression`. |
| `subclasses` | Subclasses | Relação à classe por referência qualificada; nenhuma execução é inferida do vínculo. |
| `backgrounds` | Antecedentes | Campos de criação existentes podem ser preservados em `mechanics`; concessões precisam de nós e consumidores. |
| `feats` | Talentos | Requisitos e escolhas são dados/nós tipados; texto não é interpretado como regra. |
| `skills` | Perícias | IDs locais não são convertidos automaticamente para o enum atual de `SkillName`. |
| `languages` | Idiomas | Podem ser descritos/referenciados; não passam a liberar interações. |
| `weapons` | Armas | Propriedades conhecidas podem refletir contratos atuais; a inclusão não libera automaticamente ataques. |
| `armor` | Armaduras | Mantém a categoria existente; novas fórmulas de CA não são aceitas por texto. |
| `shields` | Escudos | Usa o contrato de categoria de escudo existente. |
| `tools` | Ferramentas | Dados e referências; perícias ou ações novas ainda precisam de consumidor. |
| `equipment` | Equipamento e itens | Preço/peso/categoria existentes podem ser declarados; não há efeito geral de item. |
| `spells` | Magias | Metadados não liberam conjuração. Efeitos precisam de consumidor de magia. |
| `monsters` | Criaturas e perfis de combate | Um bloco de dados não passa a ser executável sem adaptador auditado. |
| `damage-types` | Tipos de dano | Efeitos da versão 1 só admitem os tipos que o engine D&D tipado conhece. |
| `npcs` | NPCs narrativos de pacote | Categoria adicional do schema v1; não existe catálogo SRD geral nem consumidor de diálogo/campanha. |
| `conditions` | Definições descritivas de condições personalizadas | Categoria adicional do schema v1; os efeitos só referenciam condições do enum atual do engine. |

`mechanics` reusa a forma genérica já existente — objeto JSON com campos próprios de catálogo — e por isso seus nomes não são fechados por categoria nesta etapa. O objeto é limitado e preservado como dado; **não** é interpretado automaticamente. Chaves `eval`, `javascript`, `script`, `code` e `function` (incluindo variantes com hífen/sublinhado) são recusadas. Campos externos ao envelope, registro, referência e operações de efeito também são rejeitados. Um consumidor futuro deve validar os campos mecânicos específicos da categoria e falhar fechado em campos que não reconhece.

Uma string de `mechanics` que se pareça com ID de catálogo não cria vínculo. Relações entre registros precisam estar em `references`, `derivedFrom` ou em uma referência qualificada de efeito; o schema ainda não traduz os IDs globais v1 dos catálogos oficiais.

O schema reutiliza os **15** IDs de catálogo oficial sem alterá-los e acrescenta `npcs` e `conditions` como tipos de registro apenas de pacote, pois a baseline não tem catálogos SRD gerais para NPCs ou definições de condições. Eles são dados descritivos nesta versão: não criam atores/dialogue nem condições novas no engine. O validador de efeito `condition` aceita somente os 15 `CONDITION_IDS` já existentes. Esta extensão do union não muda `public/data/manifest.json` nem os 872 registros oficiais.

Omitir `derivedFrom` significa criação do zero. Para derivar um registro, o pacote guarda uma referência qualificada ao registro fonte e copia os campos necessários para seu próprio registro/ID/revisão. O original permanece imutável. `source` registra texto/documento de proveniência editorial; não substitui `derivedFrom` nem fixa um registro.

Uma referência qualificada tem `packageId`, `category`, `recordId`, `revision` e `relation` (`requires`, `grants` ou `related`). Referências do mesmo pacote devem resolver para um registro e revisão presentes; referência de outro pacote exige dependência declarada. IDs repetidos são recusados mesmo em categorias diferentes. Ciclos em relações `requires` locais são recusados; ciclos de `related` são permitidos. Ciclos transitivos entre dependências são bloqueados pelo resolver V02-05.

## Conteúdo descritivo e declarações mecânicas

O campo `behavior` é `descriptive` ou `declarative`:

- `descriptive` exige `effects: []`. Nome, texto, lore e metadados não são regra executável.
- `declarative` exige pelo menos um efeito do vocabulário fechado abaixo. Isso certifica somente a forma da declaração, **não** execução no jogo.
- Não existe estado `executable` na versão 1. Nenhum conteúdo de pacote pode se anunciar como executável por preencher um campo. O runtime ainda não resolve pacotes ou despacha suas operações; não há editor, ativação, persistência ou consumidor genérico de efeitos.
- Operação desconhecida, script, código, expressão de JavaScript ou campo extra em nó de efeito é recusado. Fórmulas numéricas são estruturadas como quantidade/dado/bônus; texto descritivo nunca é executado.

Operações declarativas tipadas: `modifier`, `proficiency`, `test`, `damage`, `healing`, `resource`, `recovery`, `condition`, `requirement`, `choice`, `progression` e `action`. Os seus campos enumeram alvos, atributos, tipos de dano, condições conhecidas, custos, limites, alvos, opções e referências. A forma reutiliza conceitos presentes em atributos/modificadores, proficiências, testes/resistências, dano/cura, `RecoverableResource`, descansos, condições, escolhas e progressão.

As listas de atributos, condições e dano vêm diretamente dos contratos do engine (`ABILITY_NAMES`, `CONDITION_IDS`, `DAMAGE_TYPES`). As operações ainda não formam DSL interpretada. Mesmo quando um motor atual executa aquele domínio para conteúdo oficial, o pacote não o alcança até haver adaptador/consumidor que valide contexto, custos, origem, duração, stacking, persistência e replay. Em particular, um nó `action` não cria uma ação de combate; `progression` não altera nível; `condition` não aplica condição; `damage`/`healing` não alteram personagem; `choice` não integra o criador.

## Limites e validação

| Limite | Valor v1 | Razão |
|---|---:|---|
| JSON UTF-8 serializado | 3 MiB | Os catálogos fonte somam cerca de 2,07 MiB compactados; 3 MiB acomoda a projeção com envelope e referências, mantendo limite para importação no navegador. Assets binários não pertencem ao envelope. |
| Arquivos de mídia | 64 entradas; 16 MiB por arquivo e no total | Só PNG/WebP em diretórios locais tipados do pacote. O limite restringe manifesto futuro; V02-04 não recebe os bytes e por isso não confirma hash/tamanho real. |
| Registros | 5.000 por pacote | Inclui espaço para o universo atual e expansão, mas limita iteração/importação síncrona. |
| Dependências / conflitos | 64 de cada | Mantém resolução futura limitada e revisável. |
| Autores | 16, cada um até 120 caracteres | Proveniência legível sem listas desproporcionais. |
| ID local | 1–64 caracteres ASCII minúsculos `[a-z0-9._-]` | Estável, portátil e sem acoplamento ao nome localizado. |
| Nome / descrição | 120 / 4.000 caracteres | Tamanho compatível com formulários e leitura; descrições longas podem futuramente usar anexos textuais versionados. |
| Referências por registro | 128 | Limita relações e custo do validador. |
| Efeitos por registro | 32 | Permite características compostas sem criar grafos arbitrariamente largos. |
| Texto em JSON genérico / propriedades / itens de lista | 16.000 caracteres / 128 / 256 | O maior texto preservado nos registros oficiais tem 9.153 caracteres; 16.000 evita truncamento e mantém limite. Descrição do pacote e do registro continua limitada a 4.000. |
| Profundidade / nós JSON | 12 níveis / 100.000 valores | Evita recursão excessiva e bombardeio estrutural. |
| Números genéricos | finitos entre −1.000.000.000 e 1.000.000.000 | Rejeita `NaN`, infinito e magnitudes não úteis. Operações aplicam limites menores (por exemplo, modificador −30..30; níveis 1..20). |
| IDs de registro / revisões | Únicos no pacote / revisão 1..1.000.000 | Previne referências ambíguas e valores fora do uso previsto. |

O JSON Schema formal valida campos, enumerações, tipos e limites locais. O validador estrutural também limita bytes do JSON e tamanhos declarados, profundidade/custo, duplicatas, referências locais e ciclos locais. A fachada V02-04 acrescenta compatibilidade, identidade, contexto de dependências, referências externas e diagnósticos `{ code, severity, path, recordId?, message, remedy }`. A validação não grava, instala nem ativa conteúdo. Os limites de 1 MiB e 4.000 caracteres genéricos da publicação inicial foram ampliados de forma compatível na V02-06: os catálogos fonte compactados somam cerca de 2,07 MiB e há textos oficiais de até 9.153 caracteres. Os campos de descrição do envelope e do registro mantêm 4.000 caracteres.

Campos desconhecidos no envelope/registro/operação são rejeitados para que payload de versão futura não pareça parcialmente válido. `mechanics` e `metadata` são os dois objetos de extensão declarados: aceitam JSON simples limitado, sem código e sem semântica implícita. `files` descreve somente mídia raster inerte e não tem referência a registro, carregador ou exibição. V02-04 valida o manifesto/path; como não recebe bytes, não confirma hash nem tamanho real. Essa confirmação pertence à futura importação, antes de persistir ou exibir mídia.

O validador estrutural recebe contexto de compatibilidade. O contexto corrente reconhece `dnd-2024` / `SRD 5.2.1` e Engine API 1; testes podem fornecer outro contexto explicitamente. A identidade SRD e os aliases históricos estão mapeados em [`V02_ID_MIGRATION.md`](V02_ID_MIGRATION.md), usando `ContentPackAddress` como identidade comum dos alvos, sem alterar a forma JSON da referência. V02-04 valida o inventário fornecido; o plano puro de V02-05 ordena dependências e conflitos, mas nunca ativa o conjunto. Consulte [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md). Pacote de regras/cânone Amandoka só será validável para ativação depois da definição autoral e registro da sua política; o schema não presume regras autorais.

## Fixtures

Válidas: `valid/minimal.json`, `species.json`, `background.json`, `item.json`, `spell-effects.json`, `class-progression.json`, `dependency.json` e `derived-record.json`. Em conjunto mostram pacote mínimo, espécie, antecedente, item, magia com teste/dano, classe com recurso/progressão, dependência exata e derivação sem alterar o registro de origem.

Inválidas: `invalid/missing-reference.json`, `missing-dependency.json`, `duplicate-identifiers.json`, `unsupported-effect.json`, `incompatible-version.json` e `incompatible-rules-version.json`. Specs também cobrem campos desconhecidos, licença vazia, conteúdo declarativo/descritivo, formato de versão, limites, objetos não JSON, dependências duplicadas e referências cíclicas.

São fixtures técnicas internas. Não entram em `public/data`, não são parte da baseline dos 872 registros e não aparecem para usuários.

## Evolução, compatibilidade e limites da entrega

Schema v1 pode ser ampliado de forma compatível com campos opcionais; uma quebra de forma, semântica de referência ou formato exige `schemaVersion` novo e validador explícito. Versões publicadas de pacote são imutáveis. Uma atualização editorial/mecânica do pacote incrementa SemVer e revisões apenas dos registros alterados; referências/pins existentes não são atualizados automaticamente. Regras permanecem exatas e a faixa Engine API declara compatibilidade sem alterar `CharacterRecord.catalogSnapshot`.

Catálogo oficial permanece nos 15 arquivos locais sem mudança. Personagens D&D seguem selecionando esses catálogos sem pacote Homebrew; `CharacterRecord`, `catalogSnapshot` v1, save de campanha v1, transferência JSON de personagem e isolamento account-scoped não foram alterados. A tarefa V02-02 entregou somente o contrato/schema; a V02-03 acrescentou mapa oficial, resolução contextual de aliases e prévia pura de migração. Ainda não há persistência de pacotes, importação/exportação Homebrew nem migração gravada.

Ainda exigem fases posteriores: conjunto ativo e seleção persistida (V02-07), pins e preservação de conteúdo referenciado em personagens/saves (V02-08/09) e paridade (V02-10). V02-06 adiciona a projeção e o adaptador nativos, sem migrar consumidores existentes. V04 define editores/DSL e ligações de efeitos; até lá, as declarações de efeitos de pacotes permanecem inertes.

## Validações desta execução

| Verificação | Resultado |
|---|---|
| `npm.cmd test -- --watch=false --include=src/engine/catalog/**/*.spec.ts` | **Passou:** 5 arquivos, 24 testes, incluindo schema/fixtures, contratos de catálogo e baseline oficial. |
| Validação JSON Schema 2020-12 com AJV | **Passou:** todas as fixtures válidas foram aceitas pelo artefato publicado. |
| `npm.cmd test -- --watch=false` | **Tentado; bloqueado na compilação** por alterações locais fora do escopo em autoria de aventura/mapa e fixtures de miniaturas. Ver detalhes em [`POST_MVP_ROADMAP.md`](POST_MVP_ROADMAP.md#9-atualização-v02-02--14122026). |
| `npm.cmd run build:pages` | **Tentado; bloqueado pela mesma compilação local fora do escopo.** |
| UTF-8 e `git diff --check` | Executados nos arquivos desta entrega; sem erros de codificação/whitespace. Permanecem apenas avisos Git de normalização LF/CRLF em arquivos locais rastreados. |

Os erros de compilação citados são identificados por caminhos fora do schema, validator e fixtures desta entrega; esses arquivos locais foram preservados.

## Critérios de aceite V02-02

- [x] Schema v1 formal e contrato TypeScript inferido de uma única definição.
- [x] Envelope separa versão do schema, SemVer do pacote, versão exata de regras e faixa de API do engine.
- [x] Os 15 catálogos estão no union de categoria; criação do zero/derivação, IDs/revisões e referências qualificadas estão definidos.
- [x] Operações declarativas fechadas distinguem dados descritivos e declarações; não existe código arbitrário nem status executável sem consumidor.
- [x] Validador emite código, caminho e mensagem; valida limites, referências locais, dependências declaradas, compatibilidade e ciclos de `requires`.
- [x] Fixtures válidas/inválidas estão isoladas da fonte oficial; catálogo e contratos v1 não mudam.
- [x] Testes do schema/fixtures, baseline, suíte completa, build Pages, UTF-8 e `git diff --check` executados antes da conclusão.

**Próxima tarefa de Homebrew após a V02-06:** **V02-07 — conjunto ativo e seleção persistida**. A projeção SRD e os limites atualizados estão em [`V02_SRD_PACKAGE.md`](V02_SRD_PACKAGE.md); V02-05 fornece a resolução exata sem ativar ou persistir conjuntos em [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md). A política estrutural/path continua em [`V02_PACKAGE_VALIDATION.md`](V02_PACKAGE_VALIDATION.md), e o mapa oficial em [`V02_LEGACY_ID_MAP.json`](V02_LEGACY_ID_MAP.json).
