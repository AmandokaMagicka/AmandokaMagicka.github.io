# V04-03 — Schema e validador da DSL de efeitos

**Estado:** implementação local no worktree `codex/v04-03`. Sem commit, push ou publicação.

## Contrato versionado

O módulo `src/engine/catalog/content-pack-effects.ts` define o formato `amandoka-magicka.effect-dsl`, versão `1`. A declaração é um objeto JSON fechado com `id`, `trigger`, `target`, `preconditions`, `operations`, `duration`, `cost` e `stacking`. Campos ausentes, desconhecidos, enumerações fora do contrato e combinações incoerentes são rejeitados com diagnósticos em português (`code`, `path`, `message`).

| Campo | Valores fechados e semântica |
|---|---|
| Gatilho | `passive`, `d20-test`, `attack`, `damage`, `short-rest`, `long-rest`, `turn-start`, `turn-end`, `condition-applied`. A matriz gatilho/operação impede combinações sem sentido para o domínio declarado. |
| Alvo | `self`, `chosen-creature`, `attacked-creature`. Alvos embutidos em operações V0.2 precisam corresponder ao alvo do efeito. `attacked-creature` só cabe em gatilhos `attack` e `damage`. |
| Pré-condições | Lista AND de até 8 nós rasos: `has-condition`, `level-at-least`, `ability-score-at-least`, `resource-at-least` ou `test-outcome`. A última exige `d20-test`. Não há expressões livres, operadores recursivos ou referências a código. |
| Operações | De 1 a 8 operações do union V0.2: `modifier`, `proficiency`, `test`, `damage`, `healing`, `resource`, `recovery`, `condition`, `requirement`, `choice`, `progression`, `action`. O schema V0.2 é reutilizado como fonte única para forma, enumerações e limites de cada operação. |
| Duração | `instant`, `indefinite`, `turns`, `minutes`, `hours` ou `until-rest` (`short`/`long`). Valores temporais são inteiros positivos até 10.000. A duração de uma condição declarada continua dentro do contrato V0.2 da operação `condition`. |
| Custo | Ação `free`, `action`, `bonus-action` ou `reaction`, mais até 8 custos de recursos únicos, de 1 a 100 unidades cada. Efeitos `passive` não cobram ação nem recursos. |
| Acumulação | `replace`, `refresh`, `independent` ou `highest`. `maxStacks` vai de 1 a 10; somente `independent` aceita mais de 1. `highest` exige que todas as operações sejam `modifier`. |

As operações permitidas por gatilho são fechadas no validador:

| Gatilho | Operações declarativas aceitas |
|---|---|
| `passive` | `modifier`, `proficiency`, `requirement`, `choice`, `progression`, `resource`, `action` |
| `d20-test` | `modifier`, `proficiency`, `test`, `requirement`, `action` |
| `attack` | `modifier`, `test`, `damage`, `condition`, `action` |
| `damage` | `modifier`, `damage`, `healing`, `condition` |
| `short-rest`, `long-rest` | `modifier`, `resource`, `recovery`, `healing`, `condition` |
| `turn-start`, `turn-end` | `modifier`, `resource`, `recovery`, `condition`, `action` |
| `condition-applied` | `modifier`, `condition`, `action` |

O union de operações corresponde aos contratos descritos em [V02_PACKAGE_SCHEMA.md](V02_PACKAGE_SCHEMA.md). Esses nós continuam sendo declarações inertes: `test`, `damage`, `condition`, `progression` e outros não passam a executar pela validação V04-03. Há motores tipados para d20, pontos de vida, descanso/recursos, condições e proficiências em domínios específicos, mas não há consumidor genérico de efeitos Homebrew. Em particular, ações, escolhas e progressão não são criadas por uma declaração de pacote.

Referências qualificadas presentes nas operações são apenas dados de catálogo. A DSL não procura, baixa nem abre pacote/arquivo; verificação de dependências e endereços exatos continua no validador V0.2 e exige contexto explícito.

