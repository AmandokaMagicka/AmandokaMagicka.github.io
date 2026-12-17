# Integração das entregas paralelas V0.4

**Estado atual (16/12/2026):** V04-04, V04-05 e V04-06 integradas e validadas localmente. Suíte completa: **1.004 testes/115 arquivos**. Sem commit, push ou publicação. Abaixo ficam os resultados das duas fases e, depois, o registro histórico da baseline anterior.

## Fase 1 — integração V04-04 e V04-05

As duas worktrees-fonte partiram do `HEAD 2820af61f184d5b781725d96d825faffd2340a02`, igual ao ponto de referência compartilhado. A comparação foi feita contra o conteúdo real da pasta principal, que já tinha modificações e arquivos locais fora do `HEAD`; presença e hashes foram comparados antes de copiar. Foram integrados os **10 arquivos com diferenças de conteúdo** de `AmandokaMagicka-v04-04` e os **6 arquivos com diferenças** de `AmandokaMagicka-v04-05`. Os worktrees originais foram preservados.

O contrato consolidado mantém `ContentPackEffectDsl` v1 em `record.mechanics.homebrewEffects`. `record.effects` e o campo legado `behavior` mantêm o significado V02. O runtime revalida a DSL e só consome uma declaração ligada a release ativa e pins exatos de pacote, registro e revisão. A capacidade continua por efeito; os snapshots globais permanecem `mechanicallyExecutable: false`. Nenhum pacote é ativado automaticamente. Só executam as combinações fechadas com consumidor validado na V04-05: gatilho `passive`/`d20-test`, alvo `self`, modificador `test-roll`, custo sem consumo e pré-condições disponíveis ao snapshot d20. Outras operações, custos ou alvos permanecem bloqueados com diagnóstico.

A entrega V04-04 reportou **972 testes** e a V04-05 reportou **963**, ambas sobre a baseline compartilhada de **943**. Após integrar os dois deltas, a suíte real combinada passou em **992 testes/113 arquivos** (29 testes adicionados pelo editor e 20 pelo runtime). O build Pages da fase passou. O E2E V04-04 foi reexecutado sobre a integração: cinco estados Axe, inclusive a página completa, sem violações; round-trip, teclado, movimento reduzido e viewports 1440/768/390/320 px passaram.

O E2E integrado encontrou os três alvos `target-size` pequenos do editor de registros V04-02. A correção deixa os botões de ação com 44 px de altura, espaçamento e `scroll-margin`; a varredura completa passou sem violações. Não foram adicionadas dependências nem alterados os 872 registros SRD, personagens, campanhas ou schemas/saves existentes.

## Fase 2 — V04-06 simulador seguro

O simulador foi integrado ao editor e reutiliza diretamente o validador, o avaliador de capacidade, o estado descartável e o resolvedor d20 do runtime V04-05. Fixtures, relógios, IDs de aplicação/comando e face d20 são controlados. A interface mostra resultado anterior/posterior e proveniência, pré-condições, custo, duração, expiração e acumulação. DSL válida sem suporte mecânico aparece como bloqueada. Não há interpretador paralelo, execução de código, ativação de pacote ou chamada a serviços de personagem/campanha.

O aceite compara, em teste unitário, a saída simulada com o mesmo caminho do runtime real sob o mesmo snapshot, comandos e RNG. No E2E, a interface cria `Mão firme` com modificador `test-roll +5`, quatro pré-condições atendidas, duas aplicações independentes e d20 17: **18 antes e 28 depois**, contra CD 15. Repetir as mesmas entradas dá o mesmo resultado; d20 12 produz **23**. A comparação do armazenamento local confirmou conta, pacote e dados de jogo inalterados antes/depois. Ela exclui apenas `amandoka-magicka.time-tracking*`, que é atualizado pelo contador normal de atividade enquanto o navegador permanece aberto.

A suíte final passou em **1.004 testes/115 arquivos** (12 testes além da integração V04-04/05: sete do motor simulador, quatro do componente e uma regressão do editor). O build Pages final passou com bundle inicial bruto de 569,09 kB. Os E2E V04-04 e V04-06 passaram sem erros do navegador; os estados Axe auditados ficaram sem violações, o teclado expôs foco de 3 px, `prefers-reduced-motion` foi respeitado e o layout não teve overflow nas larguras cobertas até 320 px para o editor e 390 px para os resultados do simulador. Capturas e relatórios estão em `artifacts/v04-04/` e `artifacts/v04-06/`.

