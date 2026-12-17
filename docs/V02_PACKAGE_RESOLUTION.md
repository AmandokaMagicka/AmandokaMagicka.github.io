# V02-05 — Resolução de dependências e conflitos

**Data:** 14/12/2026

**Estado:** resolvedor puro implementado. Produz plano de prévia; não instala, persiste, ativa ou executa efeitos.

## Contrato

`resolveContentPackSet(input)` em `src/engine/catalog/content-pack-resolver.ts` recebe:

- `requestedPackages`: IDs de pacote e versões SemVer exatas solicitadas;
- `availablePackages`: inventário de candidatos já carregados pelo chamador e escopados à conta;
- `builtinPackages`: releases oficiais fornecidas somente pelo registro confiável da aplicação; nunca são lidas do inventário pessoal;
- política de compatibilidade opcional;
- resolver oficial de aliases da V02-03, quando referências/aliases históricos forem usados;
- `personalAliases` opcional para adaptadores de formatos legados. Aliases não são um campo de pacote v1.

A função não lê storage, não confia em nome de exibição, não altera candidatos e não instala dependências. O plano e seus arrays/objetos são congelados. Um erro bloqueante deixa `loadOrder` vazio; os nós e diagnósticos encontrados continuam no plano para permitir correção sem perder a causa.

O plano contém solicitações, pacotes encontrados e versões exatas, versões selecionadas sem conflito, ordem de carga, dependências transitivas, referências qualificadas encontradas, conflitos, pacotes bloqueados e diagnósticos. Cada referência mantém o endereço original (`packageId`, `category`, `recordId`, `revision`, `relation`) e ganha estado resolvido, não verificado ou não resolvido. Referências desconhecidas não recebem substitutos.

## Algoritmo

1. Ordenar solicitações, inventário pessoal e releases builtin pela identidade técnica (`packageId`, versão). Validar cada pacote necessário com `validateContentPackStructure` e `getContentPackCompatibilityIssues`, reutilizando o contrato V02-02.
2. Tratar cada pacote selecionado como nó `(packageId, version)` e cada dependência como aresta do consumidor para a release exata requerida. A versão usa o mesmo validador SemVer do schema.
3. Percorrer dependências transitivas em ordem estável. Uma release compartilhada vira um único nó e registra todos os pais em `requiredBy`.
4. Detectar identidades repetidas no inventário selecionado, referências que apontam para pacote/revisão ausentes, pacote incompatível, namespaces reservados, releases conflitantes do mesmo ID e ciclos.
5. Aplicar conflitos declarados em qualquer direção: se um pacote selecionado declara conflito com outro também selecionado, bloquear ambos. `conflicts` é por `packageId` e portanto abrange todas as versões desse pacote.
6. Conferir referências por endereço qualificado e revisão. Para o SRD, comparar o alvo da release builtin e, quando fornecido, conferir também o alias histórico por `LegacyIdAliasResolver`.
7. Verificar aliases de importadores legados contra o resolver oficial, detectando apropriação de alias SRD, duplicatas, ambiguidades, ciclos e destino ausente. Esses aliases temporários não alteram os pacotes nem o schema.
8. Produzir ordem topológica com dependências antes dos consumidores. Entre nós igualmente elegíveis, ordenar por identidade completa. Se o plano tiver erro, não sugerir uma ordem parcial para ativação.

A ordenação não escolhe versão. O schema v1 fixa `dependencies[].version` em SemVer **exata**, assim como a solicitação do resolvedor. Uma versão disponível diferente é `dependency.version-incompatible`; quando caminhos solicitam releases distintas do mesmo `packageId`, o conjunto é bloqueado com `package.version-conflict`. Faixas (`^`, `~`, `>=`) e política “mais recente” não fazem parte do contrato v1; introduzi-las requer nova versão de schema e regra explícita de seleção.

