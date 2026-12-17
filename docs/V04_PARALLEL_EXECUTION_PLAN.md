# Preparação paralela — V04-02, V04-03 e V04-07

> Registro de preparação. O estado após integrar V04-04/V04-05 e concluir V04-06 está em [V04_INTEGRATION.md](V04_INTEGRATION.md).

## Estado da integração de V04-04/05/06 (2026-12-16)

As implementações V04-04 e V04-05 foram comparadas com a baseline real da pasta principal e integradas localmente; seus worktrees originais foram preservados. A suíte combinada passou em 992 testes/113 arquivos, partindo dos 943 da baseline. O simulador V04-06 reutiliza o validador e o runtime V04-05 em fixtures descartáveis, com entradas/RNG controlados e sem persistência. A suíte final passou em 1.004 testes/115 arquivos. DSL, pins exatos, `mechanics.homebrewEffects`, `record.effects` e `behavior` mantêm os contratos descritos abaixo; capacidades sem consumidor permanecem bloqueadas. Próxima tarefa oficial: V04-08 — importação/exportação local.

## Baseline compartilhada

Os três worktrees partem do mesmo `HEAD` (`2820af6`) e desta cópia local consolidada, sem commit. A baseline combina:

- Todas as alterações rastreadas e não rastreadas da cópia principal no momento da preparação, incluindo a documentação e o launcher atuais da V03-06 e as demais alterações locais preexistentes.
- Os arquivos novos da V04-01: serviço e testes, editor comum, relatório, roteiro E2E e capturas reais em `artifacts/v04-01/`.
- O acréscimo V04-01 em `app.routes.ts`, `app.html`, `ARCHITECTURE.md`, `POST_MVP_ROADMAP.md` e `ROADMAP.md`, incorporado sobre as versões atuais da cópia principal. A linha de conclusão detalhada da V03-06 foi preservada.

O worktree original `AmandokaMagicka-v04-01` continua separado e intacto. A cópia principal também não foi modificada durante a consolidação. Arquivos ocultos pelos excludes locais do worktree principal foram incluídos quando são arquivos de projeto; por isso aparecem como itens locais adicionais em `git status` nos novos worktrees e devem ser preservados. Os diretórios `node_modules` são junctions para as dependências da cópia principal, compartilhadas somente para leitura durante as tarefas; não executar instalações/atualizações simultâneas. `.angular`, `dist` e perfis de navegador foram deixados fora; os caches/builds e a evidência específica de cada tarefa devem ser próprios. As capturas da V04-01 foram copiadas para manter seu relatório utilizável.

## Worktrees

| Branch | Diretório | Responsabilidade |
|---|---|---|
| `codex/v04-02` | `D:\Dev\amanda\AmandokaMagicka-v04-02` | Editor guiado de registros tipados e referências de catálogo. |
| `codex/v04-03` | `D:\Dev\amanda\AmandokaMagicka-v04-03` | Schema fechado, validador, limites e fixtures da DSL de efeitos. |
| `codex/v04-07` | `D:\Dev\amanda\AmandokaMagicka-v04-07` | CRUD local de aventuras, cenas, objetos, diálogos e objetivos. |

## Responsabilidade por arquivos

Os diretórios Git são independentes, mas os merges futuros podem conflitar por caminho. Cada frente deve limitar alterações aos arquivos da sua coluna; qualquer exceção deve ser anotada antes de compartilhar uma mudança comum.

| V04-02 | V04-03 | V04-07 |
|---|---|---|
| `src/app/features/content/content-pack-library-page.*` e seus testes: única frente autorizada a estender a interface compartilhada de V04-01 com edição de registros. | `src/engine/catalog/content-pack-validation.ts` e seus testes, se a integração ao pipeline for necessária; novos módulos de efeitos declarativos e fixtures próprios. | `src/app/app.routes.ts` e `src/app/app.html`: única frente autorizada a adicionar a rota e navegação da autoria de aventuras. |
| Novos componentes de registros em `src/app/features/content/record-*` e serviços de autoria em `src/app/core/content/record-*`. | Novos arquivos `src/engine/catalog/content-pack-effects-*`, specs e fixtures específicos da DSL. | Novos arquivos `src/app/features/adventure/homebrew-adventure-*`, `src/app/core/adventure/homebrew-adventure-*` e, se necessário, módulos puros próprios em `src/engine/adventure/homebrew-*`. |
| `src/engine/catalog/content-pack-schema.ts` permanece somente leitura nesta tarefa; usar as formas existentes de `records` e seus endereços tipados. | `src/engine/catalog/content-pack-schema.ts` e os contratos gerais da biblioteca V04-01 permanecem somente leitura; V04-03 valida a DSL em módulo próprio. | Serviços, schema de pacote e editor comum V04-01 permanecem somente leitura; reutilizar a persistência existente sem trocar versão nem ativar efeitos. |