UTF-8 estrito: **546 arquivos textuais verificados, zero inválidos**. `git diff --check` terminou com código 0 e sem erros de whitespace; Git mostrou apenas avisos de conversão LF/CRLF em arquivos locais já modificados.

## Situação e próximos passos

O catálogo oficial SRD segue somente leitura com **872 registros**; personagens, campanhas, recursos, inventários e saves existentes não foram migrados ou alterados por esta tarefa. Não houve novas dependências, commit, push ou publicação. A homologação humana V03-06 e a decisão de compartilhamento V04-07 permanecem pendentes. A próxima tarefa oficial autônoma é **V04-08 — Importação/exportação de pacote local**.

## Registro histórico da baseline anterior

### Inspeção da baseline e das origens

A comparação partiu do `HEAD 2820af61f184d5b781725d96d825faffd2340a02` e do conteúdo real do diretório principal, incluindo 81 arquivos rastreados modificados e 233 arquivos não rastreados antes da integração. Cada worktree de origem também estava nesse HEAD e continha a baseline local compartilhada descrita em [V04_PARALLEL_EXECUTION_PLAN.md](V04_PARALLEL_EXECUTION_PLAN.md). Foram comparados status, presença e hashes dos arquivos em relação ao diretório principal; a revisão não se limitou ao diff do HEAD.

| Origem | Caminhos locais modificados/não rastreados | Diferenças de conteúdo em relação à baseline principal | Removidos |
|---|---:|---:|---:|
| `AmandokaMagicka-v04-02` | 334 | 25 | 0 |
| `AmandokaMagicka-v04-03` | 332 | 23 | 0 |
| `AmandokaMagicka-v04-07` | 328 | 35 | 0 |

Os deltas incluem arquivos compartilhados V04-01 e alterações centrais; não são contagens exclusivas somáveis. Os três worktrees originais foram mantidos intactos como referência.

### Conteúdo integrado

- **Baseline preservada:** alterações locais V02/V03, documentação e launcher atuais da V03-06, preparação técnica da V03-06, e V04-01. A homologação humana V03-06 continua pendente.
- **V04-01/V04-02:** serviço e biblioteca comum de pacotes, editor de registros tipados, formulários recursivos de `mechanics`, seletor de referências qualificadas, bloqueio de exclusão referenciada e importação/exportação de registros. Releases e bibliotecas permanecem locais por conta; referências mantêm pacote, categoria e revisão exatos; o SRD continua somente leitura.
- **V04-03:** DSL v1 em `src/engine/catalog/content-pack-effects.ts`, schema JSON, validador fechado, avaliação pura de pré-condições, limites, fuzz determinístico e fixtures válidas, inválidas e maliciosas. O módulo não executa operações.
- **V04-07:** autoria local de aventuras e mapas, associações de cenas e diálogos/objetivos tipados, validação de referências, importação como cópia com remapeamento de IDs e sessão local de teste. Essa sessão é uma prévia narrativa/de tabuleiro, sem save de campanha ou transição mecânica.
- **Evidências preservadas:** capturas e relatórios V04-01, V04-02 e V04-07 estão em `artifacts/v04-01/`, `artifacts/v04-02/` e `artifacts/v04-07/`.

### Conflitos e decisões de integração

- `src/app/app.routes.ts` combina a rota `/pacotes` da biblioteca com `/aventuras/:id/testar`. `src/app/app.html` mantém o link de Pacotes Homebrew e a navegação existente de aventuras/mapas.
- `src/app/features/content/content-pack-library-page.*` usa a versão V04-02, que estende o editor V04-01 com registros; as versões base de V04-03/V04-07 não a substituem.
- `src/app/core/content/local-content-pack.service.ts` permanece como serviço compartilhado V04-01. V04-02 o reutiliza sem duplicar a persistência ou alterar seu schema.
- V04-02 não alterou `src/engine/catalog/content-pack-schema.ts`; V04-03 manteve sua DSL separada do schema geral V02. O campo legado `ContentPackRecord.effects` continua sendo a lista V02 de operações.
- A cópia principal já continha arquivos iniciais de autoria de aventuras. As versões V04-07 foram mescladas nesses caminhos, incluindo validação fechada de mapas/aventuras, referência de NPC, importação, serviço, interface e E2E; nenhum duplicado foi criado.
- `docs/ROADMAP.md`, `docs/ARCHITECTURE.md` e `docs/POST_MVP_ROADMAP.md` tinham resumos divergentes por worktree. A atualização integrada combina V04-02, V04-03 e V04-07 e preserva explicitamente o estado pendente da V03-06 e a política de compartilhamento da V04-07.
- V04-07 acrescenta o script E2E de autoria. Nenhuma dependência foi adicionada; `package-lock.json` não recebeu mudança desta integração.

