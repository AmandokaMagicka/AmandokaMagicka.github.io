# V04-06 — Simulador seguro de efeitos Homebrew

**Estado:** implementado e integrado localmente em 16/12/2026. Sem commit, push ou publicação. A decisão de compartilhamento V04-07 e a homologação humana V03-06 continuam pendentes.

## Resultado

O editor visual de efeitos inclui uma prévia isolada. O jogador seleciona uma declaração salva em `mechanics.homebrewEffects`, configura um cenário de teste e compara os valores antes e depois, com explicação das pré-condições, modificadores e origem, custos, duração, expiração e acumulação.

A prévia separa três estados: DSL inválida, DSL estruturalmente válida mas bloqueada pela capacidade atual, e simulação executável. Ser estruturalmente válida não implica que o efeito funcione no jogo. O simulador apresenta os diagnósticos do runtime para cada bloqueio.

## Arquitetura e isolamento

`src/engine/catalog/content-pack-effect-simulator.ts` cria somente estado descartável. A função chama o validador DSL v1, a avaliação de capacidade da V04-05, `createContentPackEffectRuntimeState`, `activateContentPackEffect` e `resolveContentPackEffectD20Test`. Não há segundo interpretador, acesso a serviços Angular, LocalStorage ou APIs de personagem/campanha. Não se executa código do pacote.

Cada cenário usa o ator fixo `fixture-creature`, snapshot independente com seis atributos, nível, condições e recursos, relógios explícitos e IDs de comando/aplicação previsíveis. O resultado expõe a resolução sem efeito e com efeito, os modificadores com proveniência e as aplicações que expiram ou são consumidas. A face do d20 é fornecida como entrada e convertida em RNG injetado; não se usa aleatoriedade de sistema para a simulação.

O componente `EffectSimulatorComponent` recebe apenas o rascunho do pacote do editor. Ele não chama `ContentPackEffectRuntimeService`, não ativa pacotes e não persiste cenário ou resultado. A gravação observada no E2E é a gravação explícita do pacote antes de iniciar a simulação; as simulações seguintes não alteram conta, pacote ou dados de jogo.

## Entradas e apresentação

O modo padrão mostra os controles essenciais de teste: tipo, atributo, valor, CD, d20, condições e recursos exigidos pela declaração. O modo avançado acrescenta valores de atributos no snapshot, nível, número de aplicações e relógios de turno/minuto. Os controles refletem os dados requeridos pelo efeito e não se vinculam a personagens existentes.

A saída mostra totais anteriores e posteriores contra a mesma CD, resultado do teste, valor do d20, pré-condições atendidas/não atendidas, cada modificador e sua origem, custo declarado, duração/expirações, quantidade aplicada e limite/política de acumulação. Custos e operações sem consumidor são apresentados como bloqueados, sem serem simulados parcialmente.

A interface usa a identidade roxa e dourada Arcano Onírico e componentes compartilhados, com modos padrão/avançado, foco visível, layout adaptável e `prefers-reduced-motion`. Os controles têm alvos de toque de pelo menos 44 px. Nenhuma dependência foi adicionada.

## Demonstração de equivalência e persistência

O E2E Chromium cria o pacote e o efeito pela interface: teste `d20-test`, modificador `test-roll +5`, quatro pré-condições (nível 3, Força 12, condição `blinded` e recurso `focus` 1), duração de dois turnos, custo livre e acúmulo independente limitado a dois. O fixture usa d20 17, Força 12, nível 3, as quatro pré-condições atendidas e duas aplicações. O resultado é **18 antes** e **28 depois**, contra CD 15, com duas origens `Mão firme: maos-firmes`.

Uma repetição com entradas equivalentes reproduz exatamente o resultado. Mudar o d20 para 12 produz **23 depois**. O teste unitário compara a resolução do simulador à resolução do motor/runtime V04-05 com o mesmo efeito, snapshot, IDs de comando/aplicação e RNG controlado.

Após salvar o pacote, o E2E compara os dados de conta, pacote e jogo no armazenamento local antes e depois da simulação, repetição, troca do d20 e auditoria visual; todos permanecem iguais. A comparação exclui as chaves `amandoka-magicka.time-tracking*`, atualizadas pelo contador automático de atividade da aplicação enquanto o navegador está aberto. Isso não altera o resultado da comparação de personagens, campanhas, recursos, inventários, saves ou pacotes.

## Validação

- Testes do motor do simulador: **7**; componente visual: **4**; regressão do editor ao trocar um modificador de atributo para rolagem de teste: **1**.
- Suíte completa final: **1.004 testes em 115 arquivos**, aprovada. A integração anterior de V04-04/V04-05 tinha 992 testes/113 arquivos; a baseline compartilhada de 943 testes foi comparada e preservada.
- Build Pages: `npm.cmd run build:pages -- --output-path dist/v04-final-pages`, aprovado; bundle inicial bruto de 569,09 kB.
- UTF-8 estrito: **546 arquivos textuais verificados, zero inválidos**; `git diff --check` terminou com código 0 e sem erros de whitespace (avisos Git de conversão LF/CRLF em arquivos locais modificados).
- E2E V04-06: equivalência, determinismo, persistência de dados de jogo, teclado (foco de 3 px), modo avançado, movimento reduzido e erros de navegador passaram. Quatro estados Axe não tiveram violações. O editor sem resultados não teve overflow em 1440, 768, 390 e 320 px; o estado móvel com resultados não teve overflow em 390 px.
- E2E V04-04 reexecutado após integrar o simulador: cinco estados Axe sem violações; formulários e lista sem overflow em 1440, 768, 390 e 320 px; round-trip da DSL, teclado, movimento reduzido e erros de navegador passaram.
- Capturas e relatórios: `artifacts/v04-06/report.json`, `effect-simulator-desktop.png`, `effect-simulator-mobile-reduced-motion.png`; editor em `artifacts/v04-04/`.

## Limites

O simulador cobre somente as capacidades já aprovadas pela V04-05: efeitos com origem autorizada/exata, gatilho `passive` ou `d20-test`, alvo `self`, modificador `test-roll`, custo sem consumo e contexto suportado pelo snapshot/runtime d20. Custos de ação/recursos, alvos externos, operações sem consumidor e pré-condição circular `test-outcome` permanecem bloqueados. A entrada de recurso representa uma pré-condição; não é consumo de recurso.

A prévia não modifica personagens, campanhas, recursos, inventários, saves ou pacote ativo; também não ativa pacotes. Ela demonstra o mesmo resultado mecânico para entradas equivalentes, mas não grava o estado simulado. Expansão das capacidades da DSL permanece fora desta entrega e não antecipa V0.5. O SRD permanece somente leitura com os 872 registros oficiais.