Arquivos compartilhados de baseline que nenhuma frente deve editar em paralelo: `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/POST_MVP_ROADMAP.md`, `package.json`, `package-lock.json`, `angular.json`, `src/app/core/content/local-content-pack.service.ts`, `src/engine/catalog/content-pack-schema.ts` e `src/app/app.html`/`app.routes.ts` fora da responsabilidade exclusiva de V04-07. Cada tarefa registra resultados em seu próprio documento `docs/V04_0N_*.md`; os documentos centrais são atualizados na integração coordenada.

## Saídas e validação

- Evidências: `artifacts/v04-02/`, `artifacts/v04-03/` e `artifacts/v04-07/`.
- Builds Pages: `dist/v04-02-pages`, `dist/v04-03-pages` e `dist/v04-07-pages`.
- Harnesses novos devem ficar separados: `tools/v04-02-content-records-e2e.cjs`, `tools/v04-03-effects-e2e.cjs` e `tools/v04-07-adventure-authoring-e2e.cjs`; não editar os harnesses comuns preexistentes.
- Baseline validada antes das implementações: `npm.cmd test -- --watch=false`, **102 arquivos e 917 testes aprovados**. As três frentes mantêm os arquivos locais não rastreados; nenhum `git checkout`, reset, clean ou commit pode ser usado para substituir a baseline.
- V04-02, V04-03 e V04-07 dependem da V04-01 e não dependem umas das outras. Os módulos exclusivos permitem implementação simultânea; alterações centrais só entram depois por integração revisada.

## Estado de V03-06

A baseline usa a cópia principal atual da documentação, launcher e demais alterações da V03-06. Seu estado continua **preparação técnica/documental concluída e homologação humana pendente de decisão da Criadora**. Nenhuma frente V04 altera participantes, resultados, launcher ou estado de conclusão da V03-06.

## Contrato preparado — V04-04 e V04-05

Na preparação, as duas frentes partiram da baseline integrada completa e permaneceram independentes. Não alterar os arquivos de integração compartilhados durante a implementação paralela foi a regra daquela etapa. Cada frente documentou seu próprio resultado e manteve harness, artefatos e build isolados; a integração atual está registrada acima.

### Contrato compartilhado de efeito

- A forma é `ContentPackEffectDsl` v1 de `src/engine/catalog/content-pack-effects.ts`; `validateContentPackEffectDsl` é o validador único. V04-04 e V04-05 consomem esse módulo sem alterar sua semântica.
- Para persistência local e round-trip de pacote, declarações guiadas ficam em `ContentPackRecord.mechanics.homebrewEffects`, uma lista opcional de objetos DSL v1. `mechanics` já é um objeto JSON seguro e limitado no pacote V02. O campo legado `ContentPackRecord.effects` continua sendo a lista de operações V02 e não deve ser reinterpretado.
- V04-04 cria/edita essa lista somente por controles guiados, valida todos os itens com a DSL e preserva a edição de metadados/mecânicas existente. Não ativa ou executa efeitos. A validação ocorre também ao reabrir e antes de salvar/exportar.
- V04-05 lê apenas declarações novamente validadas. A origem para diagnóstico e stacking é o tuple `packageId + packageVersion + category + recordId + recordRevision + effectId`; resultado aleatório recebe RNG injetado. Operação sem consumidor existente bloqueia ativação. A persistência/replay é idempotente e limitada à conta ativa; não criar caminho de código arbitrário. V04-06 recebe o mesmo DSL/runtime em estado descartável e nunca grava o cenário.

### Responsabilidades exclusivas

| V04-04 — editor visual | V04-05 — integração no engine/runtime |
|---|---|
| `src/app/features/content/content-pack-library-page.*` é de propriedade exclusiva desta frente para adicionar o ponto de entrada do editor. Novos controles ficam em `src/app/features/content/effect-editor-*` e respectivos testes. | Novos módulos ficam em `src/engine/catalog/content-pack-effect-runtime.*` e `src/app/core/content/content-pack-effect-runtime.service.*`, com testes próprios. Esta frente é dona dos adapters/consumidores de engine que precisar alterar para aplicar operações existentes. |
| Harness `tools/v04-04-effect-editor-e2e.cjs`, documentação `docs/V04_04_EFFECT_EDITOR.md`, capturas `artifacts/v04-04/` e build `dist/v04-04-pages`. | Harness `tools/v04-05-effect-runtime-e2e.cjs`, documentação `docs/V04_05_EFFECT_RUNTIME.md`, capturas `artifacts/v04-05/` e build `dist/v04-05-pages`. |
| Não editar `src/engine/catalog/content-pack-effects.ts`, validadores/consumidores de runtime, persistência compartilhada nem rotas/cabeçalho já integrados. | Não editar componentes de UI, `content-pack-library-page.*`, esquema geral, DSL/validador ou o serviço genérico de pacotes. |

Na etapa de preparação, a relação acima definiu o contrato de trabalho sem implementar V04-04 ou V04-05. As entregas e ajustes integrados estão descritos em [V04_INTEGRATION.md](V04_INTEGRATION.md).