| Operação | Capacidade existente relacionada | Disponibilidade Homebrew nesta etapa |
|---|---|---|
| `modifier` | Modificadores tipados aparecem em atributos, testes d20, CA/PV e velocidade. | Sem adaptador genérico para aplicar campos de pacote. |
| `proficiency` | Motor de testes consulta concessões tipadas de perícia, ferramenta e resistência. | Sem concessão de proficiência proveniente de pacote. |
| `test` | Motor d20 resolve teste, dificuldade e fontes de modificador. | Não dispara teste por efeito de pacote. |
| `damage`, `healing` | Motor de pontos de vida aplica dano e cura tipados; testes/dados recebem RNG. | Não altera personagem via pacote. |
| `resource`, `recovery` | Motor de descanso mantém recursos recuperáveis e fontes. | Não registra nem recupera recurso Homebrew por pacote. |
| `condition` | Motor de condições valida/aplica IDs e durações conhecidas. | Não aplica efeito de pacote; IDs personalizados continuam fora do enum. |
| `requirement`, `choice` | Há validações e escolhas em fluxos específicos de criação/progressão. | Sem avaliação ou formulário genérico de pacote. |
| `progression` | Motores atuais resolvem partes da progressão oficial. | Não concede nível ou característica de pacote. |
| `action` | Runtime tem economia de ação e ações já reconhecidas. | Não registra nova ação de combate por declaração. |

## Segurança, limites e determinismo

`validateContentPackEffectDsl` aceita somente dados JSON simples. Rejeita propriedades extras, acessores/getters, ciclos, protótipos não simples, `Symbol`, funções, chaves reservadas (`__proto__`, `prototype`, `constructor`) e campos de código/script. Não interpreta texto nem procura, carrega ou chama conteúdo externo. O formato não contém branches genéricos, loops, scripts, URLs executáveis ou dispatch por nome livre.

| Limite DSL v1 | Valor |
|---|---:|
| JSON serializado | 16 KiB |
| Nós / profundidade | 512 / 8 |
| Operações por efeito | 8 |
| Pré-condições por efeito | 8 |
| Custos de recurso | 8 |
| Acúmulos independentes | 10 |
| Identificadores locais | Até 64 caracteres ASCII minúsculos |

Os diagnósticos permanecem ordenados pela travessia de entrada e são deduplicados por código/caminho/mensagem. `evaluateEffectPreconditions` avalia apenas os predicados fechados sobre um snapshot recebido; não altera o snapshot nem aplica operações. Com snapshot igual, o resultado e os diagnósticos são iguais.

Validação e avaliação de pré-condições não geram aleatoriedade. `effectRequiresInjectedRandomSource` identifica operações `test`, `damage` e `healing`, cujas rolagens futuras devem receber uma fonte aleatória explicitamente injetada pela integração. V04-03 não chama `Math.random`, não rola dados e não implementa intérprete de operações.

## Fixtures e verificações

Os fixtures ficam em `src/engine/catalog/fixtures/effects/{valid,invalid,malicious}`. Eles cobrem declarações válidas, gatilho desconhecido, alvo conflitante, excesso de operações, código JavaScript, campos de script e referência externa. `content-pack-effects.spec.ts` acrescenta avaliação repetível sem mutação, exigência de aleatoriedade explícita, rejeição de ciclos/acessores/Proxy/limites e 400 mutações fuzz determinísticas, sem dependência nova.

Validação executada: `npm.cmd test -- --watch=false` aprovou **103 arquivos e 924 testes**; `npm.cmd run build:pages -- --output-path dist/v04-03-pages` passou; `git diff --check` terminou com código zero. O Git imprimiu avisos de normalização LF/CRLF para arquivos rastreados que já estavam alterados no worktree; os arquivos novos V04-03 passaram checagem de whitespace e leitura UTF-8 estrita.

## Limites e integração posterior

O contrato DSL é deliberadamente um módulo separado do schema geral de pacotes V0.2. A V04-01 continua persistindo/exportando a forma V0.2 e não ativa efeitos; a V04-02 mantém a autoria de registros tipados. Nenhum schema geral, editor ou serviço compartilhado foi alterado nesta frente.

A V04-04 pode usar o JSON Schema e `validateContentPackEffectDsl` para compor e validar a interface guiada. A integração da V04-05 deve mapear gatilhos e operações exclusivamente para consumidores tipados existentes, rejeitar operações sem consumidor, injetar RNG para rolagens e definir como custo, duração, fonte, acumulação, persistência e replay entram em transições reais. Até essa integração, validade estrutural/semântica **não** significa executabilidade mecânica.
