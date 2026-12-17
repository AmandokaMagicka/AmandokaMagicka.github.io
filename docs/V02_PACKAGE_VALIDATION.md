# V02-04 — Validação de pacotes e caminhos locais

**Data:** 14/12/2026

**Estado:** pré-validação pura implementada. Não instala, persiste, ativa ou carrega assets; catálogo oficial e contratos v1 permanecem inalterados.

## Pipeline e resultado

`validateContentPackPipeline(value, context)` em `src/engine/catalog/content-pack-validation.ts` é a fachada única para a pré-validação. Ela reutiliza `validateContentPackStructure`/`getContentPackCompatibilityIssues` do contrato V02-02 e `LegacyIdAliasResolver`/`inspectPersonalPackageIdentity` da V02-03. Não duplica o schema nem altera o objeto recebido.

O resultado separa propriedades que não são equivalentes:

| Campo | Valores | O que afirma |
|---|---|---|
| `structuralStatus` / `structurallyValid` | `valid` / `invalid` | Shape v1, limites intrínsecos, identidade pessoal e consistência local do pacote. |
| `compatibilityStatus` | `compatible` / `incompatible` / `not-evaluated` | `systemId`, versão de regras e faixa da Engine API contra a política informada. Incompatibilidade não é reportada como JSON malformado. |
| `dependencyStatus` / `dependenciesSatisfied` | `not-required`, `satisfied`, `unverified`, `missing`, `incompatible`, `ambiguous`, `cyclic`, `invalid` | Fecho de dependências no inventário explicitamente fornecido. Sem inventário, dependências declaradas ficam `unverified` e não são consideradas satisfeitas. |
| `referenceStatus` / `referencesResolved` | `resolved`, `unverified`, `unresolved`, `not-evaluated` | Endereços internos/externos e revisões. Referências não recebem substitutos. |
| `mechanicsStatus` / `mechanicallyExecutable` | `descriptive-only`, `declared-unsupported`, `not-evaluated`; boolean sempre `false` nesta fase | Indica se há declarações mecânicas e se existe consumidor Homebrew. A forma declarativa válida não significa execução. |

O contexto pode fornecer a política de compatibilidade, IDs locais instalados, inventário de pacotes previamente aceitos e o resolver oficial. A validação do candidato não o inclui automaticamente no inventário nem instala dependências. Se o inventário tiver mais de 256 entradas, a resolução é interrompida e reportada como não verificada.

### Etapas executadas

1. O validador V02-02 verifica JSON simples, versão do schema, campos, tipos, enums, limites, duplicatas, regras declarativas, referências internas, ciclo local `requires` e manifesto de arquivos.
2. A compatibilidade de regras/API é calculada separadamente. A política padrão aceita `dnd-2024`, `SRD 5.2.1` e Engine API 1.
3. `inspectPersonalPackageIdentity` recusa o ID builtin SRD e colisão com IDs pessoais instalados. Nome, autoria e texto não concedem namespace.
4. Se um inventário for fornecido, cada dependência e dependência transitiva deve encontrar exatamente uma identidade e versão SemVer. Ausência, release diferente, pacote incompatível/inválido, duplicata ambígua ou ciclo geram diagnóstico impeditivo.
5. Referências qualificadas são verificadas por `packageId`, `category`, `recordId` e `revision`. Referências SRD chamam o resolver V02-03 com categoria e pacote explícitos. Para pacotes pessoais, o destino deve existir na release exata fornecida.
6. Efeitos declarativos válidos recebem diagnóstico `limitation` porque nenhum executor genérico de pacotes existe. Operações desconhecidas/código continuam erros estruturais do schema.
7. A saída é ordenada deterministicamente por caminho/código/mensagem e inclui orientação de correção.

O endereço qualificado continua sendo o contrato único de V02-02/V02-03; a validação não introduz alias, formato de referência ou campo de asset paralelo. O schema v1 também não permite que pacotes declarem aliases próprios.

## Diagnósticos

Cada item de `diagnostics` contém `code`, `severity`, `path`, `message` e `remedy`; `recordId` e `dependencyChain` aparecem quando aplicáveis. Códigos existentes do validador estrutural são preservados.

| Severidade | Uso | Exemplos |
|---|---|---|
| `error` | Impede considerar a propriedade verificada; não permite instalação/uso | `package-id.reserved`, `package-id.collision`, `compat.rules-version`, `dependency.missing`, `dependency.incompatible`, `dependency.cycle`, `reference.revision-mismatch`, `file.path-layout`. |
| `warning` | A validação depende de contexto que não foi fornecido | `dependency.context-required`, `reference.context-required`, `reference.official-unverified`. |
| `limitation` | Dado estruturalmente aceito sem capacidade de runtime ou bytes disponíveis | `mechanics.no-consumer`, `file.bytes-unavailable`. |

Uma dependência sem inventário não é marcada como ausente: ela fica `unverified`. Com inventário explícito, a ausência é `dependency.missing`. Os dados originais são sempre deixados como recebidos; diagnóstico não é migração nem ação de correção automática.

## Dependências, referências e identidade oficial

- Dependências continuam sendo versões SemVer exatas. A validação de contexto percorre o grafo até 256 pacotes, detecta arestas circulares e não escolhe entre releases duplicadas.
- Referências internas são conferidas pelo schema contra ID, categoria e revisão do pacote. Referências externas exigem dependência declarada e o alvo presente na release informada.
- Para conteúdo SRD, o resolver V02-03 confere o ID legado exato, categoria e revisão 1. Desde V02-06, o adaptador gera um `ContentPack` nativo em memória e o resolver recebe essa release separadamente como `builtinPackages`; o inventário pessoal nunca pode satisfazer nem substituir a identidade SRD.
- IDs pessoais iguais em pacotes diferentes continuam endereços diferentes por `packageId`. Duas entradas com mesmo `packageId` e versão no inventário são ambíguas, mesmo que o conteúdo pareça igual.
- A seleção do conjunto ativo continua futura; V02-05 agora produz somente um plano puro e nenhum conflito aplica override ou substituição automática.

