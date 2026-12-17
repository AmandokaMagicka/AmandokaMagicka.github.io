# V04-05 — Runtime de efeitos Homebrew

**Estado:** implementação integrada localmente em 16/12/2026. O worktree original `D:\Dev\amanda\AmandokaMagicka-v04-05` foi preservado; sem commit, push ou publicação.

## Arquitetura

As declarações continuam no contrato V04-03 `ContentPackEffectDsl` v1, em `ContentPackRecord.mechanics.homebrewEffects`. A lista V0.2 `ContentPackRecord.effects` não é interpretada pelo runtime Homebrew.

```mermaid
flowchart LR
  A[Pacote disponível e release ativa] --> B[Vínculo exato de personagem ou campanha]
  B --> C[Registro e revisão fixados]
  C --> D[Validador DSL V04-03]
  D --> E[Adaptador fechado de capacidades V04-05]
  E -->|modifier test-roll| F[Motor puro d20]
  F --> G[Motor de ficha ou runtime da aventura]
  E --> H[Diagnósticos por efeito]
  G --> I[Sidecar account-scoped com replay]
```

`ContentPackEffectRuntimeService` relê o inventário account-scoped de `LocalContentPackService`, registra as releases disponíveis no conjunto ativo e resolve o vínculo V0.2 do proprietário antes de enumerar ou executar qualquer declaração. Só considera registros em `binding.records`, com pacote e revisão exatos presentes no vínculo e com a mesma release no conjunto ativo. O pacote, o registro e a DSL são revalidados na leitura. Um efeito salvo no sidecar que não corresponda mais à origem ativa bloqueia a rolagem; nenhuma versão substituta é inferida.

O adaptador puro em `src/engine/catalog/content-pack-effect-runtime.ts` mantém aplicações imutáveis com origem `packageId + packageVersion + category + recordId + recordRevision + effectId`. Os motores existentes consomem o resultado: `buildCharacterSheetCheckRequest` e `resolveD20Test` para a ficha; `resolveRuntimeCheck` e `resolveRuntimeRest` para uma campanha. A aplicação não escreve em `CharacterRecord` nem muda o schema/save v1.

O estado fica em uma chave separada por conta e proprietário, `amandoka-magicka.content-pack-effect-runtime.<accountScope>.<kind>.<ownerId>`, envelope LocalStorage v1 com payload próprio versionado. Comandos e resultados de d20 ficam no sidecar para que recarga e repetição do mesmo `commandId` reapresentem o resultado já calculado. O limite é 256 efeitos ativos e 1.024 comandos por proprietário; atingido o limite, novas gravações são bloqueadas sem apagar o histórico.

`mechanicallyExecutable` permanece **false** nos snapshots globais do resolver, conjunto ativo e vínculos. A capacidade é reportada somente por efeito, após validar a DSL, a origem, o vínculo, a release ativa, o contexto e cada operação declarada.

## Matriz de capacidades

| Parte da declaração | Executável na V04-05 | Bloqueio explicável |
|---|---|---|
| Gatilho `passive` ou `d20-test` | Sim, durante testes d20 da própria criatura | Outros gatilhos ainda não possuem dispatcher Homebrew ligado. |
| Alvo `self` | Sim | `chosen-creature` e `attacked-creature` não têm seleção/alvo comum no consumidor da ficha. |
| Operação `modifier` com alvo `test-roll` | Sim, pelo mecanismo de modificadores circunstanciais de `resolveD20Test` | Modificadores de atributo, CA, PV máximo e deslocamento não estão ligados ao cálculo Homebrew. |
| `proficiency`, `test`, `damage`, `healing`, `resource`, `recovery`, `condition`, `requirement`, `choice`, `progression`, `action` | Não | Continuam dados tipados válidos da DSL, mas falta adaptador genérico seguro para os consumidores, contexto, aplicação ou replay correspondentes. |
| Pré-condições `has-condition`, `level-at-least`, `ability-score-at-least`, `resource-at-least` | Sim na ficha quando os valores existem no `CharacterRecord` | A sessão de aventura expõe atualmente condições do ator; as outras formas de snapshot são bloqueadas para campanha. Valor necessário ausente impede aquele efeito de contribuir para o teste. |
| Pré-condição `test-outcome` | Não | Depende do resultado do mesmo teste que o modificador alteraria; V04-05 bloqueia essa ordem circular. |
| Duração | `instant` consome no primeiro teste elegível; `turns`, `minutes`, `hours` usam relógio explícito; `until-rest` expira após descanso concluído; `indefinite` requer remoção explícita | Não se usa relógio de parede. Para personagem, o consumidor fornece o relógio; em aventura, turnos e minutos vêm do runtime existente. |
| Custo | `free`, sem recurso | Custos de ação e recursos bloqueiam ativação; o teste d20 atual não consome esses custos. |
| Acumulação | `replace`, `refresh` e `independent` respeitam origem e `maxStacks`; `refresh` preserva a identidade da aplicação e reinicia a duração | `highest` fica bloqueado porque DSL V1 não define grupo de comparação entre origens distintas. Duas declarações diferentes com a mesma origem versionada também são bloqueadas como conflito de origem. |
| Referências, conflitos e versões | Resolver V0.2 valida dependências, referências e conflitos; a execução exige pin exato e pacote ativo | Referência ausente/ambígua, release inativa ou vínculo bloqueado impede execução e preserva os pins. |

