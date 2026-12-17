# V02-06 — Pacote nativo SRD e adaptador

**Data:** 14/12/2026
**Estado:** projeção determinística e adaptador somente para leitura implementados; consumidores legados permanecem no fluxo atual.

## Identidade e procedência

O manifesto atual declara `SRD 5.2.1`; `docs/SRD_CATALOGS.md` confirma que os registros estruturados foram filtrados para `srd-2024`, com o SRD oficial como autoridade normativa. Portanto, o pacote nativo usa sistema `dnd-2024`, versão de regras `SRD 5.2.1`, packageId reservado da V02-03 e versão SemVer inicial `1.0.0`.

| Metadado | Valor |
|---|---|
| Nome | D&D — SRD 5.2.1 |
| Identidade | `urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465` |
| Origem / disponibilidade | `srd` / `native` |
| Estado padrão declarado | ativo |
| Edição direta / derivação | não permitida / permitida |
| Regra / Engine API | `dnd-2024`, `SRD 5.2.1` / API 1 |
| Licença | CC BY 4.0 (`CC-BY-4.0`) |

O descritor confiável da aplicação em `srd-content-pack.ts` controla identidade e permissões. Os campos equivalentes em `metadata` são informativos, não concedem namespace nem autoridade a um pacote importado. A autoria/licença do SRD fica atribuída a Wizards of the Coast LLC, com o texto de atribuição de `public/data/ATTRIBUTION.txt`. A transcrição estruturada veio do Open5e API v2 (`srd-2024`); ela não substitui o documento SRD. Labels em português e traduções próprias do projeto permanecem nos arquivos de locale, fora do conteúdo oficial do pacote.

## Geração sem segunda fonte de dados

`createSrdContentPack(manifest, catalogs)` recebe o manifesto e os 15 `CatalogFile` já carregados e validados. A função exige `sourceVersion === "SRD 5.2.1"`, todas as categorias, contagens corretas e referências fechadas; não lê filesystem, rede ou storage.

O gerador percorre `CATALOG_CATEGORIES` na ordem definida, ordena os registros pelo ID técnico e canoniza as chaves dos objetos JSON. Cada registro preserva ID legado completo, categoria, nome, objeto `mechanics` e `source`, com `revision: 1`. `relationships[]` vira referência qualificada ao pacote SRD; os 12 vínculos de subclasses usam `relation: "requires"`. IDs globais permanecem intactos, sem retirar prefixos ou renomear referências.

Todos os 872 registros ficam com `behavior: "descriptive"` e `effects: []`. Isso projeta o marcador legado `execution: "pending"` para o contrato do pacote; não afirma que nenhum dado mecânico de catálogo seja lido pelos engines oficiais atuais. A projeção não copia o marcador de execução como um campo paralelo e não transforma texto em operação.

O pacote é derivado em memória de `public/data`; não há JSON oficial gerado e mantido em paralelo. Os 15 arquivos existentes continuam como fonte de verdade, fingerprints e distribuição estática. Repetir a geração sobre a mesma fonte produz o mesmo JSON mesmo que a ordem de entrada de arquivos/registros varie. A validação estrutural do schema v1 é aplicada à saída.

## Adaptador legado e consulta qualificada

`SrdCatalogAdapter` encapsula a projeção e o `LegacyIdAliasResolver` oficial. A interface fornece:

- `contentPack`: pacote congelado e somente para leitura;
- `getRecord(address)`: busca por `packageId`, `category`, `recordId` e `revision`;
- `getLegacyRecord(address)`: cópia congelada na forma `CatalogRecord` atual;
- `resolveLegacyId(id, category?)`: resolução exata, preservando estados unknown/ambiguous/category-mismatch;
- `getByLegacyId(id, category?)`: visão conjunta do endereço, registro do pacote e registro legado;
- `getRecords(category)`: consulta por categoria.

`CatalogDataService.loadSrdAdapter()` cria/cacheia o adaptador sob demanda a partir do bundle já validado. `loadAll`, `load`, `loadBundle` e os consumidores existentes não mudam. Criador, ficha, engines, progressão, magia, inventário, combate, criaturas, aventura, tabuleiro, persistência e transferências continuam usando suas APIs atuais; não houve migração em lote.

## Resolver e pacotes derivados

`resolveContentPackSet` aceita `builtinPackages` separado de `availablePackages`. Essa primeira lista é uma fronteira confiável fornecida somente pelo código da aplicação. Inventário account-scoped permanece reservado a candidatos pessoais. A versão exata `1.0.0` resolve como namespace `srd`; pin `1.0.1` não seleciona automaticamente `1.0.0`. Cópia pessoal com o ID reservado produz `package.builtin-collision`; duplicata de release builtin também bloqueia a resolução.

Um pacote Homebrew pode declarar a dependência exata:

```json
{
  "packageId": "urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465",
  "version": "1.0.0"
}
```

Sua `references[]` e `derivedFrom` usam o mesmo endereço qualificado do schema v1, por exemplo `category: "classes"`, `recordId: "classes.wizard"`, `revision: 1`. O resolver confere alias histórico quando recebe o resolver V02-03 e verifica a existência do registro na release builtin escolhida. Uma derivação cria seu próprio ID, revisão e mecânicas copiadas; nunca grava no registro SRD. Referência inexistente, pacote ausente ou versão incompatível mantém endereço original e bloqueia o plano sem alteração parcial.

## Limites de compatibilidade mecânica

A presença da release no resolver não cria conjunto ativo nem consumidor genérico. A saída do plano continua com `mechanicallyExecutable: false`. Os registros do pacote usam `effects: []`; operações Homebrew declarativas permanecem inertes. Os engines oficiais atuais continuam atendendo seus recortes explícitos e allowlists, sem serem migrados para `ContentPack` nesta tarefa.

Não foram alterados os 872 registros nem os fingerprints, os 15 catálogos, aliases históricos, `CharacterRecord`, `catalogSnapshot` v1, transferência JSON v1, save v1, isolamento por conta ou a aventura O Eco Sem Nome. A disponibilidade nativa/default-active consta do descritor; a persistência de seleção e do conjunto ativo fica para V02-07.

## Ajustes compatíveis aos limites do schema

Os catálogos fonte compactados somam cerca de 2,07 MiB (2,17 MB decimais), antes do envelope e das referências. Também há descrições oficiais em `mechanics` com até 9.153 caracteres. Portanto, o limite estrutural v1 foi ampliado de 1 para 3 MiB e o limite de strings em JSON genérico, de 4.000 para 16.000 caracteres. Descrição do pacote e do registro permanece limitada a 4.000. A extensão é permissiva e mantém o mesmo formato e schemaVersion; o JSON Schema publicado foi regenerado da fonte TypeScript. Profundidade, número de nós, quantidade de registros e demais limites continuam valendo.

## Verificações e continuidade

`srd-content-pack.spec.ts` cobre geração determinística, validação estrutural, paridade dos 872 IDs/campos/12 relações, consultas do adaptador, resolução independente e como dependência Homebrew, versão exata, colisão com identidade oficial, referência ausente e não mutação. `official-compatibility-baseline.spec.ts` continua responsável pelos fingerprints oficiais e contratos v1.

Não há importação/exportação de pacote, instalação, persistência, conjunto ativo, pins em personagens/saves, edição direta ou novos executores de mecânica. O próximo passo executável da sequência oficial é **V02-07 — Conjunto ativo e seleção persistida**, mantendo o SRD pré-selecionado, o caminho padrão sem Homebrew e a opção futura de conjunto vazio.