Pacotes diferentes podem repetir nome de exibição, pois a identidade é o par de package ID e release. Nomes não participam de colisões. O schema v1 não declara overrides; conflitos nunca resultam em “último vence”, substituição automática ou escolha pela ordem do inventário.

## Diagnósticos e limites

Os diagnósticos reaproveitam `{ code, severity, path, message, remedy, recordId?, dependencyChain? }` da V02-04. Códigos novos importantes incluem `package.identity-duplicate`, `package.version-conflict`, `package.conflict`, `package.builtin-unavailable`, `record.identity-conflict`, `reference.ambiguous`, `dependency.cycle`, `dependency.missing`, `dependency.version-incompatible`, `alias.official-collision` e `alias.cycle`.

| Limite da prévia | Valor |
|---|---:|
| Releases candidatas no inventário | 256 |
| Pacotes raiz solicitados | 256 |
| Arestas do grafo | 16.384 (256 × 64 dependências do schema v1) |
| Aliases externos de compatibilidade | 4.096 |
| Dependências declaradas por pacote | 64, limite do schema v1 |

Um duplicado só bloqueia quando sua identidade exata é solicitada/necessária; versões distintas no inventário são releases candidatas e não entram no fecho sem solicitação. A mesma identidade repetida no fecho é ambígua e não seleciona cópia. A identidade SRD só pode ser satisfeita por uma release fornecida em `builtinPackages`; uma cópia pessoal sob esse ID gera `package.builtin-collision` e bloqueia a resolução.

## Integridade, compatibilidade e limites

- O resolvedor recebe apenas o inventário fornecido pelo chamador; isolamento entre contas é responsabilidade do serviço que formar esse inventário. Nenhum storage é consultado ou modificado.
- Os 872 registros SRD, os 15 catálogos, os fingerprints e contratos v1 de personagem/save permanecem fora do conjunto mutável.
- A falha é atômica porque esta etapa só calcula um plano imutável; `loadOrder` não contém subconjunto instalável quando há erros.
- Efeitos continuam declarativos e sem consumidor Homebrew. `mechanicallyExecutable` permanece `false`.
- O pacote nativo SRD é gerado sob demanda a partir de `public/data`, sem arquivo duplicado de registros. Ainda não há conjunto ativo, importação, instalação, persistência, pin em personagem/save ou migração.
- Referências package-to-package incluem `recordId` e `revision`; uma release que não contenha exatamente o destino bloqueia o pacote de origem. O endereço bruto segue no relatório para inspeção/exportação.

## Testes e próxima etapa

`content-pack-resolver.spec.ts` cobre pacote independente, cadeias, dependência compartilhada/múltiplos caminhos, ciclos diretos e indiretos, ausências e versão incompatível, pins conflitantes, duplicata de identidade, namespaces oficiais, homônimos, referências/revisões, referências ambíguas por identidade duplicada, conflitos declarados, identidade de registro conflitante, aliases duplicados/oficiais/circulares, rejeição de range no schema v1, limite do grafo, ordem independente da entrada e ausência de mutação.

Validação desta entrega: o teste do resolver passou (**1 arquivo, 18 testes**); as specs de catálogo passaram (**8 arquivos, 60 testes**, incluindo schema, aliases e baseline); a baseline oficial isolada passou (**1 arquivo, 4 testes**). A suíte completa executou 92 arquivos/835 testes: **834 passaram e 1 falhou** em `dice-page.spec.ts`, que espera uma classe visual de rolagem natural não observada na implementação local de `dice-page.ts` (arquivo já modificado antes da V02-05 e preservado). `npm.cmd run build:pages` passou isoladamente; mantêm-se os avisos CSS já conhecidos das duas folhas de personagem.

Próxima tarefa oficial após a implementação do pacote nativo: **V02-07 — Conjunto ativo e seleção persistida**. V02-06 fixa o pacote D&D — SRD 5.2.1 em `1.0.0`; o carregador legado continua ativo enquanto os consumidores migram gradualmente.