## Política de recursos e caminhos

O campo `files[]` do schema v1 declara somente manifesto raster passivo. Cada caminho é relativo ao pacote que contém a entrada; não é URL, caminho do computador, caminho de `public/` nem endereço de outro pacote. A forma canônica aceita é exatamente:

```text
assets/<grupo>/<nome-em-minusculas>.png
assets/<grupo>/<nome-em-minusculas>.webp
```

`<grupo>` só pode ser `covers`, `illustrations`, `icons`, `thumbnails`, `creatures`, `maps` ou `other`. O nome usa ASCII minúsculo, dígitos, ponto, sublinhado ou hífen; não aceita ponto duplo. `mediaType` precisa corresponder à extensão. Não há subpastas adicionais.

Essa política recusa caminhos absolutos, `.`/`..`, barras invertidas, segmentos vazios, URI/protocolo, percent-encoding simples/duplo, extensão não raster, raiz oficial (`public/assets`/`public/data`) e um caminho com prefixo de outro pacote. O formato ASCII canônico torna codificações alternativas, barras Unicode semelhantes e colisões de caixa inválidas pelo próprio alfabeto. Como os arquivos não são extraídos nesta fase, não há consulta ao filesystem, symlink, `Path.resolve`, acesso de rede ou dependência de filesystem no runtime Angular/GitHub Pages.

As pastas tipam a finalidade do arquivo, mas o schema atual não associa um asset a um registro nem fornece carregador ou exibição. Sem `files` binários no envelope, o validador só verifica sintaxe do caminho, tipo declarado, contagem/tamanho declarados e formato do SHA-256; não consegue comparar o hash ou tamanho com bytes reais. Cada manifesto válido produz a limitação `file.bytes-unavailable`. Não há upload nesta tarefa.

SVG, HTML, JavaScript, fontes e protocolos ativos não são permitidos. PNG/WebP permanecem dados inertes e ainda não são abertos pelo runtime. Uma futura importação terá de validar os bytes MIME/hash reais, limitar decodificação e gravar sob storage isolado por pacote/conta; nunca poderá extrair diretamente para assets oficiais ou usar um caminho fornecido para abrir arquivo local.

## Limites de segurança

| Recurso validado | Limite | Aplicação |
|---|---:|---|
| JSON do pacote | 3 MiB UTF-8 | Validador estrutural; ampliado na V02-06 para caber a projeção SRD íntegra (fontes somam ~2,07 MiB compactadas, antes do envelope). |
| Registros por pacote | 5.000 | Schema v1; IDs únicos entre categorias do mesmo pacote. |
| Dependências/conflitos declarados | 64 de cada | Schema v1. |
| Pacotes por inventário de resolução | 256 | Impede expansão ilimitada do grafo em uma prévia síncrona no navegador. |
| Arquivos raster | 64; 16 MiB por arquivo e no total declarados | Schema v1; bytes não estão disponíveis nesta etapa. |
| Referências / efeitos por registro | 128 / 32 | Schema v1; custo de traversal limitado. |
| JSON genérico | profundidade 12, 100.000 nós | Validador estrutural; protege recursão e custo de validação. |
| Campos extensíveis | 16.000 caracteres, 256 itens por lista genérica, 128 propriedades | Schema/validador estrutural; o maior texto do SRD atual tem 9.153 caracteres. Descrição de pacote/registro continua em 4.000. |
| Caminho de asset | ASCII canônico em até 240 caracteres pelo schema | Raiz e basename restritos a grupos e PNG/WebP; sem resolução de filesystem. |

Os limites de pacote/registro/campos são os limites v1 já estabelecidos; 256 se aplica apenas à prévia transitiva e pode ser ajustado em uma versão futura de política sem alterar o envelope. O limite impede trabalho não limitado caso um inventário local seja muito grande.

## Dados que permanecem fora desta entrega

- Sem persistência, importação/exportação de pacote, ativação de conjunto, download ou instalação automática.
- Sem bytes de assets, verificação criptográfica efetiva de mídia, extração de arquivo, upload ou exibição em `<img>`.
- O adaptador SRD já fornece pacote/consulta e resolução nativa; a aplicação ainda não persiste nem seleciona conjuntos ativos.
- Sem execução de efeitos Homebrew. Todos os registros com `behavior: declarative` recebem limitação explícita; `mechanicallyExecutable` continua `false`.
- A resolução determinística de conflitos agora está em V02-05; ainda não há override, política de conjunto ativo, instalação ou persistência.
- Sem mudanças nos 15 catálogos/872 fingerprints, `CharacterRecord`, save/campanha v1, contratos de autoria de aventuras/mapas ou storage de contas.

## Testes e sequência

`content-pack-validation.spec.ts` cobre status separados, incompatibilidade de regras, identidade reservada/colisão, dependência ausente/exata/incompatível/ambígua/transitiva/circular, endereço e revisão de referências, resolver SRD, referências dentro de efeitos, caminhos permitidos e maliciosos, limite de grafo, determinismo e ausência de mutação. `content-pack-schema.spec.ts` mantém fixtures e paridade do JSON Schema formal. Fixtures permanecem sob `src/engine/catalog/fixtures/content-packs`, fora dos catálogos públicos.

Na conclusão desta etapa, a próxima tarefa era V02-05, registrada em [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md). Após V02-06, a próxima tarefa atual é **V02-07 — Conjunto ativo e seleção persistida**. A validação de V02-04 continua sem gravação, instalação ou ativação.