As três operações que alteram a execução (`applyEffect`, `removeEffect`, relógio/descanso) e a resolução d20 são comandos idempotentes. RNG é sempre argumento explícito nas rolagens; o runtime não chama `Math.random` por conta própria.

## Efeito demonstrado

Os testes de integração criam um registro Homebrew autorizado e fixado na personagem/campanha com `Mão firme`: `passive`, alvo `self`, operação `modifier/test-roll +5`, duração `indefinite`, custo livre e stacking `replace`. Um teste de Força com d20 fixado em 17 passa de total **17** para **22** contra CD 20. A saída do motor contém a origem “Mão firme: steady-hand”.

A aplicação, a rolagem e o resultado ficam no sidecar. Um novo serviço lê esse estado após reconstrução, a repetição do mesmo `commandId` devolve o resultado 22 e mantém uma única aplicação. O caminho de aventura acrescenta um único evento `test-resolved` ao estado retornado pelo motor; descanso curto concluído expira uma declaração `until-rest: short` e a repetição do comando não duplica evento nem expiração.

## Compatibilidade e segurança

- Na entrega isolada da V04-05, não houve alteração de `content-pack-effects.ts`, validador, schema geral do pacote, editor visual ou dependências compartilhadas. O runtime lê e revalida `mechanics.homebrewEffects`; sua integração posterior com o editor e simulador está documentada em [V04_INTEGRATION.md](V04_INTEGRATION.md) e [V04_06_EFFECT_SIMULATOR.md](V04_06_EFFECT_SIMULATOR.md).
- Não há `eval`, código de pacote, loops declarativos, rede ou carregamento externo. A execução é um dispatcher fechado para um único alvo/operação.
- Pacotes e pins permanecem no isolamento local existente por conta. O estado Homebrew é outro sidecar por conta, personagem/campanha e versão de schema; envelope inválido/futuro e bytes originais são preservados e bloqueiam escrita.
- `CharacterRecord`, saves/campanhas v1, armazenamento de personagem, lista de `effects` V0.2 e os 872 registros SRD não são migrados nem alterados por essa implementação.
- O serviço fornece APIs de engine/runtime; não adiciona controles de ativação na ficha nem na aventura. A edição visual permanece responsabilidade da V04-04.

## Testes e limitações

`content-pack-effect-runtime.spec.ts` e `content-pack-effect-runtime.service.spec.ts` cobrem mudança do resultado d20, origem, RNG/replay, recarga do sidecar, aplicação, remoção, expiração por turno/minuto/hora/descanso, stacking, pré-condições, custos incompatíveis, alvos/operadores bloqueados, referência/revisão inválida, conflito de pacote, seleção ativa, conflito de versão da origem, isolamento por conta, sidecar inválido preservado e compatibilidade do campo legado V0.2.

A cobertura mecânica de pacote v1 termina no modificador de teste. Gatilhos de ataque, dano, descanso (como operações), turno e condição aplicada; mudança direta de atributos, CA/PV, proficiências, dano/cura, condições, recursos, progressão, escolhas e ações continuam bloqueados. O serviço de aventura retorna o runtime puro atualizado para ser persistido pelo fluxo existente da sessão; não altera o contrato de campanha v1.

## Integração e validação final

A execução isolada da V04-05 reportou **963 testes**, sobre a baseline compartilhada de 943. A suíte da integração V04-04/V04-05 passou em **992 testes/113 arquivos**. Após V04-06 e a correção do editor de alvo de modificador, a suíte atual passou em **1.004 testes/115 arquivos**. O build Pages final passou. Os E2E do editor e simulador passaram sem violações Axe ou erros do navegador; a demonstração segura de resultado equivalente e ausência de alterações em conta, pacote e dados de jogo está em [V04_06_EFFECT_SIMULATOR.md](V04_06_EFFECT_SIMULATOR.md).

O critério V04-06 está atendido: o simulador reutiliza o mesmo dispatcher e a resolução d20, executa sobre fixture descartável, mostra origem/pré-condições/modificadores/custo/duração/acumulação e resultado anterior/posterior. Testes fixam entradas e RNG e comparam com execução mecânica equivalente. Não foi ampliada a matriz de capacidades nem foi adicionada gravação de simulação.