### Validação integrada

- `npm.cmd test -- --watch=false`: **108 arquivos, 943 testes aprovados**.
- V04-02 focado: **4 arquivos, 14 testes**. V04-03 focado: **1 arquivo, 7 testes**. V04-07 focado: **3 arquivos, 16 testes**.
- Proteção SRD, isolamento da biblioteca, pins de personagem/campanha e referências V02: **2 arquivos, 19 testes** focados. O E2E V04-02 também concluiu criação, persistência, reabertura, importação/exportação e remapeamento de referências.
- `node tools/v04-01-content-pack-e2e.cjs`: passou em 1440/768/390/320 px; os 3 estados Axe auditados não tiveram violações.
- `node tools/v04-02-content-records-e2e.cjs`: passou em 1440/768/390/320 px; os 5 estados Axe auditados não tiveram violações nem erros de navegador.
- `node tools/authoring-workspace-e2e.cjs`: passou em 390/768/1440 px, com importação/exportação, sessão de teste e referências de NPC remapeadas; estados Axe auditados sem violações e nenhum erro de navegador.
- `node tools/f00-responsive-e2e.cjs --matrix`: fluxos de personagem e campanha passaram em 320/390/768/1024/1440 px, cobrindo criação, edição, equipamento, exploração, combate, persistência/retomada, recompensa e conclusão. Os estados Axe executados não registraram violações e não houve overflow nos viewports.
- `node tools/v03-05-accessibility-e2e.cjs`: passou; 14 estados Axe sem violações, verificações responsivas em 320/390/768/1440 px, isolamento entre contas, teclado, zoom e movimento reduzido.
- `npm.cmd run build:pages -- --output-path dist/v04-integrated-pages`: passou. Bundle inicial: 569,09 kB bruto; transferência estimada: 133,94 kB.
UTF-8 estrito: **4.914 arquivos textuais verificados, zero inválidos**. git diff --check: código 0. Varredura adicional de espaços finais em 269 arquivos textuais modificados ou não rastreados: removida a linha vazia com espaços em src/app/features/adventure/adventure-library-page.html; permanece um espaço final preexistente em docs/ARTISTIC_IDENTITY_ARCANO_ONIRICO.md, preservado fora do escopo.

### Limites preservados na baseline de 943 testes

A validação estrutural da DSL nessa baseline não executava nem ativava efeitos; a integração descrita na Fase 1 acrescenta somente os consumidores limitados da V04-05. A prévia da V04-07 não inicia campanha, não altera personagens e não implementa combate, magia, escolhas ou recompensas. A política de publicação/compartilhamento de aventuras continua pendente de decisão expressa da Criadora. Nenhuma homologação humana da V03-06 é declarada concluída.

### Registro histórico — preparação dos worktrees V04-04 e V04-05

| Branch | Diretório | Responsabilidade |
|---|---|---|
| `codex/v04-04` | `D:\Dev\amanda\AmandokaMagicka-v04-04` | Editor visual guiado de efeitos reutilizáveis. |
| `codex/v04-05` | `D:\Dev\amanda\AmandokaMagicka-v04-05` | Integração validada dos efeitos aos consumidores existentes do engine/runtime. |

Na preparação, as duas worktrees receberam a baseline integrada, inclusive alterações locais e arquivos de projeto não rastreados, mais as evidências V04-01/02/07 e V03-05. A verificação comparou os **351 caminhos** modificados/não rastreados do diretório principal com cada worktree: zero caminhos ausentes, extras ou hashes divergentes. `node_modules` é uma junction para as dependências da pasta principal; não instalar nem atualizar dependências nesses worktrees. `.angular`, `dist` e perfis de navegador foram excluídos. A responsabilidade por arquivos e o contrato compartilhado ficam no plano paralelo. Esse registro descreve a preparação antes da execução; os worktrees foram preservados na integração atual.
