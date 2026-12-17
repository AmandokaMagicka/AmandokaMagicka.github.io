# Roadmap oficial — evolução pós-MVP

**Estado de referência:** MVP `v0.1.0-mvp` entregue em 2026-12-11; V0.2 homologada localmente em 2026-12-14 e preparada para revisão final, sem commit, tag, push ou publicação. V03-01 a V03-05 foram concluídas localmente entre 2026-12-14 e 2026-12-15. A preparação técnica/documental de V03-06 foi concluída em 2026-12-15; sua homologação humana segue pendente de decisão da Criadora. O histórico, IDs e critérios do MVP abaixo foram preservados como registro; a entrega concluída não é reaberta pelo novo planejamento.

**Atualização técnica (2026-12-16):** V04-01 a V04-06 estão implementadas e integradas localmente. A suíte completa atual tem **115 arquivos e 1.004 testes aprovados**; editor/runtime integrados partiram da baseline compartilhada de 943 testes. Nenhum commit, push ou publicação foi realizado. V03-06 continua pendente de homologação humana, e a decisão de compartilhamento V04-07 continua pendente.

## Direção de produto

Evoluir o jogo Angular/TypeScript client-side para RPG solo acessível, personalizável e expansível. D&D 2024/SRD 5.2.1 permanece selecionado, local e pronto para jogar por padrão. Configuração é opcional; criar conteúdo não exige programação. Homebrew deve gerar efeitos mecânicos reais por declarações seguras e validadas, sem scripts arbitrários. A infraestrutura servirá futuramente ao universo autoral Amandoka Magicka. Arte, compartilhamento e expansão visual não bloqueiam a funcionalidade. Permanecem: GitHub Pages, armazenamento local, identidade visual e as políticas atuais de conta/privacidade. Este plano não autoriza backend, serviços pagos, IA externa ou mudanças de segurança.

## Diagnóstico arquitetural de partida (12/12/2026, antes da V02)

Os motores de dados, regras, personagens e aventura são majoritariamente TypeScript puro; Angular apresenta e coordena. Há boa base para evoluir incrementalmente. Hoje os 15 catálogos SRD são um bundle implícito sob `public/data`, validado por manifesto v1, contagens, IDs globais e referências. Existem contratos e pré-validação de pacotes, incluindo um resolvedor puro de dependências/conflitos; ainda não há pacote SRD carregável, conjunto ativo ou instalação/persistência de conteúdo. Motores e consumidores consultam IDs diretamente, e efeitos de aventura usam allowlists fechadas. `CharacterRecord` guarda somente snapshot global de formato/origem do catálogo; o save de campanha v1 guarda a aventura/runtime e depende de cenas estáticas e criaturas permitidas na versão do app. Serviços locais têm isolamento e inspeção não destrutiva; a migração ainda é distribuída por domínio e não existe commit transacional comum de vários agregados.

Esse retrato registra o ponto de partida, não o estado atual. A implementação entregue e seus limites estão documentados em [ARCHITECTURE.md](ARCHITECTURE.md), [V02_COMPATIBILITY_BASELINE.md](V02_COMPATIBILITY_BASELINE.md) e nos contratos V02-02..09.

## Regras de execução do roadmap

- V02-01 a V02-10 estão **Concluídas localmente**; V0.2 está preparada para revisão de release. V03-01 a V03-05 estão **Concluídas localmente**; V03-06 tem preparação técnica/documental concluída e aguarda homologação humana; tarefas posteriores seguem suas dependências explícitas. A tabela abaixo registra o estado atual. Versões posteriores não começam antes dos contratos requeridos.
- **Autônoma**: pode ser especificada/implementada dentro desta direção já aprovada, sem decidir cânone, equilíbrio ou licença nova. **Decisão da Criadora**: requer escolha/aceite da Criadora antes de fechar conteúdo ou comportamento indicado; o trabalho técnico independente segue executável.
- Cada tarefa termina quando critérios listados forem atendidos, regressões focadas passarem, validações pertinentes passarem, diff for revisado e documentação do contrato/limites for atualizada. Conteúdo que exige aprovação explícita só fica concluído depois desse aceite.
- Não executar nem publicar mudanças visuais/artísticas sem aprovação visual aplicável. Não adicionar dependências, rede/backend, serviço pago, IA externa ou mudança de segurança nesta linha.
- F05-J permanece identificador histórico de homologação artística adiada. Seu trabalho visual pode ser retomado em v0.9 sob direção da Criadora; não bloqueia mecânicas.

### v0.2.0 — Fundação modular e pacotes de conteúdo

Objetivo: deixar o pacote SRD atual como conjunto padrão e criar contratos e resolução compatíveis, preservando o comportamento do MVP.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V02-01 | Congelar baseline e inventariar consumidores; sem dependência | Autônoma | Registrar IDs, categorias, APIs públicas, fluxos de criação/jogo/save e fixtures SRD atuais. Baseline comparável de comportamento e persistência; nenhuma alteração de runtime. | **Concluída localmente em 14/12/2026.** Ver [V02 compatibility baseline](V02_COMPATIBILITY_BASELINE.md): inventário dos 15 catálogos/872 registros e consumidores; fingerprints e limites de engine automatizados. |
| V02-02 | Especificar schema de pacote; V02-01 | Autônoma | Fechar envelope, versões, kind, proveniência/licença, compatibilidade, conteúdos, arquivos passivos, referências/dependências/conflitos e efeitos tipados; sem execução de código. | **Concluída localmente em 14/12/2026.** Schema JSON 2020-12, tipos inferidos e validador estrutural compartilham uma definição; fixtures válidas/inválidas. Ver [V02_PACKAGE_SCHEMA.md](V02_PACKAGE_SCHEMA.md). Sem persistência ou runtime. |
| V02-03 | Definir migração de IDs legados; V02-02 | Autônoma dentro dos namespaces adotados pela Criadora | Mapear IDs atuais a IDs qualificados sem renomear registros existentes; aliases inequívocos e política de colisão; namespaces de usuários não reivindicam namespace oficial. | **Concluída localmente em 14/12/2026.** Mapa dos 872 registros/12 relações, resolução contextual e prévia pura; sem escrita. Ver [V02_ID_MIGRATION.md](V02_ID_MIGRATION.md). |
| V02-04 | Validar pacote e caminhos locais; V02-02, V02-03 | Autônoma | Validar shape, SemVer, faixas de engine, limites de bytes/coleções, path traversal, extensões permitidas, IDs/metadados e packageIds reservados. Não carregar código. | **Concluída localmente em 14/12/2026.** Pré-validador puro, dependências/referências contextuais, aliases SRD e política de assets; sem gravação/ativação. Ver [V02_PACKAGE_VALIDATION.md](V02_PACKAGE_VALIDATION.md). |
| V02-05 | Resolver dependências e conflitos; V02-03, V02-04 | Autônoma | Fecho determinístico de versões exatas; detectar ausências, incompatibilidades, ciclos, identidades duplicadas, aliases/referências ambíguos e conflitos; bloquear sem seleção arbitrária ou override silencioso. | **Concluída localmente em 14/12/2026.** Plano puro, imutável, com ordem topológica e diagnósticos; sem instalação/ativação. Ver [V02_PACKAGE_RESOLUTION.md](V02_PACKAGE_RESOLUTION.md). |
| V02-06 | Empacotar os catálogos SRD atuais e adaptador; V02-05 | Autônoma para estrutura; nome editorial definido como D&D — SRD 5.2.1 | Carregar o mesmo conteúdo via pacote padrão local; preservar contagens, IDs por aliases e adaptadores legados. | **Concluída localmente em 14/12/2026.** Pacote nativo `1.0.0`, projeção somente leitura dos 872 registros e 12 relações. Ver [V02_SRD_PACKAGE.md](V02_SRD_PACKAGE.md). |
| V02-07 | Registrar conjunto ativo e desativação segura; V02-05, V02-06 | Autônoma | Manter D&D/SRD pré-selecionado; configurar adicionais sem UI obrigatória; não desativar dependência referenciada por sessão/saves ativos; operação falha sem perda. | **Concluída localmente em 14/12/2026.** SRD obrigatório, seleção exata persistida por conta; resolução inválida falha sem gravação parcial. Ver [V02_ACTIVE_CONTENT_SET.md](V02_ACTIVE_CONTENT_SET.md). |
| V02-08 | Pinning em personagem/campanha e compatibilidade v1; V02-06, V02-07 | Autônoma | Associar regras, pacotes e registros qualificados sem reescrever contratos legados; preservar dados incompatíveis. | **Concluída localmente em 14/12/2026.** Sidecars account-scoped versionados com pins exatos, exportação complementar e projeção SRD em memória para v1. Ver [V02_CONTENT_BINDINGS.md](V02_CONTENT_BINDINGS.md). |
| V02-09 | Migrações puras e recuperação; V02-08 | Autônoma | Adicionar registro `from -> to`, migração validada antes da escrita e journal recuperável para multi-chave; manter origem até confirmação. | **Concluída localmente em 14/12/2026.** Journal write-ahead e account-scoped, retomada/rollback, prévias e reconhecimento de mudanças em pins; lojas de personagem legadas exigem aplicação explícita. Ver [V02_MIGRATIONS_RECOVERY.md](V02_MIGRATIONS_RECOVERY.md). |
| V02-10 | Homologar pacote padrão e release; V02-01..09 | Autônoma; publicação conforme aprovação corrente | Reexecutar integridade, fluxos do MVP, build Pages e critérios de compatibilidade; atualizar documentação e preparar release. | **Concluída localmente em 14/12/2026.** Suíte (98 arquivos/889 testes), build Pages e jornadas browser aprovados; versão `0.2.0` e notas preparadas. A comparação linha a linha com o SRD não integra o fingerprint automatizado. Sem commit/tag/push/publicação. Ver [POST_MVP_ROADMAP.md](POST_MVP_ROADMAP.md) e [RELEASE_NOTES_v0.2.0.md](RELEASE_NOTES_v0.2.0.md). |

### v0.3.0 — Facilidade de acesso e experiência dos iniciantes

Objetivo: jogar D&D padrão diretamente e revelar personalização gradualmente, sem reduzir acessibilidade ou conflitar com os fluxos existentes.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V03-01 | Levantar fricções na jornada padrão; V02-10 | Autônoma | Medir passos, mensagens, saída/retorno e erros no primeiro jogo usando fluxo atual; propor simplificações sem alterar regra. | **Concluída localmente em 14/12/2026.** Fluxos simulados no Chromium, comparativo responsivo e backlog priorizado em [V03_01_JOURNEY_FRICTIONS.md](V03_01_JOURNEY_FRICTIONS.md); capturas locais em `artifacts/v03-01-*`. Sem implementação de reformulações. |
| V03-02 | Definir primeira sessão guiada; V03-01 | **Decisões criativas aprovadas em 15/12/2026; documentação autônoma** | Especificar roteiro imersivo opcional, linguagem acessível, glossário contextual, escolha de personagem e opção de pular; classificar capacidades e dependências sem alterar runtime. | **Concluída localmente em 15/12/2026.** Premissa, cenas, NPCs, decisões, textos, mecânicas, dependências, backlog e aceite em [V03_02_GUIDED_FIRST_SESSION.md](V03_02_GUIDED_FIRST_SESSION.md). Nenhuma implementação do tutorial, ficha pronta, regra ou contrato foi feita. |
| V03-03 | Melhorar escolha de modo padrão/avançado; V02-10, V03-02 | Autônoma | Recomendar modo padrão sem obrigar; explicar diferenças, persistir por conta local e permitir alternância reversível. Reutilizar os mesmos componentes e motores, sem mudar regras, resultados ou dados de personagem/campanha. | **Concluída localmente em 15/12/2026.** Seletor compartilhado no primeiro acesso e em Configurações; contas novas e existentes usam padrão sem preferência. No criador, o modo padrão prioriza orientação e expansão progressiva, enquanto o avançado abre detalhes e controles existentes e oculta introduções. E2E comparou a serialização dos rascunhos antes/depois das trocas. Suíte 98 arquivos/895 testes, build Pages, Axe sem violações e viewports 390/768/1440 px aprovados. Ver [V03_03_EXPERIENCE_MODES.md](V03_03_EXPERIENCE_MODES.md). Sem mudança mecânica, commit, push ou publicação. |
| V03-04 | Orientação contextual e estado recuperável; V03-03 | Autônoma | Explicar opções/erros, indicar próximos passos e retomar somente estados validados, sem sobrescrever dados mais recentes. | **Concluída localmente em 15/12/2026.** Componente comum com preferências por conta/tópico; orientação contextual no criador, ficha, rolagens, aventura e autoria de mapas; sidecar UI versionado para etapas/escolhas parciais do criador; saves de campanha v1 reaproveitados. Chromium confirmou dispensa/consulta por teclado, modos, reload, seleção parcial, duas contas isoladas e campanha retomada após retorno/reload. Axe sem violações; 390/768/1440 px sem overflow e movimento reduzido exercitado. Suíte e build: resultados em [V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md](V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md). Sem mudança mecânica, migração, commit, push ou publicação. |
| V03-05 | Acessibilidade da jornada inicial; V03-04 | Autônoma | Semântica, foco, contraste, teclado, leitores de tela e redução de movimento nos novos estados. | **Concluída localmente em 15/12/2026.** Perfil completo deixou de ser pré-requisito; cadastro aponta ao painel e à criação do personagem; estados vazios, modos/orientação, rótulos, foco, alvos de toque e movimento reduzido foram ajustados. Suíte: 101 arquivos/908 testes; build Pages aprovado. Chromium: 14 estados Axe sem violações, teclado, retomada/isolamento, 200% e movimento reduzido; sem overflow em 1440/768/390/320 px e 40 capturas. Retomada da campanha V03-04 passou. Ver [V03_05_INITIAL_JOURNEY_ACCESSIBILITY.md](V03_05_INITIAL_JOURNEY_ACCESSIBILITY.md). Limites de AT manual e cobertura documentados. Sem alteração de regras/contratos, commit, push ou publicação. |
| V03-06 | Validar primeira aventura com pessoas iniciantes; V03-02..05 | **Decisão da Criadora** para recrutamento/realização e aprovação de alterações de experiência | Preparar sessão local descartável, roteiro, formulário e relatório; observar primeiro acesso, modos, personagem/ficha, orientação, rolagens, exploração, combate, consequências e retomada. Não coletar dados sem autorização nem alterar a experiência sem aceite. | **Preparação técnica/documental concluída em 15/12/2026; homologação humana pendente.** Confirmado no código: O Eco Sem Nome oficial é jogável; o tutorial “A Vigília sob a Lua”, ficha pronta, descanso no tabuleiro e retentativa após derrota/fuga não estão disponíveis. E2E Chromium percorreu modos, campanha/retomada e estados de acessibilidade; não representa validação com iniciantes. O Axe identificou uma violação moderada `heading-order` na orientação da tela inicial de modo, registrada sem alteração visual. Ambiente, protocolo e verificações em [V03_06_BEGINNER_VALIDATION.md](V03_06_BEGINNER_VALIDATION.md). Nenhum participante recrutado ou dado humano coletado. |

### Registro das decisões V03-02

- A primeira sessão usa fantasia sombria com humor irônico, em fantasia medieval genérica baseada em D&D, sem cânone autoral obrigatório; ensina durante a aventura, não por manual.
- A especificação adapta editorialmente **O Eco Sem Nome — A Vigília sob a Lua** ao runtime da aventura oficial existente. A ficha é opcionalmente própria ou introdutória; o perfil completo pode ser adiado; dicas podem ser dispensadas; falhas precisam ter alternativas.
- A documentação não implementa as opções ainda ausentes. Em especial, personagem pronto, entrada guiada, dicas contextuais e retomada após derrota/fuga não podem ser anunciados como disponíveis.
- A especificação preserva SRD 5.2.1 e contratos/baseline V0.2. V03-03 a V03-05 estão concluídas; V03-06 continua pendente de decisão da Criadora. V04-01 a V04-06 estão concluídas localmente; a próxima tarefa autônoma da sequência Homebrew é V04-08, enquanto a política de compartilhamento V04-07 permanece pendente. O roteiro da primeira sessão, personagem pronto e retomada jogável após derrota/fuga não foram implementados.

Consulte [a especificação V03-02](V03_02_GUIDED_FIRST_SESSION.md) para o roteiro completo, inventário técnico e backlog.

### v0.4.0 — Editores Homebrew

Objetivo: autoria sem programação para dados, efeitos reutilizáveis e conteúdo local validado.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V04-01 | Definir editor comum de pacotes; V02-10 | Autônoma | Criar/renomear/duplicar/arquivar pacote local; validação e proveniência visíveis; edição nunca toca pacote SRD imutável. | **Concluída localmente em 15/12/2026.** Operações salvam, reabrem e exportam JSON válido sem programar. Testes e evidências: [V04_01_CONTENT_PACK_EDITOR.md](V04_01_CONTENT_PACK_EDITOR.md). |
| V04-02 | Criar editor de registros de catálogo; V04-01 | Autônoma | CRUD de campos tipados para todas as categorias do schema v1, incluindo espécies/classes/equipamentos/magias; referências por seletor e sem edição manual de JSON. | **Concluída localmente em 15/12/2026.** CRUD, importação de registros, salvar/reabrir/exportar round-trip e rejeição de referências quebradas. Suíte (106 arquivos/931 testes), E2E responsivo, axe e build Pages aprovados. Ver [V04_02_CONTENT_RECORD_EDITOR.md](V04_02_CONTENT_RECORD_EDITOR.md). |
| V04-03 | Implementar schema e validador da DSL de efeitos; V02-04, V04-01 | Autônoma | Nós fechados, capacidades limitadas, limites de execução e mensagens localizadas; proibir código, eval, loops e acesso externo. | **Concluída localmente.** DSL v1 fechada, validação estrutural e de pré-condições; ver [V04_03_EFFECT_DSL.md](V04_03_EFFECT_DSL.md). |
| V04-04 | Criar editor visual de efeitos reutilizáveis; V04-03 | Autônoma | Compor gatilho, alvo, pré-condição, operação, duração, custo e stacking em controles guiados. | **Concluída localmente em 16/12/2026.** Round-trip pela interface e DSL preservada em `mechanics.homebrewEffects`; Axe, teclado e responsividade aprovados após corrigir três alvos pequenos herdados do editor V04-02. Ver [V04_04_EFFECT_EDITOR.md](V04_04_EFFECT_EDITOR.md). |
| V04-05 | Conectar efeitos válidos ao engine/runtime; V04-03, V02-08 | Autônoma | Resolver DSL tipada para os consumidores e operações já suportadas, preservar fonte/stacking e aplicar transições pelo motor puro; sem código especial por pacote. | **Concluída localmente em 16/12/2026.** Capacidade fechada por efeito e pin; apenas combinações com consumidor validado executam. Campos legados preservados. Ver [V04_05_EFFECT_RUNTIME.md](V04_05_EFFECT_RUNTIME.md). |
| V04-06 | Simulador seguro de efeito; V04-04, V04-05 | Autônoma | Executar contra fixtures/sandbox e explicar modificadores/transições antes da aplicação real. | **Concluída localmente em 16/12/2026.** Editor simula com o mesmo runtime, fixture e d20 controlados; repetição determinística e persistência do jogo inalterada. Ver [V04_06_EFFECT_SIMULATOR.md](V04_06_EFFECT_SIMULATOR.md). |
| V04-07 | CRUD de aventuras simples; V02-10, V04-01 | **Decisão da Criadora** sobre modelo de publicação/compartilhamento; criação local prossegue | Editor local de cenas, objetos, diálogos e objetivos por schema, sem gerador de código. | Autoria local concluída; política de compartilhamento continua pendente. |
| V04-08 | Importação/exportação de pacote local; V04-02..07 | Autônoma | Validar arquivo inteiro antes de salvar; mostrar origem/licença e conflitos; rejeitar limites/código embutido. | Round-trip e recuperação de erro comprovados sem alterar conteúdo ativo. **Próxima tarefa oficial.** |
| V04-09 | Testes de edição e usabilidade; V04-01..08 | **Decisão da Criadora** para signoff editorial | Ensaiar autoria sem programação e ajustar rótulos/fluxo. | Pessoa consegue criar, validar, testar e retomar pacote seguindo a interface; aceite registrado. |

### v0.5.0 — Expansão das regras executáveis de D&D

Objetivo: executar mais regras SRD através de capacidades pequenas, auditadas e reutilizáveis. A ordem de conteúdo será definida por utilidade/dependências; nenhuma cobertura total é presumida.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V05-01 | Inventariar gaps e selecionar fatias; V02-10, V04-03 | **Decisão da Criadora** para prioridade de jogo; auditoria mecânica é autônoma | Matriz de catálogo versus consumidor, fonte SRD e risco; estimar em fatias pequenas. | Fonte primária, escopo, comportamento suportado e limites de cada fatia registrados. |
| V05-02 | Ampliar intérprete de bônus/proficiências; V05-01 | Autônoma após seleção | Executar efeitos de proficiência/atributo que caibam em motores existentes, usando DSL. | Testes de regra e personagem provam aplicação, remoção e proveniência sem duplicação. |
| V05-03 | Ampliar efeitos de equipamento; V05-01, V05-02 | Autônoma após seleção | Aplicar bônus/condições explicitamente tipados em loadout e conflito de slots. | Recalcular derivados e persistir/recarregar sem efeito duplicado. |
| V05-04 | Ampliar condições e ações; V05-01, V04-03 | Autônoma após seleção | Uma condição/ação por recorte, usando transições compartilhadas de combate/runtime. | Turnos, expiração, custo e save/resume cobertos; recorte SRD citado. |
| V05-05 | Ampliar magias selecionadas; V05-01, V04-03, V05-04 | **Decisão da Criadora** para lista priorizada; auditoria e integração autônomas após escolha | Magias escolhidas com alvo, alcance, custo, duração, concentração e consequências. | Metadados conferidos no SRD; spell casts e persistência round-trip sem consumo duplicado. |
| V05-06 | Ampliar perfis de criaturas; V05-01, V05-04 | **Decisão da Criadora** para ordem dos encontros; integração autônoma após escolha | Adaptadores auditados um perfil por vez, reutilizando motores atuais. | Stats/ações/defesas referenciadas, combate/finais e save validados; não suportado permanece indisponível. |
| V05-07 | Regras de progressão/níveis adicionais; V05-01, V05-02 | **Decisão da Criadora** para faixa de nível inicial | Choices guiadas e efeitos de classe selecionados usando DSL/motores. | Edição, avanço, reload e regressão de personagem provam recursos e escolhas preservados. |
| V05-08 | Relatório de conformidade e limites; V05-02..07 | Autônoma | Comparar campos relevantes ao SRD oficial e manter matriz executável/parcial/pendente. | Toda capacidade nova tem fonte e testes; pendentes continuam rotulados. |

### v0.6.0 — Editores de mapas, campanhas e narrativas

Objetivo: expandir autoria da v0.4 sem mudar os contratos de jogo e save sem migração.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V06-01 | Definir schemas de mapa/campanha compatíveis com pins; V02-08, V04-06 | Autônoma | IDs estáveis, grid, entidades, referências, objetivos, gates e estado inicial. | Validador rejeita coordenadas/refs/ciclos inválidos; maps legados permanecem jogáveis. |
| V06-02 | Editor visual de mapas; V06-01 | **Decisão da Criadora** para direção visual nova; funcionalidade sem nova arte é autônoma | Colocar terreno, obstáculos, tokens e objetos via grid; reusar estilo atual. | Mapa salva/abre, checa footprint/rota e permanece usável em viewport móvel. |
| V06-03 | Editor de encontros e NPCs; V06-01, V05-06 | Autônoma | Selecionar perfil suportado, posição, objetivos e diálogos por formulário. | Refs/alcance/turnos validados e encontro abre no runtime existente. |
| V06-04 | Editor de narrativa ramificada; V04-06, V06-01 | Autônoma | Nós, escolhas, condições/flags e consequências disponíveis em schemas fechados. | Grafo sem nós órfãos/ciclos proibidos e fluxo testeável sem perda de campanha. |
| V06-05 | Editor de objetivos/recompensas; V06-04, V05-02 | Autônoma | Dependências entre objetivos, pistas, recompensas suportadas e finais. | Grafo resolvível, recompensas idempotentes e estados terminais demonstrados. |
| V06-06 | Pré-visualizar e validar aventura inteira; V06-02..05 | Autônoma | Caminhos alcançáveis, referências, riscos de softlock e conteúdo ausente. | Relatório de erros/avisos e playthrough de preview reproduzível. |
| V06-07 | Migrar conteúdos existentes em pacote compatível; V06-01..06 | Autônoma | O Eco Sem Nome recebe identidade/pins de pacote sem invalidar progresso antigo. | Saves antigos abrem ou recebem mensagem preservadora; novas aventuras exportam/importam. |

### v0.7.0 — RPG solo avançado e mestre virtual

Objetivo: apoiar adjudicação solo com regras explícitas e controle da pessoa, sem serviço de IA externa.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V07-01 | Definir modelo de oráculos e incerteza; V06-06 | **Decisão da Criadora** para filosofia/tom | Contratos determinísticos e perguntas configuráveis; sem assumir um sistema de oráculo específico. | Política editorial aprovada antes de conteúdo definitivo. |
| V07-02 | Implementar oráculo local determinístico/configurável; V07-01 | Autônoma após decisão | RNG injetável, histórico de entradas/resultados e controles para substituir decisão. | Seed/entradas reproduzem o resultado; nenhum dado sai do navegador. |
| V07-03 | Ferramentas de cenas, relógios e pressão; V06-05, V07-01 | Autônoma após decisão | Estado persistente explícito que alimenta os sistemas de eventos existentes. | Checkpoint/reload e avanço de relógio previsíveis, com rollback de erro. |
| V07-04 | Assistência de mestre por regras/pacote; V05-08, V06-06, V07-02 | Autônoma | Sugerir próximos estados/complicações por tabelas locais, com explicação da fonte e aceitar/editar/ignorar. | Sugestões nunca alteram save sem comando confirmado e respeitam pacotes ativos. |
| V07-05 | Validar solo avançado e controles; V07-02..04 | **Decisão da Criadora** para critérios de experiência | Testar campanhas longas, recuperação após saída e supervisão do jogador. | Sem softlock conhecido nos cenários aceitos; revisão de acessibilidade concluída. |

### v0.8.0 — Universo autoral Amandoka Magicka

Objetivo: modelar conteúdo autoral na infraestrutura já usada por pacotes, motor e editores; SRD segue disponível como sistema separado.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V08-01 | Decidir cânone, termos e limites de publicação; V02-02, V04-01 | **Decisão da Criadora** | Identidade do ruleset/pacote, cânone, conteúdo compartilhável e proveniência. | Guia editorial aprovado e versionado. |
| V08-02 | Criar ruleset e pacotes iniciais autorais; V08-01, V04-03 | **Decisão da Criadora** para cada regra/cânone | Incluir conteúdo aprovado como dados e efeitos da DSL; sem sobrescrever SRD. | Pacote resolve sozinho ou declara dependências, valida e carrega localmente. |
| V08-03 | Adaptar personagem/conteúdo autoral; V08-02, V05-02, V05-07 | **Decisão da Criadora** para opções e regras | Identidade/espécies/classes autorais usando mesmos formulários/refs. | Criar, jogar, persistir e reabrir sem código específico por conteúdo onde DSL basta. |
| V08-04 | Aventura autoral inicial; V08-02, V06-07, V07-04 | **Decisão da Criadora** para narrativa/arte | Conteúdo curto publicável com objetivos e efeitos reais aprovados. | Aventura completa, referências resolvidas, finais, save/resume e aprovação autoral. |

### v0.9.0 — Expansão visual, compartilhamento e recursos adicionais

Objetivo: ampliar apresentação e distribuição sem tornar arte, internet ou conteúdo de terceiros requisito para jogar.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V09-01 | Retomar F05-J artístico quando orientado; F05-J preservado | **Decisão da Criadora** necessária | Aprovar/revisar bases, encaixes e arte; nenhum estudo existente é aprovado por inferência. | Homologação expressa com capturas; mudança de arte não bloqueia releases funcionais. |
| V09-02 | Ampliar catálogo visual modular; V04-01, V09-01 | **Decisão da Criadora** para direção/aceite de cada conjunto | Pacotes de artes por IDs e compatibilidade; asset ausente não quebra a ficha. | Assets aprovados, opt-in, rotas locais e fallback comprovados. |
| V09-03 | Definir compartilhamento; V02-04, V04-07, V08-01 | **Decisão da Criadora** para política/licenças e eventual serviço | Começar por exportação/importação local. Qualquer hosted/community service exige tarefa aprovada, arquitetura, política de segurança e custos separados. | Modelo local funciona offline; conteúdo identifica autoria/licença e validação. |
| V09-04 | Catálogo de pacotes e descoberta local; V09-03 | **Decisão da Criadora** antes de acesso remoto | Interface de arquivos locais; sem endpoints remotos por padrão. | Origem, versão, dependências, conflitos e licença visíveis antes de ativar. |
| V09-05 | Revisão responsiva, desempenho e acessibilidade; V09-01..04 conforme aplicado | Autônoma para testes/correções do escopo; aprovação visual quando aplicável | Medir custo de assets/pacotes e acessibilidade em fluxos novos. | Orçamentos e evidências documentados; carregamento sob demanda sem piorar rotas D&D básicas. |

### v1.0.0 — Consolidação e lançamento

Objetivo: congelar contratos iniciais e fornecer releases compatíveis, recuperáveis e documentados.

| ID / ordem | Tarefa e dependências | Autonomia | Escopo e critérios de aceite | Conclusão |
|---|---|---|---|---|
| V10-01 | Congelar compatibilidade e políticas de suporte; v0.2–v0.9 | **Decisão da Criadora** para política de suporte/versões | Matriz de versões de app, engine, schema e pacote; política para conteúdo arquivado. | Política aprovada, versões/testes de migração identificados. |
| V10-02 | Auditoria de dados, recuperação e privacidade local; V10-01 | Autônoma dentro das políticas já aprovadas | Revalidar isolamento, corrupção, exportação, limites e migração. Mudanças de política ficam fora e exigem autorização explícita. | Nenhuma perda silenciosa, payload futuro preservado, resultados documentados. |
| V10-03 | Consolidação de documentação e onboarding; V10-01 | Autônoma; copy de marca/cânone precisa aceite | Guia de jogar, criar pacote, validar, migrar e reportar incompatibilidade. | Guia testado com pessoa sem programação e atualizado para release. |
| V10-04 | Matriz de regressão e release candidate; V10-01..03 | Autônoma | Cobrir D&D padrão, personagens/campanhas legados, Homebrew, pacote autoral, importação e Pages. | Suíte/build Pages/fluxos aceitos aprovados e limitações publicadas. |
| V10-05 | Aprovar e publicar v1.0.0; V10-04 | **Decisão da Criadora** | Revisar arte/conteúdo sujeito a aprovação; publicar somente após aceite e validação. | Versão identificada, smoke test registrado e plano de rollback documentado. |

## Decisões da Criadora ainda em aberto

1. Decidir conteúdo/tom autoral e escolhas de conteúdo/licenciamento (V05-01/05/06/07, V08); a decisão V03-02 cobre somente a sessão introdutória genérica.
2. Aprovar critérios visuais/artísticos quando houver alteração (V09); mecânicas não dependem disso.
3. Decidir se/como conteúdo será hospedado/compartilhado remotamente (V09-03/04). Até essa decisão, importação/exportação local é o limite.
4. Autorizar se haverá recrutamento/sessões humanas para V03-06 e aprovar mudanças de experiência que possam resultar delas; até lá, a etapa permanece pendente de homologação.

## Primeira tarefa concreta

**V02-01 a V02-10 foram concluídas localmente em 14/12/2026; V03-01 foi concluída como diagnóstico, V03-02 como especificação e V03-03 a V03-05 como implementação em 15/12/2026. V03-06 tem preparação técnica/documental concluída e aguarda decisão da Criadora sobre sessões humanas e eventual aprovação de mudanças de experiência.** O roteiro, formulário, modelo de relatório, launcher de perfil descartável, limitações e verificações ficam em [V03_06_BEGINNER_VALIDATION.md](V03_06_BEGINNER_VALIDATION.md). Nenhum participante foi recrutado ou observado; a homologação humana não está concluída. **V04-01 a V04-06 foram implementadas e integradas localmente; a suíte atual tem 115 arquivos/1.004 testes.** A integração, evidências e limites estão em [V04_INTEGRATION.md](V04_INTEGRATION.md); os registros individuais ficam em [V04_01_CONTENT_PACK_EDITOR.md](V04_01_CONTENT_PACK_EDITOR.md), [V04_02_CONTENT_RECORD_EDITOR.md](V04_02_CONTENT_RECORD_EDITOR.md), [V04_03_EFFECT_DSL.md](V04_03_EFFECT_DSL.md), [V04_04_EFFECT_EDITOR.md](V04_04_EFFECT_EDITOR.md), [V04_05_EFFECT_RUNTIME.md](V04_05_EFFECT_RUNTIME.md), [V04_06_EFFECT_SIMULATOR.md](V04_06_EFFECT_SIMULATOR.md) e [V04_07_ADVENTURE_AUTHORING.md](V04_07_ADVENTURE_AUTHORING.md). A V04-07 implementa autoria e teste locais; política de publicação/compartilhamento continua pendente de decisão da Criadora. **A próxima tarefa oficial é V04-08 — Importação/exportação de pacote local**, que pode avançar sem decidir compartilhamento remoto. A V03-06 segue independente e pendente. A release `0.2.0` continua preparada, sujeita à revisão/autorização final de publicação. A infraestrutura V02 preserva personagens/saves v1 e os 872 registros; migrações de dados legados exigem prévia e aplicação explícitas. A sessão introdutória especificada na V03-02 não deve ser anunciada como implementada: as lacunas estão em [V03_02_GUIDED_FIRST_SESSION.md](V03_02_GUIDED_FIRST_SESSION.md). A implementação de modos está em [V03_03_EXPERIENCE_MODES.md](V03_03_EXPERIENCE_MODES.md), a orientação/retomada em [V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md](V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md) e acessibilidade, evidências e limites em [V03_05_INITIAL_JOURNEY_ACCESSIBILITY.md](V03_05_INITIAL_JOURNEY_ACCESSIBILITY.md). Evidências da auditoria V03-01 e backlog: [V03_01_JOURNEY_FRICTIONS.md](V03_01_JOURNEY_FRICTIONS.md). Evidências e limites da V02: [POST_MVP_ROADMAP.md](POST_MVP_ROADMAP.md), [V02_COMPATIBILITY_BASELINE.md](V02_COMPATIBILITY_BASELINE.md), [V02_PACKAGE_SCHEMA.md](V02_PACKAGE_SCHEMA.md), [V02_ID_MIGRATION.md](V02_ID_MIGRATION.md), [V02_PACKAGE_VALIDATION.md](V02_PACKAGE_VALIDATION.md), [V02_PACKAGE_RESOLUTION.md](V02_PACKAGE_RESOLUTION.md), [V02_SRD_PACKAGE.md](V02_SRD_PACKAGE.md), [V02_ACTIVE_CONTENT_SET.md](V02_ACTIVE_CONTENT_SET.md), [V02_CONTENT_BINDINGS.md](V02_CONTENT_BINDINGS.md) e [V02_MIGRATIONS_RECOVERY.md](V02_MIGRATIONS_RECOVERY.md).

## Riscos iniciais

- IDs sem namespace e consumidores hard-coded podem criar referências ambíguas ao combinar pacotes; aliases e validação global são requisitos antes de permitir substituição.
- Desabilitar/remover uma versão pode tornar ficha/campanha irreproduzível; pins e bloqueio seguro são necessários e salvamento incompatível deve ser preservado.
- Os agregados Character v1 e Campaign Save v1 têm esquemas diferentes; migração parcial entre chaves pode perder progresso ou repetir recompensa. Implementar journal e regressões de falha.
- Conteúdo JSON ainda pode ser malicioso ou excessivamente grande; esquema fechado, limites de custo, paths restritos e ausência de execução de código são obrigatórios.
- Efeitos podem conflitar ou acumular sem intenção; stacking explícito, origem e eventos explicáveis precedem editores de efeito.
- “Executável” pode ser confundido com texto presente no SRD. Manter status por capacidade, fonte e cobertura; efeitos sem consumidor continuam indisponíveis.
- Criador de pacotes pode expor configurações demais a iniciantes; D&D padrão deve abrir sem seleção ou configuração adicional.
- Dados atuais são locais ao navegador e não têm sincronização/recuperação remota. Compatibilidade não deve sugerir nuvem ou conta segura global.
- Conteúdo Amandoka depende de decisões autorais; infraestrutura genérica não decide cânone nem licença.
- Arte pendente não deve virar bloqueio de engenharia funcional nem ser adicionada sem aprovação.

---

# Registro histórico — roadmap do MVP `v0.1.0-mvp`

**Auditoria:** 2026-12-11 (F22-A — publicação e homologação do MVP)
**Fonte única do planejamento ativo:** este documento.
**Objetivo:** entregar uma aventura solo completa, funcional e persistente dentro do escopo D&D 2024/SRD 5.2.1 adotado no projeto.

## Como usar este documento

O estado e o backlog do MVP vivem somente aqui. MEMORY.md registra decisões e histórico; ARCHITECTURE.md e os documentos temáticos descrevem contratos e limites técnicos; PLAN.md e SPEC.md preservam requisitos da iniciativa antiga de perfil. Esses documentos não são backlogs concorrentes.

O MVP é client-side e salva na conta local do navegador, no mesmo perfil do navegador. O código atual não oferece contas remotas, sincronização entre dispositivos nem recuperação de dados apagados. Essa limitação não impede o objetivo single-player descrito; qualquer requisito de nuvem ou identidade remota exige uma decisão de produto e revisão explícita de segurança/privacidade.

Prioridade: **P0** bloqueia o MVP; **P1** melhora qualidade sem bloquear a primeira aventura; **P2** é expansão posterior. Os status seguem a classificação solicitada:

- **Concluída:** implementada, integrada e validada no escopo explicitado.
- **Parcial:** existe uma parte útil, mas falta integração ou escopo funcional.
- **Não validada:** existe, mas não há evidência suficiente para certificar o comportamento.
- **Pendente:** ainda não implementada.
- **Bloqueada:** depende de pré-requisitos funcionais ainda ausentes.
- **Pós-MVP:** não é necessária para a primeira aventura completa.

“Concluída” sempre se refere ao escopo delimitado da fase. Não significa que o projeto inteiro ou todo o SRD esteja implementado.

## Diagnóstico histórico do MVP na auditoria de 2026-12-11

O projeto tem uma aplicação Angular client-side com rotas para início, sobre, legado, perfil, dados, gestão de personagens, ficha F06-A e tabuleiro. Há serviços locais de conta/perfil, persistência versionada de personagem, catálogos SRD e motores puros de dados/regras. O Eco Sem Nome já pode ser jogado do início ao fim, com mistério, combate, recompensas e progressão. F18-A acrescentou save/resume local versionado e checkpoints automáticos; a retomada de concentração foi verificada em Chromium desktop/mobile. A homologação integrada ampla continua em F00-R1.

### Situação das fases e identificadores existentes

| Fase existente | Estado auditado | Delimitação |
|---|---|---|
| F00 — Fundação | **Concluída** | Shell, navegação, estrutura Angular, carregamento de dados e armazenamento local. A nova entrega de homologação será F00-R1. |
| F01 — Perfil e entrada | **Parcial** | Cadastro/entrada são locais e páginas de perfil/legado existem; aprovação e acabamentos visuais registrados em PROFILE.md/DESIGN.md não equivalem ao jogo. |
| F02 — Dados e rolagens | **Parcial** | Motor e página de rolagens funcionam; subetapas visuais/contextuais têm aprovação/revisão pendente. A física 3D não é requisito do MVP. |
| F03 — Motor de regras D&D | **Concluída** | F03-A–H concluídas no escopo documentado de regras puras e integração de catálogos; o próprio RULES_INTEGRATION.md lista efeitos que ainda não têm consumidor. |
| F04 — Criação de personagens | **Concluída** | F04-A–J criam, validam, editam, persistem e exportam personagens; não incluem ficha ou ciclo de jogo. |
| F05 — Miniaturas | **Parcial; F05-J pós-MVP** | O editor, o compositor e o token preparatório estão disponíveis no recorte documentado. Por decisão expressa da Criadora, a homologação artística F05-J foi transferida para pós-MVP. A transferência não aprova nenhuma arte existente. |
| F06 — Ficha de personagem | **Concluída** | F06-A integra ficha e ações persistidas; F07-A acrescenta inventário/economia. Combate e ciclo de aventura permanecem nas fases seguintes. |
| F07 — Inventário/equipamento | **Concluída** | F07-A concluiu o inventário e a economia integrados à ficha no recorte MVP. Catálogo completo de efeitos, lojas avançadas e crafting permanecem pós-MVP. |
| F08 — Tabuleiro 2D | **Concluída** | F08-A entrega duas cenas estáticas em grade, ocupação validada e tokens F05-H; F09-A e F10-A conectam movimento e interação mecânica. |
| F09 — Movimento e colisões | **Concluída** | F09-A calcula alcance e rotas válidas por custo, com prévia e confirmação no tabuleiro. F09-B validou a jornada nas duas cenas, terreno difícil, obstáculos, ocupação, objetos, diálogos, pistas e retomada dos checkpoints F18-A. |
| F10 — Interação com objetos | **Concluída** | F10-A implementa descoberta, investigação e ações idempotentes em objetos, portas e mecanismos das cenas estáticas. |
| F11 — Combate | **Concluída no recorte MVP** | F11-A implementa o ciclo; F11-B validou por interface os ataques, turnos inimigos e retomada do combate no recorte dos três adversários. Vitória, derrota, fuga e salvaguardas contra a morte têm cobertura automatizada do motor; a aventura também tem playthroughs de vitória/derrota. |
| F12 — Magias e habilidades | **Concluída no recorte MVP** | F12-A/B executam e validam Fire Bolt, Sacred Flame, Cure Wounds, Healing Word, Hunter’s Mark e Second Wind em contextos legais, com custos, cura/dano e persistência; outros efeitos são explicados como indisponíveis. |
| F13 — Comportamento de inimigos | **Concluída no recorte MVP** | Três perfis adaptados e turnos integrados; F13-B confirmou Goblin Minion, Skeleton e Zombie por interface, além de perfis, defesas e decisões parametrizados no motor. Cobertura continua 3/235 blocos. |
| F14 — Diálogos e investigação | **Concluída no recorte F14-A/B** | Duas conversas ramificadas e um mistério investigável com diário, hipóteses e consequências. Outros mistérios/conteúdos seguem fora do recorte. |
| F15 — Eventos e condições | **Concluída** | F15-A conecta condições, turnos, tempo, eventos, testes, movimento, dano e descanso ao runtime puro; F18-A persiste e retoma efeitos temporários/concentração no recorte executável. |
| F16 — Missões e recompensas | **Concluída no recorte F16-A** | A aventura versionada O Eco Sem Nome integra as duas cenas, diálogos, mistério, conflito, recompensas, objetivos e finais de sucesso/falha; campanha e combate retomam após reload. |
| F17 — Progressão | **Concluída no recorte F17-A/B** | XP, recompensas idempotentes, avanço e recursos até nível 2 estão integrados ao personagem, ficha, combate e runtime; efeitos sem consumidor seguem identificados como indisponíveis. |
| F18 — Salvamento de campanha | **Concluída no recorte F18-A** | F18-A persiste e retoma por conta/personagem a campanha, mapas por cena, diálogos, investigação, combate, recursos e ledger; retomada de concentração foi demonstrada em desktop e mobile. Condições temporárias têm round-trip e expiração cobertos pelo runtime automatizado. |
| F19/F20 — Editores de mapas/campanhas | **Pós-MVP** | O MVP usa conteúdo estático e versionado. |
| F21 — Importação/exportação | **Pós-MVP** | Personagens já têm transferência F04-J; campanhas e pacotes adicionais não são gates do MVP. |
| F22 — Comunidade e publicação | **Concluída no recorte F22-A** | MVP `v0.1.0-mvp` integrado em `main`, validado remotamente, publicado no GitHub Pages e homologado no domínio publicado. Comunidade e funcionalidades online são pós-MVP. |

| Módulo auditado | Estado | Evidência atual e efeito para a pessoa usuária |
|---|---|---|
| Fundação, arquitetura e infraestrutura | **Concluída** | Angular standalone, TypeScript estrito, rotas e persistência client-side. F00-R1-ACC-01 comprovou sessão local restaurável, guarda de rotas e recuperação sem sobrescrever registros inválidos; não existe identidade remota ou nuvem. |
| Interface, navegação e responsividade | **Parcial** | `src/app/app.routes.ts` expõe páginas de apresentação, perfil, dados, personagens, ficha e tabuleiro. F00-R1 validou criador/editor/biblioteca/tabuleiro em 320/768/1024 px e playthrough em 390/1440 px; F09-B também percorreu a exploração integrada em 390/1024/1440 px. A jornada completa ainda não foi demonstrada em cada largura requerida por F00-R1; F05-J foi transferida ao pós-MVP e continua sem homologação artística. |
| Autenticação, perfil e configurações | **Concluída no recorte local** | Cadastro/login com verificador PBKDF2 local, sessão restaurável e dados delimitados por conta. Leitura de dados inválidos/incompatíveis preserva o conteúdo e bloqueia sobrescrita; indisponibilidade de armazenamento e falha no logout são recuperáveis. Não há servidor, prova de identidade, restauração remota ou sincronização. |
| Criação, edição e gerenciamento de personagens | **Concluída** | CharacterCreatorPage, CharacterLibraryPage, CharacterService e o agregado CharacterRecord permitem rascunho, edição, conclusão, persistência por conta local e importação/exportação de personagem. F04-J cobre o fluxo de criação; isso não dá acesso a uma aventura jogável. |
| Personalização visual, espécies, artes e miniaturas | **Parcial; homologação artística pós-MVP** | O editor integrado reutiliza dados de personagem; o catálogo tem 22 componentes (9 disponíveis e 13 pendentes), três bases corporais e camadas iniciais. A Fase 5C acrescenta protótipos vetoriais masculinos somente no Estúdio de Assets, sem alterar o catálogo; comparação, evidências e validação estão em [F5C-STATUS.md](f5c-prototypes/F5C-STATUS.md). O protótipo continua pendente de aprovação artística; a transferência de F05-J não aprova estudos, bases, encaixes ou composições existentes. A variedade e os efeitos mecânicos não disponíveis permanecem explicitamente limitados. |
| Motor de regras D&D | **Parcial** | F02/F03 implementam rolagens, atributos, perícias, testes, PV/CA, condições e descansos em src/engine; F11-A integra um recorte de ataques, movimento, defesa, condições e morte ao runtime. Efeitos de catálogo não selecionados continuam indisponíveis. |
| Magias, habilidades, condições e efeitos | **Parcial** | Seleção/validação, recursos e recuperação usam motores existentes. F12-A executa cinco magias, Second Wind e Action Surge; Cunning Action executa Dash/Disengage. Outras características têm estado e motivo explícitos na ficha. |
| Inventário, equipamentos e economia | **Concluída no recorte F07-A** | A ficha oferece inventário, compras, achados e alterações de moedas idempotentes. Lojas avançadas, venda, crafting e efeitos não suportados permanecem fora do MVP. |
| Progressão de personagens | **Concluída no recorte F17-A** | Recompensas idempotentes de XP/moedas/equipamento vêm de combate, exploração, investigação e objetivo; avanço de nível integra PV, atributos por escolhas de ASI, proficiências e recursos já reconciliados pelos motores compartilhados. Efeitos de características ainda não auditadas continuam indisponíveis. |
| Tabuleiro e combate tático | **Parcial** | F08-A apresenta cenas/ocupação; F09-A movimento/alcance; F11-A iniciativa, ações, reações, defesa, salvaguardas e encerramento; F13-A integra movimentos e turnos inimigos para três perfis auditados. F18-A retoma cena, combate e concentração após reload; outros perfis e efeitos seguem fora do recorte. |
| Criaturas e NPCs | **Parcial** | F13-A permite Goblin Minion, Skeleton e Zombie com ataques e defesas auditados e decisões simples por alcance/recursos. São 3 de 235 monstros (1,28%); os outros perfis, traits não suportados e NPCs não ganham mecânicas implicitamente. |
| Exploração e interação com ambientes | **Parcial** | F08-A–F10-A entregam cenas, movimento e ações; F14-A/B conecta diálogos, pistas e consequências do mistério; F18-A persiste checkpoints. Outros conteúdos continuam pendentes. |
| Motor narrativo de aventuras solo | **Concluída no recorte F16-A** | Conteúdo estático versionado e independente dos motores; O Eco Sem Nome tem três capítulos, sete objetivos, exploração, diálogo, investigação, combate, recompensa, evolução e finais terminais. F18-A persiste e retoma a campanha, incluindo concentração no recorte executável. |
| Investigação, pistas, mistérios e consequências | **Concluída no recorte F14-B** | Diário serializável, seis pistas, hipóteses desbloqueadas por evidência e resolução/alerta integrados ao runtime para um mistério; F18-A persiste pistas, deduções e desfechos por campanha local. |
| Universo e ambientação de Amandoka Magicka | **Parcial** | Marca, arte estática, textos de apresentação e catálogos definem tom visual; F16-A materializa o universo em O Eco Sem Nome, com fantasia medieval arcana, investigação espiritual e conflito paranormal. Ainda há apenas uma aventura curta no recorte MVP. |
| Campanhas e persistência do progresso | **Concluída no recorte F18-A** | F18-A salva e retoma cena, posição, objetos, iniciativa, concentração, efeitos, recursos, ledger e progresso, com isolamento local; browser confirmou concentração ativa em combate após reload em desktop/mobile. |
| Segurança e privacidade | **Parcial** | Há isolamento local de registros por conta e hashes de senha com Web Crypto. LocalStorage/IndexedDB podem ser lidos ou alterados no dispositivo e não provam identidade. A auditoria não certifica segurança remota porque não há backend. |
| Acessibilidade | **Parcial** | F00-R1 verificou Tab/Enter, foco visível, nomes acessíveis nos controles exercitados e movimento reduzido; não há auditoria WCAG integral nem suíte automatizada de acessibilidade do jogo. |
| Desempenho | **Não validada** | Build padrão: bundle inicial bruto de 645,94 kB. O aviso de CSS de `miniature-appearance-editor.css` foi eliminado sem elevar o orçamento. Ainda faltam medições de FPS, carregamento em rede móvel, memória e imagens durante aventura. |
| Testes e integração | **Parcial** | `npm.cmd test -- --watch=false` aprovou 683 testes em 76 arquivos na validação F09-B; builds padrão e Pages compilaram. Chromium percorreu criação completa das 12 classes, edição/salvamento/reabertura, recuperação de falha transitória e fluxos essenciais nos viewports testados. A cobertura total de acessibilidade não foi certificada. |
| Infraestrutura de publicação | **Concluída no recorte F22-A** | O workflow executa a suíte e o build Pages antes do deploy; o fallback 404 e as rotas diretas foram verificados. O commit da versão, o resultado remoto e o smoke test constam no registro F22-A abaixo. |

### Evidência e baseline da auditoria inicial

A revisão foi feita em main, HEAD d9d5e99, com alterações locais preexistentes em F05-J. Essas alterações foram preservadas. Testes e build foram executados sobre a árvore completa que inclui essas mudanças:

- npm.cmd test -- --watch=false: **593 testes aprovados em 64 arquivos** após F10-A.
- npm.cmd run build:pages: **compilação aprovada**; bundle inicial bruto 645,61 kB. Aviso CSS em miniature-appearance-editor.css: 25,80 kB, 5,80 kB acima do orçamento de aviso.
- git diff --check: **sem erros**; Git emitiu somente avisos de normalização LF/CRLF nos arquivos já alterados.
- O workflow de Pages instala dependências e compila, mas não roda npm test.
- Edge local validou a ficha F06-A em 1440×960 e 390×844; o mobile não teve overflow horizontal. Capturas: artifacts/f06-sheet-desktop.png e artifacts/f06-sheet-mobile.png. Elas não homologam F05-J.

A validação atual F16-A, posterior à baseline acima, passou 656 testes em 74 arquivos e compilou os builds padrão e Pages. Playwright Chromium fez percursos independentes de sucesso e derrota em 1440×1000 e 390×844; não houve erros de página/console ou overflow horizontal. O fixture de personagem usou API de teste para completar os campos, então a jornada do wizard integral não está homologada. A contagem de testes comprova somente os comportamentos que os testes cobrem; ela não converte catálogos ou componentes sem consumidores em funcionalidades jogáveis.

## Estimativa de conclusão do MVP

**MVP entregue: 100% do escopo revisado.** O cálculo ponderado e seus pesos não foram alterados: a fotografia histórica de 97,25% deixou 2,75 pontos da F05-J artística; por decisão expressa da Criadora, esses pontos foram retirados do gate do MVP e transferidos para o backlog pós-MVP. Essa mudança de escopo não credita prontidão à F05-J nem constitui aprovação de artes. F00-R1 e F22-A foram concluídas para o recorte de entrega do MVP.

### F00-R1-CI-VERIFY — execução remota sem publicação (2026-12-11)

| Critério | Resultado | Evidência e limite |
|---|---|---|
| Branch exclusiva e commit identificável | **Cumprido** | Branch `codex/f00-r1-ci-verify-20261211`; commit `3a2583befabf8dc1cb21dae1328c17bdc7a5abdc`. As alterações locais necessárias ao código/testes foram levadas nessa branch; referências artísticas, scripts auxiliares e o artefato visual alterado ficaram fora do commit. |
| Workflow CI separado de publicação | **Cumprido** | `.github/workflows/ci.yml` roda somente validação, com permissão `contents: read`; o gatilho push está limitado à branch de homologação. `.github/workflows/pages.yml` é separado e seu push é restrito a `main`; o workflow Pages não foi dispatchado. |
| Instalação, testes, builds e navegador remotos | **Cumprido** | [GitHub Actions run 48857352624](https://github.com/AmandokaMagicka/AmandokaMagicka.github.io/actions/runs/48857352624), evento `push`, conclusão `success`, duração 4m57s. Passaram `npm ci`, instalação de Chromium, `npm test -- --watch=false`, `npm run build`, `npm run build:pages` e `npm run test:e2e:f00` no runner Ubuntu. O status remoto confirma as etapas verdes; a contagem detalhada dos testes não foi inferida apenas pelo status. |
| Ausência de deploy e publicação | **Cumprido** | A execução CI não contém etapa/job de deploy e o workflow Pages teve **0 execuções** para a branch (`pagesRunsOnBranch=0`). Não houve PR, merge, push em `main`, publicação ou smoke test do domínio publicado. |
| Evidências e artefatos | **Cumprido com limite registrado** | Link da execução e estados individuais das etapas estão disponíveis no GitHub Actions. A API reportou 0 artefatos anexados; os builds serviram como validação e não foram armazenados como download. O smoke test do domínio publicado continua reservado à F22-A. |

O gatilho por push foi limitado a esta branch porque o workflow de validação ainda não existia na branch padrão; isso permitiu obter execução remota sem tocar `main`, onde o push acionaria o workflow Pages.

### F04-R1-EDIT-01 — edição, salvamento e reabertura (critérios comprovados)

| Critério | Resultado | Evidência e limite |
|---|---|---|
| Editar as 11 classes restantes por controles reais | **Cumprido** | `tools/f00-responsive-e2e.cjs --edit-matrix` percorreu a interface para Bárbaro, Bardo, Clérigo, Druida, Guerreiro, Monge, Paladino, Patrulheiro, Feiticeiro, Bruxo e Mago. Ladino foi reaproveitado do round-trip Playwright anterior, não contado como caso novo. A edição usou o comando da biblioteca e alterou somente o nome permitido. |
| Salvar, voltar à biblioteca, reabrir e recarregar | **Cumprido** | Para cada classe nova, salvou pela etapa de revisão, reabriu pelo botão “Editar personagem”, verificou o nome, recarregou o editor, voltou à biblioteca e exportou novamente pela interface. `EDIT_SAVE_REOPEN_PASS` foi emitido em todos os casos; houve casos em 390 e 1024 px. |
| Preservar escolhas obrigatórias da classe | **Cumprido** | Exportações reais antes/depois mantiveram `classProgression`, escolhas de proficiência, magias e fontes idênticas. A comparação integral falharia caso qualquer propriedade além de `name` e `updatedAt` variasse. Confirma preservação das escolhas existentes, não a substituição deliberada de uma escolha. |
| Preservar atributos, perícias, magias, equipamento, características, recursos, itens e miniatura | **Cumprido** | A igualdade profunda das exportações cobriu todo o `CharacterRecord`. Um teste de regressão também fixa Action Surge gasto em 0/1 e confirma que edição e nova leitura não restauram o uso, duplicam item/recompensa nem alteram XP, ledger ou classe. |
| Não comprometer campanha concluída | **Cumprido** | Playwright percorreu a campanha até sucesso, editou a ficha pela biblioteca e recarregou. A exportação permaneceu igual fora nome/timestamp; os 7/7 objetivos, o desfecho de sucesso e XP/nível permaneceram iguais ao reabrir. Personagem com aventura ainda ativa permanece bloqueado para edição pelo serviço. |
| Regressão, suíte e builds | **Cumprido** | `character.service.spec.ts` ganhou caso para recurso gasto, ledger, experiência e quantidade de itens. Suíte: 710 testes/77 arquivos; builds padrão e Pages, `node --check tools/f00-responsive-e2e.cjs` e `git diff --check` aprovados. Builds sequenciais e sem alerta CSS; Axe sem violações nos estados percorridos e sem overflow. |

| Classe | Resultado do round-trip | Viewport / evidência |
|---|---|---|
| Bárbaro | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Bardo | **Cumprido** | 1024 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Clérigo | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Druida | **Cumprido** | 1024 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Guerreiro | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp; teste adicional com Action Surge gasto. |
| Monge | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Paladino | **Cumprido** | 1024 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Patrulheiro | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Ladino | **Cumprido** | 1024 px; evidência anterior reutilizada e round-trip também exercitado na matriz desta sessão. |
| Feiticeiro | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Bruxo | **Cumprido** | 1024 px; exportação antes/depois idêntica salvo nome/timestamp. |
| Mago | **Cumprido** | 390 px; exportação antes/depois idêntica salvo nome/timestamp. |

### Registro histórico — F09-B — critérios comprovados em execução anterior

| Critério | Resultado | Evidência e limite |
|---|---|---|
| Explorar as duas cenas por controles reais | **Cumprido** | `tools/f00-responsive-e2e.cjs --matrix` percorreu Bosque do Luar e Cripta Afundada no Chromium em 390, 1024 e 1440 px; completou diálogos, pistas, dedução, combate e final da campanha. |
| Movimento, alcance, obstáculos, ocupação e terreno | **Cumprido no mapa publicado** | A interface recusou células de obstáculo e ocupadas sem alterar a posição; destinos confirmados passaram por corredores válidos ao redor de entidades/obstáculos. A travessia da água rasa na Cripta exibiu e cobrou 10 pés por uma célula de terreno difícil. `movement.spec.ts` também cobre rota alternativa, parede, diagonal bloqueada, limite de velocidade, footprint e alcance. |
| Linha de visão e alcance de interações | **Cumprido** | A UI manteve o portão desativado fora de alcance e só habilitou ações ao aproximar-se. `exploration.spec.ts` verifica objeto inacessível atrás de parede, limite de alcance, linha de visão e condições; o layout fixo não posiciona um objeto interativo alcançável atrás de uma parede para reproduzir esse bloqueio apenas pela interface. |
| Operações de objetos e integração narrativa | **Cumprido** | Pela UI: altar descoberto, investigado e ativado; portão do Bosque, porta de bronze e sarcófago abertos. A exploração registrou pista no diário; conversas das duas cenas e a dedução continuaram funcionais. A UI removeu cada operação terminal depois de concluída; specs do motor cobrem replay por `commandId` e rejeição de chave reutilizada. |
| Transições e save/resume | **Cumprido** | Checkpoints foram recarregados após descobrir/ativar objetos, abrir portas, atravessar terreno e chegar ao sarcófago. A troca ida/volta de cena preservou estado de cada objeto; posição da Cripta foi confirmada após reload. XP da ativação do altar e pistas não duplicaram. |
| Condições e regressão | **Cumprido** | Spec da página confirma que ator Incapacitado não executa descoberta; `exploration.spec.ts` cobre a mesma regra no engine. Nova regressão da página cobre posição/exploração por cena e snapshot serializável. O roteiro também assegurou ausência de erro de página, Axe e overflow nos viewports executados. |
| Validação técnica | **Cumprido** | 683 testes em 76 arquivos; builds padrão e Pages; `node --check tools/f00-responsive-e2e.cjs`; `git diff --check`. Nenhuma alteração de motor foi necessária. |

### F11/F12/F13-B — critérios comprovados nesta execução

| Critério | Resultado | Evidência e limite |
|---|---|---|
| Ataque corpo a corpo/à distância, iniciativa, turnos e três perfis hostis | **Cumprido no recorte** | `node tools/f00-responsive-e2e.cjs --combat-matrix` usou a criação, o tabuleiro e os comandos reais da UI para Mago/Goblin Minion, Clérigo/Goblin Minion, Patrulheiro/Skeleton e Guerreiro/Zombie; incluiu Ranger em 1440 e 390 CSS px. Os logs `COMBAT_CASE_PASS`/`COMBAT_FLOW_PASS` e cinco capturas `artifacts/f11-f12-f13-{wizard,cleric,ranger-1440,ranger-390,fighter}-*.png` registram os fluxos. O log do combate confirmou Dagger, Shortbow e Slam no turno inimigo; o ranger atacou o Skeleton após se aproximar. Specs parametrizadas validam turnos compartilhados e adaptações de ataque/defesa dos perfis. |
| Cinco magias executáveis | **Cumprido** | Playwright conjurou Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark pela interface e confirmou resposta de ataque mágico, salvaguarda de Destreza, cura pela ação/ação bônus e dano/custo. `magic.spec.ts` cobre alvo/recurso antes do consumo, dano/resistência, salvaguarda, cura, concentração, duração, JSON e replay idempotente; regressão nova confirma desvantagem de Fire Bolt contra inimigo adjacente. |
| Second Wind e recursos de classe | **Cumprido** | Interface real habilitou a característica com PV faltantes e ação bônus legal; o uso passou de 2 para 1, persistiu em reload no mesmo turno e não duplicou evento. A spec cobre recurso esgotado, uso único e recuperação por descanso curto. |
| Alcance, linha de visão, movimento, obstáculo, reações, condições e defesas | **Cumprido no recorte executável** | O roteiro usou movimento confirmado, ataque a alcance, Dagger/Slam/Shortbow; `combat.spec.ts` cobre bloqueio por parede/obstáculo, alcance, movimento, Ataque de Oportunidade/reação, Desengajar, vantagens/desvantagens, condição, dano, cura, resistência/imunidade e vulnerabilidade. `combat-participants.spec.ts` confirma Skeleton vulnerável a contundente e imune a veneno, Zombie melee-only e Nimble Escape do Goblin. |
| Concentração, persistência, ledger e ausência de efeitos duplicados | **Cumprido** | Hunter’s Mark permaneceu no Skeleton após reload, com o mesmo turno e quantidade de eventos; o Ranger fez um ataque de arma ao alvo marcado depois da retomada. Second Wind manteve o recurso gasto e o evento único após reload. Specs verificam marcação, dano adicional e replay por `commandId`. |
| Vitória, derrota, fuga e salvaguardas contra a morte | **Cumprido no motor/aventura** | Nova spec parametrizada fecha em vitória um encontro com cada perfil suportado pelo motor compartilhado. `combat.spec.ts` cobre derrota após salvaguardas, estabilização, 20 natural, crítico a 0 PV, saída fechada/aberta e término sem loop. O playthrough F16-A já registrado comprova finais de vitória e derrota pela UI para o encontro da aventura; esta matriz não repetiu esses percursos. |
| Conformidade SRD 5.2.1 e divergências | **Cumprido no recorte** | A revisão reproduziu que Fire Bolt não aplicava desvantagem quando hostil estava a 5 pés. Corrigido ao compartilhar o cálculo de ataques e adicionar teste com dois d20; UI informa a desvantagem. Demais custos, alvos, alcance, defesas, dados/tipos, ações e salvaguardas foram conferidos no recorte executável. |
| Testes, navegador e builds | **Cumprido** | 688 testes/76 arquivos passaram; matriz Chromium passou em 1440 e 390 CSS px com cinco fluxos, Axe zero violações nos estados verificados e sem overflow; `node --check tools/f00-responsive-e2e.cjs`, `npm.cmd run build`, `npm.cmd run build:pages` e `git diff --check` passaram. Builds foram executados sequencialmente. |

### F17-B — características e recursos de classe no nível 2 (critérios comprovados)

| Critério | Resultado | Evidência e limite |
|---|---|---|
| Catálogo SRD 5.2.1 das 12 classes, níveis 1–2 | **Cumprido** | `class-features.spec.ts` compara registro por registro: os 53 nomes de características em `classes.json` estão classificados com nível, status e motivo; a tabela abaixo registra a execução efetiva. |
| Efeitos que reutilizam motores atuais | **Cumprido no recorte implementado** | Action Surge concede uma ação não-Magic no turno, usa recurso compartilhado e idempotente; Cunning Action de Ladino oferece Dash/Disengage como ação bônus; Expertise de Ladino usa o motor existente de escolhas/proficiências. |
| Recursos, ficha e recuperação | **Cumprido no recorte** | Reconciliador idempotente persiste Action Surge, Channel Divinity, Monk’s Focus e Sorcery Points e conserva usos gastos; Wild Shape continua no reconciliador existente. Recursos aparecem na ficha. Escolhas de Expertise de Bardo/Ranger, Scholar, fighting styles, Metamagic e demais obrigações sem fluxo próprio ficam explicitamente indisponíveis. |
| Ações sem efeito incompatível | **Cumprido** | Só Action Surge, Dash e Disengage aparecem como novos controles executáveis; Magic action é rejeitada como ação de Action Surge. Hide e demais efeitos sem consumidor não são botões. Specs cobrem custo, ação consumida, replay e JSON serializável. |
| Round-trip do nível 2 pela interface real | **Cumprido** | `tools/f00-responsive-e2e.cjs --matrix`, em 390 e 1024 CSS px: playthrough completo, XP, avanço por controle real, retorno à ficha e retomada; ficha confirmou Action Surge 1/1 e status Executável. Axe zero, sem overflow/erro de página. Capturas `artifacts/f17b-level2-fighter-{390,1024}.png`. |
| Suíte, builds e diff | **Cumprido** | Resultados finais desta entrega estão no registro ativo do `MEMORY.md`; teste parametrizado cobre 12 classes/53 registros. |

| Classe | Nível 1 | Nível 2 | Efeito ou limite confirmado |
|---|---|---|---|
| Bárbaro | Rage, Unarmored Defense (parcial), Weapon Mastery (indisponível) | Danger Sense e Reckless Attack indisponíveis | Combate não mantém Fúria, escolha imprudente ou salvaguarda de percepção. |
| Bardo | Bardic Inspiration indisponível; Spellcasting parcial | Expertise e Jack of All Trades indisponíveis | Escolhas de Expertise não são pedidas; testes ainda não recebem Jack of All Trades. |
| Clérigo | Divine Order indisponível; Spellcasting parcial | Channel Divinity indisponível; recurso 2/2 persistido | Divine Spark e Turn Undead não têm efeitos executáveis. |
| Druida | Druidic e Primal Order indisponíveis; Spellcasting parcial | Wild Companion e Wild Shape indisponíveis; recurso Wild Shape reutilizado/persistido | Não há familiar nem mudança de forma/estatísticas de besta. |
| Guerreiro | Second Wind executável; Fighting Style e Weapon Mastery indisponíveis | Action Surge executável; Tactical Mind indisponível | Ação extra não pode ser Magic; uso 1, recuperável em descanso curto/longo. |
| Monge | Martial Arts indisponível; Unarmored Defense parcial | Monk’s Focus, Unarmored Movement e Uncanny Metabolism indisponíveis; Focus 2/2 persistido | Recurso recupera em descansos; ataques e velocidade especiais não se aplicam. |
| Paladino | Lay On Hands e Weapon Mastery indisponíveis; Spellcasting parcial | Fighting Style e Paladin’s Smite indisponíveis | Reserva de cura/estilos sem consumidor; Smite fora da allowlist. |
| Patrulheiro | Favored Enemy parcial (Hunter’s Mark executável); Spellcasting parcial; Weapon Mastery indisponível | Deft Explorer e Fighting Style indisponíveis | Expertise e estilos não são solicitados no avanço. |
| Ladino | Expertise executável; Sneak Attack, Thieves’ Cant e Weapon Mastery indisponíveis | Cunning Action parcial | Dash/Disengage como ação bônus; Hide indisponível sem estado de esconderijo. |
| Feiticeiro | Innate Sorcery indisponível; Spellcasting parcial | Font of Magic parcial, Metamagic indisponível; Sorcery Points 2/2 persistidos | Conversão de espaços/pontos e escolha de Metamagic não executam. |
| Bruxo | Eldritch Invocations parcial; Pact Magic parcial | Magical Cunning indisponível | Espaços de Pacto persistem; invocações/ritual não executam. |
| Mago | Arcane Recovery e Ritual Adept indisponíveis; Spellcasting parcial | Scholar indisponível | Não há escolhas de perícias/Expertise nem recuperação/ritual no runtime. |

Metodologia: dividir 100 pontos de esforço/risco do MVP entre pacotes, estimar para cada um a fração implementada, integrada e validada no estado atual, e somar peso × fração. Uma API ou catálogo isolado recebe crédito limitado; um fluxo jogável inexistente recebe zero.

| Pacote do MVP | Peso | Prontidão estimada | Crédito |
|---|---:|---:|---:|
| Fundação, entrada local e shell | 5 | 100% | 5,00 |
| Criar, editar e salvar personagem | 15 | 100% | 15,00 |
| Personalização visual mínima | 5 | 45% | 2,25 |
| Ficha de jogo e estado de ações | 5 | 100% | 5,00 |
| Regras já utilizáveis em fluxos existentes | 5 | 100% | 5,00 |
| Inventário e economia | 5 | 100% | 5,00 |
| Tabuleiro, movimento e exploração | 10 | 100% | 10,00 |
| Combate, magia, condições e criaturas em jogo | 15 | 100% no recorte MVP | 15,00 |
| Diálogos, investigação e mistérios | 10 | 100% | 10,00 |
| Conteúdo de aventura, recompensas e evolução | 10 | 100% | 10,00 |
| Salvamento/retomada de campanha | 5 | 100% | 5,00 |
| Responsividade, acessibilidade e E2E do jogo | 5 | 100% | 5,00 |
| Pipeline de entrega | 5 | 100% | 5,00 |
| **Total estimado** | **100** |  | **97,25** |

Nesta atualização, 5 pontos antes alocados ao pacote genérico de regras foram separados para a entrega F06-A concluída; o peso total permanece em 100.

F08-A acrescentou 3 pontos de prontidão ao pacote de tabuleiro, movimento e exploração com cenas e ocupação. F09-A acrescentou mais 3 pontos com alcance, rotas, custos e movimento confirmado. F10-A adicionou 2 pontos com descoberta, investigação e interação idempotente. F15-A acrescentou 1,5 ponto ao pacote de combate/magia/condições/criaturas ao integrar eventos, condições e consumidores mecânicos. F11-A acrescentou 3 pontos com o ciclo de encontro jogável; F12-A acrescentou 1,5 ponto pela execução de cinco magias e uma característica. F13-A adicionou 1,75 ponto por três perfis auditados e turnos inimigos testados no motor compartilhado; F11/F12/F13-B validou integração e round-trip e credita os 6,50 pontos restantes desse pacote. O catálogo amplo permanece sem cobertura. F14-A acrescentou 5 pontos por duas conversas integradas; F14-B acrescentou os 5 pontos restantes com um mistério completo, pistas e deduções no runtime. F17-A acrescentou 5 pontos por recompensas e nível; F17-B fecha os 4,25 pontos de regras utilizáveis com recursos e efeitos de classe selecionados até o nível 2. F16-A completou o pacote de aventura (+4,5 pontos); F18-A completa os 5/5 após autosave, isolamento local, concentração retomada em navegador e round-trip/expiração de condições temporárias cobertos no runtime.

A fotografia anterior registrava 97,25% e 2,75 pontos para F05-J. Essa lacuna foi formalmente retirada do escopo de publicação do MVP e permanece aberta no backlog pós-MVP; nenhum ponto foi redistribuído ou convertido em aprovação. O recorte entregue mantém os limites explícitos de três perfis de criatura, cinco magias executáveis, uma aventura curta, armazenamento somente local e personalização artística limitada. A UI não expõe relógio para avançar duração temporária; expiração continua coberta por testes do motor.

## Registro histórico F05-J e backlog do MVP

Ordem de execução recomendada. Cada entrada contém objetivo, estado, prioridade, dependências, escopo, aceite, testes e definição de conclusão. Os IDs F06–F18 preservam as fases do roadmap atual; as letras identificam entregas auditáveis dentro de cada fase. Dependências aparecem na matriz abaixo.

### Registro transferido ao pós-MVP — F05-J — homologação artística

- **Objetivo original:** consolidar o fluxo visual de personagem para uso confiável.
- **Estado atual:** **Pós-MVP**, por decisão expressa da Criadora em 2026-12-11; nenhuma aprovação artística foi concedida.
- **Prioridade após a alteração de escopo:** P2, a retomar somente conforme direção futura da Criadora.
- **Dependências:** F04-J concluída; alterações locais atuais de F05-J.
- **Escopo:** validar três bases atuais, encaixes por base, olhos/sobrancelhas/nariz/boca/cabelo disponíveis, paletas, gravação, reabertura e exportação. Corrigir somente defeitos reproduzidos no fluxo atual. Expansão de arte não é requisito desta tarefa.
- **Aceite:** cada base e as camadas compatíveis compõem sem asset quebrado; a seleção salva sobrevive à edição/reabertura e exportação/importação de personagem; nenhuma opção pendente aparece como disponível; desktop e mobile não cortam controles ou prévia; a Criadora aprova as capturas da composição atual.
- **Testes:** suítes existentes de catálogo, encaixe, cor, composição, processador e editor; captura e inspeção reais em desktop e mobile; fluxo de salvar/reabrir/exportar/importar no navegador.
- **Conclusão:** critérios aprovados pela Criadora, testes/build/diff-check verdes e evidências anexadas à documentação temática. Artes finais não são requisito para avançar com mecânicas.

#### Revisão técnica e evidências F05-J (2026-12-11)

| Critério | Resultado comprovado | Limite/decisão pendente |
|---|---|---|
| Estado das artes | Catálogo: 22 componentes, 9 disponíveis e 13 pendentes; todos os 27 caminhos em `availableImagePaths` existem. A pasta contém 34 PNGs, incluindo 7 arquivos legados sem referência catalogada. | Arquivo físico ou estudo sem referência e sem aprovação não é opção utilizável. Não foram adicionadas artes ao catálogo nesta revisão. |
| Bases e espécies | Três bases faceless (masculina, feminina e andrógina) compuseram no editor e na prancha comparativa. As 9 espécies do catálogo apontam para o conjunto humano genérico (`speciesIds: ["*"]`); portes padrão/pequeno/grande são opções de enquadramento, não artes de espécie. | Proporções e silhuetas são apresentadas para decisão da Criadora; nenhuma base aprovada foi alterada. Não há arte específica de anões, gnomos, halflings, dragonborn, tieflings ou outras espécies. |
| Camadas, encaixe e cores | Em desktop e mobile, a prévia renderizou as três bases, os encaixes faciais registrados, sobrancelhas por lado, nariz, boca e um estilo de cabelo. O controle de pele altera/reverte a cor; arquivos JSON de aparência foram exportados e reimportados pela interface. | A categoria de olhos mostra uma arte disponível e outra pendente, sem biblioteca de variantes aprovada; o cabelo também tem um único estilo utilizável. A adequação anatômica das combinações e da base andrógina ainda exige avaliação artística. |
| Miniaturas | Exportações pela biblioteca geraram PNG sem moldura e com moldura em ambos os viewports; os arquivos baixados passaram pela assinatura PNG. | Importa-se configuração JSON de aparência/personagem; não existe importação de PNG para converter a imagem em camadas editáveis. |
| Desktop/mobile e acessibilidade automática | Playwright percorreu a criação por controles reais e abriu o editor em 1024 e 390 CSS px. `scrollWidth` igualou a largura da viewport e Axe registrou zero violações no estado do editor. Capturas comparativas e de camadas estão em `artifacts/f05j-*`. | O teste automatizado não substitui leitura manual da Criadora nem tecnologia assistiva. A prova de persistência após reabrir a aparência foi reaproveitada dos testes do editor/F04-J, não repetida neste roteiro. |
| Homologação | **Pendente.** A Criadora não aprovou nem rejeitou a composição exibida; por decisão expressa, a homologação foi transferida para pós-MVP. | Este registro histórico não fecha F05-J nem altera a estimativa daquele escopo: 97,25% (2,75 pp). Os pontos estão fora do gate do MVP após a decisão formal de adiamento. |

Artes a produzir/substituir quando autorizadas: cabeça completa neutra e conjunto facial registrado por base; variantes de olhos/sobrancelhas/nariz/boca e penteados com arte compatível; versões adicionais de cabelo; marcas anatômicas e elementos de espécie para as 9 espécies; barba, maquiagem, roupas, armaduras, armas, escudo e acessórios. O item de chifres Dragonborn existente está pendente. Bases pequenas/grandes separadas, 90 cabeças e 900 expressões pertencem à expansão do catálogo, não ao aceite visual mínimo do MVP. Estudos SVG/PNG em `referencias/anatomia/` permanecem propostas sem integração/aprovação.

Validação local: `npm.cmd test -- --watch=false` aprovou **725 testes em 77 arquivos**; `npm.cmd run build` e `npm.cmd run build:pages` passaram em sequência (bundle inicial 647,52 kB; sem aviso CSS). Playwright `f05j` concluiu em 1024 e 390 px; editor sem overflow e Axe com zero violações. `node --check tools/f00-responsive-e2e.cjs` e `git diff --check` passaram. As capturas são locais/ignoradas pelo Git para revisão da Criadora e não estão publicadas.

### 2. F06-A — Criar ficha de jogo e estado de ações

- **Objetivo:** transformar o personagem salvo em uma ficha utilizável durante uma aventura.
- **Estado atual:** Concluída em 2026-12-08.
- **Prioridade:** P0.
- **Dependências:** F04-J e motores F03. Token/retrato F05-H/F05-J são opcionais e não bloqueiam a ficha; F05-J está fora dos gates do MVP e continua sem homologação visual.
- **Escopo:** apresentar valores derivados e estado atual de PV, recursos, condições, perícias, equipamento e magias; oferecer ações para testes de atributo/perícia/salvaguarda, dano, cura, PV temporários e gasto de espaço de magia usando os motores existentes; manter derivação fora do template.
- **Aceite:** abrir ficha de personagem concluído; valores derivados coincidem com F03; ações de ficha atualizam o agregado sem duplicar estado; atualizar/reabrir mantém os valores persistidos.
- **Testes:** unitários de projeção, componente, CharacterService, integração com motores e navegador para leitura/alteração/reabertura.
- **Resultado:** rota protegida integrada à biblioteca; projeção pura reutiliza motores F03/F04. Ações atualizam o `CharacterRecord` canônico pela `CharacterService`; personagens com 0 PV continuam legíveis e persistidos, sem poder iniciar jogo. A divergência preexistente das salvaguardas da classe Fighter no catálogo foi corrigida para Strength + Constitution conforme o motor F04/SRD 5.2.1. O compositor de miniatura é opcional e exibe pendência de arte sem bloquear a ficha.
- **Validação:** 557 testes/60 arquivos; build Pages aprovado; Edge em 1440×960 e 390×844 sem overflow horizontal. Rolagem de atributo, dano (12→6 PV), recarga, cura (6→9 PV), nova recarga e isolamento entre duas contas locais foram confirmados. Capturas em `artifacts/f06-sheet-desktop.png` e `artifacts/f06-sheet-mobile.png`.
- **Conclusão:** ficha e ações usadas pela aventura compartilham um único estado validado e account-scoped.

### 3. F07-A — Implementar inventário e economia de campanha

- **Objetivo:** permitir usar e alterar itens e moedas durante o jogo.
- **Estado atual:** Concluída em 2026-12-08.
- **Prioridade:** P0.
- **Dependências:** F06-A e pacotes iniciais F04-F.
- **Escopo:** listar/adicionar/remover/consumir itens, quantidade, equipar/desequipar e atualizar moedas; integrar equipamento às projeções F03/F04; permitir saque/recompensa sem duplicação.
- **Aceite:** cada operação altera uma única vez o inventário e o saldo; itens incompatíveis ou quantidades inválidas são rejeitados; equipamento modifica CA/ataque somente conforme regra suportada.
- **Testes:** regras de inventário/economia, transições de serviço, regressões de equipamento e fluxo de consumo/recompensa em navegador.
- **Resultado:** a ficha permite comprar itens por preço SRD do catálogo, registrar achados, remover/consumir quantidades, equipar e desequipar itens compatíveis, receber moedas e gastar valores em CP com troco. Uma carteira mantém as concessões iniciais e acrescenta transações em cobre; saldos são reconstruídos, saldos negativos/quantidades inválidas e equipagem incompatível são rejeitados, e IDs de operação são tratados idempotentemente. A F03/F04 continuam responsáveis por CA, carga, treinamento e efeitos suportados. A carteira legada recebe uma concessão de abertura na primeira transação para manter seu saldo reconstituível.
- **Validação:** 561 testes em 60 arquivos aprovados; `npm.cmd run build:pages` aprovado com o aviso CSS preexistente de `miniature-appearance-editor.css` (25,80 kB, orçamento de aviso 20 kB); `git diff --check` aprovado, com avisos de conversão LF/CRLF. No Edge, compra de 2 mochilas (4 GP), consumo de uma unidade, compra/equipagem de armadura de couro (10 GP; CA 13), crédito de 25 CP e gasto de 15 CP deixaram 86 GP e 10 CP. Após recarregar, itens, CA e saldo permaneceram. Segunda conta local não viu a personagem; viewport 390×844 sem overflow; nenhum erro de página ou console. Capturas: `artifacts/f07-inventory-desktop.png` e `artifacts/f07-inventory-mobile.png`.
- **Conclusão:** ficha e operações previstas para o recorte MVP usam inventário e economia persistidos, validados e consistentes com as projeções F03/F04. Consumir reduz a quantidade; efeitos de itens não executáveis permanecem indisponíveis.

### 4. F08-A — Construir tabuleiro 2D de aventura

- **Objetivo:** dar uma representação navegável dos ambientes da aventura.
- **Estado atual:** Concluída em 2026-12-08.
- **Prioridade:** P0.
- **Dependências:** F05-H para token reutilizável; F06-A para personagem/estado.
- **Escopo:** cena em grade com limites, terreno, objetos e entidades; carregar mapas de dados estáticos da aventura; representar tokens usando os componentes existentes.
- **Aceite:** carregar duas cenas de teste com tamanhos/terrenos distintos; posições e ocupação correspondem ao modelo; redimensionar a tela não perde a cena nem esconde ações essenciais.
- **Testes:** regras de grade/ocupação, renderização com fixtures, navegação desktop/mobile e ausência de overflow.
- **Resultado:** rota protegida `/personagens/:id/tabuleiro` acessada pela ficha; duas cenas estáticas versionadas têm dimensões, terrenos, obstáculos, objetos e entidades diferentes. O modelo puro valida limites, colisões e ocupação usando os footprints F05-H. `TacticalMiniatureTokenComponent` reutiliza composição, aparência persistida e categoria de tamanho; seleção apenas destaca o token. Marcadores de terreno e objetos são apresentações estáticas, sem comportamentos de movimento/interação.
- **Validação:** `npm.cmd test -- --watch=false` — 568 testes em 62 arquivos; build Pages aprovado com bundle inicial bruto 645,61 kB e o aviso CSS preexistente de `miniature-appearance-editor.css` (25,80 kB para orçamento de aviso de 20 kB); `git diff --check` aprovado, somente avisos LF/CRLF. Edge percorreu a ficha até o tabuleiro, abriu ambas as cenas (14×10 e 10×12), conferiu 3 entidades/2 objetos e escala dos tokens em 1440×960 e 390×844. A escala acompanhou a grade (56 px desktop, 22,66 px mobile); controles de cena/seleção visíveis, sem overflow, erros de página/console ou respostas HTTP falhas. Uma segunda conta local não carregou o personagem. Capturas: `artifacts/f08-board-desktop.png` e `artifacts/f08-board-mobile.png`.
- **Conclusão:** cenas serializáveis e entidades são renderizadas da mesma fonte de estado; geometria e ocupação ficam no domínio, sem regras de combate embutidas na apresentação. F09-A e F10-A continuam pendentes.

### 5. F09-A — Executar movimento e alcance

- **Objetivo:** mover personagem e criaturas de acordo com terreno e tamanho.
- **Estado atual:** Concluída localmente em 2026-12-08; não publicada.
- **Prioridade:** P0.
- **Dependências:** F08-A, F06-A e F03.
- **Escopo:** movimento por célula, custo de deslocamento, ocupação, colisão e alcance necessário às interações/combate da aventura; usar geometria F05-H como apresentação, não como regra.
- **Aceite:** movimento válido respeita deslocamento efetivo e ocupação; obstáculo/limite bloqueia movimento; terreno difícil e diagonais seguem SRD 5.2.1; preview e confirmação usam o mesmo motor puro; desktop e mobile produzem o mesmo estado.
- **Testes:** motor puro para limites, os seis tamanhos, obstáculos, caminho alternativo, deslocamento insuficiente, terreno difícil, diagonais, condições e alcance; componente e navegador desktop/mobile.
- **Resultado:** `src/engine/adventure/movement.ts` usa busca de custo mínimo em grade, footprints F05-H, bloqueio por obstáculos/entidades/terreno de parede, custo adicional para terreno difícil e crawling, efeitos de velocidade e restrições de movimento F03-E. Mede distância geométrica, percurso e custo separadamente; alcance entre entidades considera o footprint e a regra de grid SRD. A interface destaca destinos alcançáveis, mostra percurso/custo antes da confirmação e revalida a rota ao aplicá-la. O motor é genérico por entidade; a UI de F09 oferece movimento do personagem porque as velocidades das entidades estáticas do tabuleiro ainda não têm fonte mecânica validada.
- **Validação:** `npm.cmd test -- --watch=false` — 582 testes em 63 arquivos; `npm.cmd run build:pages` aprovado, bundle inicial 645,61 kB e aviso CSS preexistente em `miniature-appearance-editor.css` (25,80 kB/20 kB); `git diff --check` aprovado, avisos somente LF/CRLF. Chromium em 1440×960 e 390×844 confirmou prévia e confirmação (5 pés percorridos/custo 5 pés), sem overflow horizontal nem erros de página. Capturas: `artifacts/f09-movement-preview-desktop.png`, `artifacts/f09-movement-confirmed-desktop.png`, `artifacts/f09-movement-preview-mobile.png`, `artifacts/f09-movement-details-mobile.png` e `artifacts/f09-movement-confirmed-mobile.png`.
- **Limite:** posições de cena não são persistidas e reiniciam ao trocar/recarregar cena; estado de campanha e save/resume pertencem à F18-A. F10-A entrega ações de exploração mecânica; F14 cobre diálogos/investigação narrativa, e F11/F13 conectarão combate e turnos de criaturas.
- **Conclusão:** nenhum consumidor de jogo altera posição fora do motor de movimento.

### 6. F10-A — Interagir com ambientes e objetos

- **Objetivo:** permitir explorar cenas e acionar seus elementos.
- **Estado atual:** Concluída localmente em 2026-12-08; não publicada.
- **Prioridade:** P0.
- **Dependências:** F08-A e F09-A.
- **Escopo:** contratos de objetos/portas/mecanismos, interação por proximidade e resolução de testes F03 para percepções e ações; guardar estado aberto/ativado.
- **Aceite:** objetos acessíveis no mapa podem ser examinados/ativados; distância, condição e teste são verificados pelo domínio; uma ação não dispara duas vezes.
- **Testes:** regras de alcance, teste de perícia, estados idempotentes, componentes e fluxo em navegador.
- **Conclusão:** ambientes podem mudar de estado por ações válidas do jogador e esse estado alimenta a aventura.
- **Resultado:** `src/engine/adventure/exploration.ts` mantém estado serializável por cena para objetos desconhecidos/descobertos, investigados, abertos e ativados. O motor mede distância do footprint, bloqueia linha de visão por parede/obstáculo, verifica condições Incapacitado e resolve testes de atributo/perícia reutilizando F03-C. Eventos recebem chave de comando e reproduzem o resultado sem nova rolagem ou efeito. As cenas demonstram descoberta por Percepção, investigação por Investigação, ativação por Arcanismo, abertura por Atletismo/Força ou interação direta; o estado sobrevive à alternância entre cenas durante a sessão. A interface oculta marcadores desconhecidos, mostra alcance/acessibilidade, requisitos e estado e desativa ações fora de alcance ou incompatíveis.
- **Validação:** `npm.cmd test -- --watch=false` — 593 testes em 64 arquivos; build Pages aprovado, bundle inicial bruto 645,61 kB e aviso CSS preexistente em `miniature-appearance-editor.css` (25,80 kB/20 kB); `git diff --check` aprovado. Chromium em 1440×960 e 390×844 descobriu, investigou e ativou o altar após aproximar o personagem; ambos sem overflow ou erros de página. Capturas: `artifacts/f10-exploration-unknown-desktop.png`, `f10-exploration-discovered-desktop.png`, `f10-exploration-activated-desktop.png` e variantes mobile.
- **Limites:** estado de exploração existe apenas na memória da sessão da página e não sobrevive a reload/nova campanha; F18-A fornecerá persistência. Elementos e testes de exemplo são dados estáticos de demonstração; diálogos/NPCs, caderno de pistas, consequências narrativas, combate e conteúdo novo da aventura ficam em fases posteriores.

### 7. F15-A — Integrar eventos e condições ao runtime

- **Objetivo:** fazer condições e eventos existentes afetarem ações de jogo.
- **Estado atual:** Concluída localmente em 2026-12-08.
- **Prioridade:** P0.
- **Dependências:** F03-E/F03-F; F06-A; F09-A.
- **Escopo:** aplicar/remover condições com fonte e duração; avançar/expirar durações no ciclo de turnos; entregar consequências aos testes, movimentos, dano e descanso suportados.
- **Aceite:** efeitos cobertos por F03 alteram o resultado do consumidor correspondente; expiração/interrupção acontece uma única vez; efeitos ainda não executados são apresentados como indisponíveis.
- **Testes:** integração determinística de condição→teste/movimento/dano/descanso, turnos, expiração e estados inválidos.
- **Conclusão:** runtime puro versionado em memória; efeitos suportados têm consumidores integrados, comandos e expirações são idempotentes, efeitos sem consumidor são identificados como indisponíveis e testes cobrem estados inválidos.
- **Validação:** `npm.cmd test -- --watch=false` — 600 testes em 65 arquivos aprovados; `npm.cmd run build:pages` aprovado (bundle inicial 645,61 kB, com aviso preexistente no CSS `miniature-appearance-editor.css`, 25,80 kB/20 kB); Chromium desktop 1440×960 e mobile 390×844 confirmou imunidade a dano de veneno por Petrificado, PV preservados, indicação dos efeitos indisponíveis, sem overflow horizontal nem erros de página. Capturas: `artifacts/f15-condition-before-desktop.png`, `f15-condition-damage-desktop.png`, `f15-condition-before-mobile.png` e `f15-condition-damage-mobile.png`. `git diff --check` sem erros.
- **Limites:** runtime ainda vive em memória; F18-A fará persistência/retomada. Turnos por ator não são iniciativa nem ciclo de combate. Ataques, alvos, ações, salvaguardas contra morte e demais domínios sem consumidor continuam indisponíveis e não foram antecipados.

### 8. F11-A — Implementar o ciclo completo de combate

- **Objetivo:** resolver um encontro de início a fim para personagem e oponentes.
- **Estado atual:** Concluída localmente em 2026-12-09; não publicada.
- **Prioridade:** P0.
- **Dependências:** F06-A, F07-A, F08-A, F09-A e F15-A.
- **Escopo:** entrada/saída de combate, iniciativa, turnos, ações, alvos, testes de ataque/salvaguarda, dano, PV temporários, derrota/vitória e fuga válida; regras em motor puro e interface como consumidor.
- **Aceite:** concluir encontro determinístico por vitória e derrota; iniciativa/ataque/dano/condições correspondem às regras suportadas; nenhum turno ou recurso é consumido duas vezes; estado volta à aventura.
- **Testes:** motores com aleatoriedade injetada, integração personagem/monstro/condições/inventário e cenário completo no navegador.
- **Resultado:** `src/engine/adventure/combat-state.ts` e `combat.ts` acrescentam iniciativa, ordem/rodadas, ataque, ações, ação bônus, reação, deslocamento, Ataques de Oportunidade, dano, CA, defesa, 0 PV, salvaguardas contra a morte, estabilização, morte, vitória, derrota e fuga. Ataques derivam ficha/equipamento/proficiência e CA existente; movimento consome o motor do tabuleiro; PV/condições vivos ficam no ator do runtime e são sincronizados ao `CharacterRecord` após cada comando confirmado. Repetição de `commandId` não duplica efeito.
- **Adversário:** só `monsters.goblin-minion`, auditado no SRD 5.2.1 p. 254, tem adaptador F11; IA aproxima por rota válida e usa ataque legal. Nenhum outro registro pendente do catálogo foi liberado. Arte final pendente não impede tabuleiro nem mecânicas.
- **Aceite validado:** encontros determinísticos cobrem vitória e derrota, com salvaguardas de morte; a interface mostra iniciativa, turno, recursos e histórico; valida alvo, alcance, obstáculo e recurso; movimento/desengajar usa reações; ataque crítico, PV temporários, defesa tipada e cura usam motores existentes; resultado retorna à cena sem mutação feita apenas pela tela.
- **Validação:** `npm.cmd test -- --watch=false` — **615 testes em 66 arquivos aprovados**; `npm.cmd run build` e `npm.cmd run build:pages` concluídos. Bundle inicial 645,62 kB. Permanece aviso preexistente: `miniature-appearance-editor.css` 25,80 kB contra orçamento de aviso 20 kB. `git diff --check` aprovado, somente avisos de normalização LF/CRLF. Chromium em 1440×1000 (desktop) e 390×844 (mobile) percorreu vitória até 0 PV do adversário, conferiu histórico/HP reaberto na ficha e ausência de overflow horizontal; desktop também percorreu derrota até três falhas contra a morte e status de derrota. Capturas: `artifacts/f11-combat-desktop.png`, `artifacts/f11-combat-mobile.png`, `artifacts/f11-combat-defeat-desktop.png`.
- **Limites:** magia e características de classe, criaturas além do Goblin Minion, munição individual e IA tática geral não fazem parte de F11-A; permanecem em F12-A/F13-A. Posição, iniciativa, cena e ledger ainda reiniciam após reload; F18-A implementará save/resume. O build não publica.
- **Conclusão:** combate não depende de mutação direta do tabuleiro nem de resultados calculados apenas na interface. Estado, regras e evidências em [COMBAT.md](COMBAT.md).

### 9. F12-A — Executar magias e habilidades da aventura

- **Objetivo:** tornar utilizáveis no jogo as escolhas e recursos já persistidos.
- **Estado atual:** Concluída no recorte de F12-A.
- **Prioridade:** P0.
- **Dependências:** F06-A, F07-A, F11-A e F15-A.
- **Escopo:** resolver conjuração, alvo/alcance, CD/ataque, consumo de espaços/recursos, dano/cura/condições e recuperação para o conjunto de magias e habilidades efetivamente usado pela aventura MVP. O catálogo completo não precisa ter efeitos executáveis.
- **Aceite:** cada magia/habilidade disponibilizada declara e executa seu efeito; custo é consumido apenas em sucesso de validação; descanso recupera os recursos corretos; magia não implementada não é oferecida como utilizável.
- **Testes:** domínio de custo/alcance/alvo, efeitos, recursos especiais, descanso e regressões do catálogo; combate integrado com fonte determinística.
- **Implementação:** `src/engine/adventure/magic.ts` executa Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark quando escolhas, metadados do catálogo e requisitos correspondem ao perfil auditado. Executa também Second Wind para Fighter. A interface lista escolhas e indisponibilidades, com alcance, alvo, tempo, concentração/duração e recursos. Concentração, dano extra do Hunter’s Mark, salvaguarda para manter concentração, cura, ataque mágico, salvaguarda de magia e recuperação por descanso usam runtime/motores existentes. Exploração integra cura do próprio personagem; conjurações de alvo e habilidades integram-se ao combate.
- **Limites:** são 5 magias executáveis entre 339 registros de magia do catálogo e 1 habilidade de classe. Não há resolução de áreas, componentes materiais, efeitos adicionais, outras características, ressurreição, nem execução genérica do catálogo. As magias escolhidas fora da lista auditada permanecem desabilitadas e explicam o motivo. A cena, o ledger e a concentração não são retomados após reload; F18-A cobre save/resume.
- **Aceite validado:** cada opção utilizável declara e executa efeito testado; erro de validação não consome recurso; conjuração bem-sucedida registra custo uma vez; descanso recupera recurso; efeito não implementado não é oferecido como utilizável.
- **Validação:** `npm.cmd test -- --watch=false` — 622 testes em 67 arquivos; `npm.cmd run build`, `npm.cmd run build:pages` e `git diff --check` aprovados. Chromium desktop 1440×1000 e mobile 390×844 percorreu Fire Bolt (Goblin a 1 PV), Healing Word (4→11 PV e uso gratuito 1→0 persistido), Hunter’s Mark (concentração e dano de força no ataque seguinte), vitória, HP refletido na ficha e ausência de overflow. Desktop também percorreu derrota/morte. Capturas em `artifacts/f12-combat-desktop.png`, `artifacts/f12-combat-mobile.png` e `artifacts/f12-combat-defeat-desktop.png`.
- **Conclusão:** F12-A concluída localmente no recorte de conteúdo executável acima; sem publicação.

### 10. F13-A — Executar criaturas e turnos inimigos

- **Objetivo:** transformar criaturas selecionadas do catálogo em oponentes jogáveis.
- **Estado atual:** Concluída localmente no recorte F13-A; não publicada.
- **Prioridade:** P0.
- **Dependências:** F11-A, F12-A e F15-A.
- **Escopo:** validar Goblin Minion (p. 290), Skeleton (p. 325) e Zombie (p. 343) contra os blocos do SRD; mapear seus ataques simples, movimentos, defesas e Nimble Escape para os contratos de combate; implementar decisões inimigas determinísticas simples. O conteúdo não libera outras criaturas.
- **Aceite:** cada criatura do encontro tem ações válidas, alvo/alcance e dano testados; o inimigo age e encerra o turno; dados não auditados não são expostos como mecânica.
- **Testes:** auditoria de campos apenas das criaturas selecionadas, testes unitários de ação/IA e combate integrado.
- **Implementado:** `buildSupportedCreature` libera uma allowlist de 3/235 perfis (1,28%), verifica os atributos essenciais e mapeia CA, PV, iniciativa, tamanho, deslocamento, ataques/dados/tipos de dano, resistências, imunidades, vulnerabilidades e imunidades a condições suportadas. O tabuleiro permite escolher esses perfis para a posição hostil existente. A IA seleciona alvo vivo e atacável, considera alcance, linha de visão, obstáculos, rota, velocidade, condições e recursos; Goblin pode Desengajar e recuar para arremessar, Skeleton usa Shortbow a distância e Zombie avança para Slam. Os mesmos motores d20, dano/defesas, movimento, runtime e ledger do personagem são reutilizados; turnos incapacitadas são registrados como ignorados e podem ser encerrados. Estado permanece JSON-serializável.
- **Não suportado explicitamente:** os outros 232 blocos; Undead Fortitude; Hide; Multiattack; ações lendárias, reações, magias, voo, escalada, natação, efeitos especiais de ataques e condições originadas por ataque inimigo. O profile continua `pending` no catálogo amplo.
- **Validação executada:** 628 testes em 68 arquivos passaram. Testes integrados cobrem ataque à distância Skeleton, movimento/ataque corpo a corpo Zombie, recuo/ataque à distância Goblin, fim de turno e validação JSON. Chromium real registrou ataque de Shortbow do Skeleton e fim do turno em desktop (1440×1000) e mobile (390×844); combate com Zombie também foi iniciado no mobile, sem overflow horizontal. Evidências: `artifacts/f13-enemy-desktop.png` e `artifacts/f13-enemy-mobile.png`. Build Pages compilou com aviso CSS preexistente do editor de miniaturas (25,80 kB/20 kB).
- **Conclusão:** aceite F13-A atendido no recorte declarado. A interface foi exercitada com perfis à distância e corpo a corpo; Skeleton atacou e encerrou o turno no navegador, e os testes integrados validam também a ação inimiga corpo a corpo de Zombie e a sequência de Goblin. Isso não homologa toda a jornada, viewports adicionais nem o catálogo amplo.

### 11. F14-A — Conversar e interagir com NPCs

- **Objetivo:** permitir diálogo e escolhas com NPCs da aventura.
- **Estado atual:** Concluída localmente em 2026-12-10 no recorte descrito abaixo.
- **Prioridade:** P0.
- **Dependências:** F10-A.
- **Escopo:** nós de diálogo com escolhas, condições e consequências tipadas; acessibilidade por teclado e leitura em mobile.
- **Aceite:** NPCs selecionados da aventura podem ser abordados; cada escolha válida atualiza uma consequência persistente; diálogo inválido/indisponível não avança o estado.
- **Testes:** domínio de grafo e condições, transições e navegador cobrindo mais de um NPC e caminhos.
- **Implementado:** grafo serializável e validado em `src/engine/adventure/dialogue.ts`, com escolhas ramificadas, condições por flags e consequências tipadas. O runtime F15 mantém conversas, flags e eventos no mesmo agregado/ledger; comandos conferem ator, vida/incapacitação, cena, combate, alcance e linha de visão antes de alterar o estado, rejeitam escolhas indisponíveis e são idempotentes. O tabuleiro integra Guia da Clareira (`grove.guide-trust`) no Bosque do Luar e Guardião da Cripta na Cripta Afundada; a confiança concedida pelo Guia habilita uma resposta condicional do Guardião. O estado JSON pode ser transportado para F18-A. Controles têm nomes acessíveis, mensagens anunciadas e alvos de toque de 44 px.
- **Limites desta subfase:** F14-A só altera flags narrativas tipadas e não concede recompensas nem abre portas; F14-B liga algumas flags ao diário de investigação, descrito abaixo. Na implementação original o estado permanecia em memória; F18-A posteriormente acrescentou persistência/restauração dos diálogos e da campanha. Não há editor de conversas nem catálogo aberto de NPCs.
- **Validação:** `npm.cmd test -- --watch=false` — 637 testes em 70 arquivos aprovados; `npm.cmd run build` e `npm.cmd run build:pages` aprovados; Chromium percorreu a abordagem, ramificação e promessa do Guia em desktop (1440×960), trocou de cena e usou a condição para liberar/concluir o Guardião em mobile (390×844). `scrollWidth` mobile = 390 px, sem overflow; nenhum erro de página ou console foi observado. Capturas: `artifacts/f14-dialogue-desktop.png` e `artifacts/f14-dialogue-mobile.png`.
- **Conclusão:** aceite F14-A atendido para os dois NPCs selecionados e o conteúdo atualmente integrado; F14-B é uma subfase separada para diário e mistério.

### 12. F14-B — Investigar pistas e resolver um mistério

- **Objetivo:** ligar evidências a hipóteses, solução e consequências.
- **Estado atual:** Concluída localmente no recorte descrito; não publicada.
- **Prioridade:** P0.
- **Dependências:** F14-A, F10-A e F15-A.
- **Escopo entregue:** runtime serializável para o mistério `mystery.hollow-bell`; diário sem revelação antecipada; seis pistas obtidas por diálogo, exploração e testes de perícia; requisitos para hipóteses de identidade, motivação e localização; consequências de erro/correção. Evidências alternativas existem quando o conteúdo permite.
- **Aceite:** registrar pistas sem duplicação; aceitar solução correta e rejeitar hipótese incompatível; consequências alteram estado do cenário; o mistério pode ser resolvido após salvar e retomar.
- **Testes/evidências:** cobertura de duplicação, origem autenticada, hipóteses ocultas/incompatíveis, tentativa errada recuperável, retentativa de perícia, serialização JSON e consequência; Chromium executou o mistério completo em 1440×960 e 390×844, com quatro pistas, dedução errada, dedução correta e sem erros/overflow. Capturas `artifacts/f14b-journal-first-clue-desktop.png`, `artifacts/f14b-journal-wrong-deduction-desktop.png`, `artifacts/f14b-mystery-resolved-desktop.png` e correspondentes `-mobile.png`.
- **Limite de persistência:** o estado completo sobrevive a JSON stringify/parse e é validado no runtime antes de continuar; gravar automaticamente em LocalStorage e retomar após reload ainda pertence a F18-A.
- **Conclusão:** o mistério obrigatório tem começo, evidências, deduções recuperáveis, solução e consequência idempotentes no estado serializável do runtime, sem softlock. O aceite de retomada foi exercitado por round-trip JSON em testes de runtime; retomada após reload real depende de F18-A.

### 13. F17-A — Integrar recompensas e avanço de nível

- **Objetivo:** recompensar ações e aplicar progressão legal ao personagem.
- **Estado atual:** Concluída.
- **Prioridade:** P0.
- **Dependências:** F06-A, F07-A e F12-A.
- **Escopo:** emitir recompensas idempotentes de XP, itens e moedas em combate, exploração, investigação e objetivo concluído; aplicar limiares de nível e atualizações relacionadas do SRD aos campos e recursos usados pelo MVP.
- **Aceite:** uma recompensa repetida não duplica XP/itens; nível e projeções são recalculados corretamente; o conteúdo MVP permite ao menos um avanço de nível validado.
- **Testes:** limiares e progressões suportadas, idempotência, HP/atributos/espaços/recursos e reabertura do personagem.
- **Conclusão:** recompensas declaradas são aplicadas ao `CharacterRecord` por ledger de IDs; vitória consulta os XP do bloco de criatura no catálogo. Altar lunar, resolução do Eco Sem Nome e objetivo concluído dão XP, e o objetivo também concede 500 CP e uma bolsa de componentes. F16-A adiciona 25 XP idempotentes por vencer o vigia do clímax. A interface permite escolher classe, método fixo/rolado de PV, subclasse no 3º nível e aumentos de atributo em ASI catalogado. `CharacterService.updateProgress` reconcilia proficiências, magias/espaços, equipamentos e recursos antes de persistir; a ficha recompõe os valores após recarga. Efeitos sem consumidor não são simulados.
- **Validação F17-A (2026-12-10):** `npm.cmd test -- --watch=false` — 650 testes em 73 arquivos aprovados; `npm.cmd run build:pages` aprovado com o aviso CSS preexistente de `miniature-appearance-editor.css` (25,80 kB/20 kB); `git diff --check` sem erros. O teste integrado confirma que vitória concede uma vez os XP do perfil no catálogo; Playwright Chromium percorreu os quatro IDs de recompensa declarados (25 combate, 50 exploração, 75 investigação e 150 objetivo), com 500 CP e equipamento, avançou o Guerreiro para nível 2 e recarregou a ficha em 1440×960 e 390×844. A ficha reaberta mostrou nível 2, 300 XP e 20 PV máximos; sem erros de página/console ou overflow horizontal. Capturas: `artifacts/f17-rewards-desktop.png`, `artifacts/f17-progression-desktop.png`, `artifacts/f17-sheet-reload-desktop.png` e `artifacts/f17-sheet-reload-mobile.png`.

### 14. F16-A — Escrever e integrar uma aventura completa

- **Objetivo:** materializar o universo Amandoka Magicka em uma história solo que tenha início, meio e conclusão.
- **Estado atual:** Concluída localmente em 2026-12-10 no recorte descrito; não publicada.
- **Prioridade:** P0.
- **Dependências:** F10-A, F13-A, F14-B, F15-A e F17-A.
- **Escopo:** dados versionados de uma aventura com início, ambientes exploráveis, NPCs, mistério, combate, recompensas, consequência e estado final; manter texto/conteúdo separado do motor.
- **Aceite:** playthrough cobre criação/seleção de personagem, pelo menos dois ambientes distintos, interação com NPCs, resolução de um mistério, um combate completo, recompensa/evolução e conclusão; caminhos de sucesso e falha chegam a estado terminal sem softlock.
- **Testes:** validação estrutural dos dados, referências cruzadas e testes de cenário; E2E de um playthrough inteiro desktop e mobile com perfil isolado.
- **Implementado:** `src/engine/adventure/adventure-content.ts` contém a aventura O Eco Sem Nome em três capítulos, sete objetivos, diálogos/cenas/pistas/recompensas referenciadas, cinco magias, Second Wind, Skeleton suportado e finais. `adventure-validation.ts` cruza referências e rejeita criatura/magia/característica fora das allowlists. `adventure-campaign.ts` mantém objetivos, deduções erradas, eventos idempotentes e estado terminal; a campanha está no agregado F15 serializável. O tabuleiro mostra capítulo/objetivos/desfecho e integra diálogo, Altar, sarcófago, diário, deduções, combate e ficha. Solução correta e vitória concluem sucesso; morte/derrota e fuga concluem falha sem loop. A vitória concede o XP do perfil mais 25 XP de clímax por ID idempotente; junto às recompensas da aventura, o playthrough atingiu 350 XP, nível 2, 500 CP e bolsa de componentes.
- **Validação:** 656 testes em 74 arquivos aprovados. Chromium percorreu os dois ambientes, diálogos, Altar, pistas, hipótese errada recuperável, solução, vitória e nível 2 em execuções independentes desktop 1440×1000 e mobile 390×844; outra execução percorreu derrota terminal também nos dois viewports. A largura documental coincidiu com o viewport (1440/390), sem erros de página/console. Capturas: `artifacts/f16-adventure-success-desktop.png`, `f16-adventure-success-mobile.png`, `f16-adventure-defeat-desktop.png` e `f16-adventure-defeat-mobile.png`.
- **Limites:** o runtime round-tripa por JSON, mas ainda não é salvo/retomado após reload; F18-A trata isso. O perfil de clímax é Skeleton (opções de combate continuam limitadas às três criaturas F13-A); outras criaturas, magias/efeitos não executáveis e arte final continuam indisponíveis sem simulação. Playwright disparou comandos pela API Angular do componente em navegador real; o percurso não operou todos os controles de jogo exclusivamente por clique/teclado, o que permanece na homologação F00-R1.
- **Conclusão:** aceite de conteúdo, integração e finais foi exercitado em navegador; os ledgers de recompensa evitam repetição. A retomada do estado narrativo após reload permanece explicitamente em F18-A.

### 15. F18-A — Salvar e retomar campanha

- **Objetivo:** preservar o estado narrativo e mecânico da aventura por conta local.
- **Estado atual:** Concluída localmente em 2026-12-10 no recorte descrito; não publicada.
- **Prioridade:** P0.
- **Dependências:** F06-A–F17-A, especialmente F16-A; precisa do schema final do estado de jogo.
- **Escopo entregue:** envelope versionado v1 de campanha por conta/personagem/aventura; checkpoint automático de runtime por cena e exploração; restauração de posicionamento, objetivos, diálogos, diário/hipóteses, iniciativa/turnos, condições, concentração, recursos, recompensas e ledgers; reconciliação com `CharacterRecord`; retomada e resumo na biblioteca. Registros malformados/incompatíveis são preservados e bloqueiam sobrescrita; não há migração automática de versões de campanha.
- **Evidência observada:** reload/fechamento e reabertura preservaram movimento, diálogo, pista, dedução incorreta, combate/rodada/ações e uso de Second Wind. Ranger nível 1 foi criado e concluído pelo wizard real, sem pendências; Hunter’s Mark concedida por Favored Enemy foi conjurada em Skeleton durante combate. Reload preservou alvo, concentração, minuto de expiração (60), iniciativa/rodada/turno e apenas um evento de conjuração. Depois do turno inimigo, o segundo uso foi consumido; novo reload manteve o efeito ativo e a magia esgotada, sem evento ou consumo duplicado. Desktop 1440×1000 e mobile 390×844 restauraram a campanha sem overflow ou erros de página. A conclusão de sucesso foi reaberta em desktop e mobile; a falha terminal de uma execução separada foi reaberta em desktop. Segunda conta local teve biblioteca vazia; ao voltar à conta original, as campanhas continuaram listadas.
- **Aceite:** personagem/save são associados por chave account-scoped; envelope incompatível/corrompido não é apagado ou sobrescrito; snapshots recusam versões futuras, cenas alteradas e referências fora da allowlist. Round-trip automatizado cobre concentração e efeito temporário; testes do runtime cobrem expiração por tempo/evento e replay idempotente. A UI atual não oferece controle para avançar o relógio nem para aplicar condição temporária fora dos efeitos suportados; por isso a expiração de condição foi validada no motor, e não disparada em navegador. Não foram validadas todas as larguras nem teclado/acessibilidade, que pertencem a F00-R1.
- **Testes:** 669 testes em 76 arquivos aprovados na validação histórica da fase; regressões cobrem o caso de Ranger antes da conjuração, sincronização dos dois ledgers do uso gratuito e disponibilidade pós-restauração, dano de Hunter’s Mark após JSON restore, round-trip JSON e expiração temporal, além de conteúdo/referências inválidas, isolamento, corrupção e ledger. A auditoria F00-R1 corrigiu a hipótese então registrada: Spellcasting do Ranger começa no nível 1, e duas magias preparadas são obrigatórias nesse nível; ver correções e testes atuais em `SPELLCASTING.md`. Build padrão, Pages e `git diff --check` passaram. Chromium desktop 1440×1000 e mobile 390×844 usados.
- **Conclusão:** os finais de sucesso e falha foram reabertos após reload; Ranger, concentração, recursos e combate também foram retomados após reload. Condições temporárias fazem round-trip e expiram no motor de runtime. F18-A concluída localmente no recorte declarado.

### 16. F00-R1 — Homologar o jogo em desktop e mobile

- **Objetivo:** validar ponta a ponta os fluxos essenciais e as barreiras de uso.
- **Estado atual:** Concluída no recorte automatizado/documentado; WCAG manual integral segue como limitação conhecida, e F05-J artística está no pós-MVP. O smoke test publicado foi executado pela F22-A.
- **Prioridade:** P0.
- **Dependências:** fluxos integrados de F06-A–F18-A; F05-J artística não é gate.
- **Escopo:** testes de navegador de cadastro/entrada local, criação/edição, aventura, pistas, combate, progressão, save/resume e final; operação por teclado, foco, nomes acessíveis, movimento reduzido e estados de carregamento.
- **Aceite:** todos os critérios da checklist abaixo passam em desktop e larguras 320, 390, 768, 1024 e 1440 CSS px; sem overflow que impeça ação, foco perdido, ação sem nome acessível ou erro de console/rede nos fluxos essenciais.
- **Testes:** manter 550 testes atuais, adicionar E2E de jornada completa e isolamento local; inspeção de navegador real desktop/mobile e revisão das capturas pela Criadora.
- **Conclusão:** evidências reais cobrem todas as ações essenciais, sem regressão funcional, e revisão da Criadora registrada.

#### Evidências e achados da auditoria F00-R1 (2026-12-10 a 2026-12-11)

- Ranger nível 1 foi criado pela interface, personalizado, salvo ao avançar, concluído, recarregado e usado para iniciar O Eco Sem Nome. O percurso por controles reais verificou 2 magias preparadas, 2 espaços de 1º círculo e Hunter’s Mark concedida separadamente por Favored Enemy. Movimento até a Guia, conversa e registro de pistas no diário foram exercitados em Chromium desktop. Capturas: `artifacts/f00-ranger-review-desktop.png`, `artifacts/f00-ranger-created-desktop.png`, `artifacts/f00-ranger-library-reloaded.png`, `artifacts/f00-ranger-spells-desktop.png`, `artifacts/f00-adventure-start.png` e `artifacts/f00-adventure-dialogue-clues.png`.
- O seletor de aumentos de atributo de antecedente `+2/+1` descartava a primeira escolha por só gravar quando a escolha pareada já existia. Agora conserva seleções parciais no rascunho e aplica a dupla assim que ambas forem definidas; teste de regressão em `character-creator-page.spec.ts`.
- O nome do personagem era perdido quando idade/altura/peso substituíam o registro de rascunho após a ligação do campo de nome. O wizard agora mantém `nameDraft` explicitamente, sincroniza-o antes de salvar/avançar e restaura-o ao reabrir o rascunho. O teste de regressão e o percurso mobile validaram o nome depois de preencher os campos restantes, avançar e recarregar.
- A regra Ranger nível 1 foi corrigida em `spell-selection.ts`/`spell-slots.ts`; a divergência anterior estava no limite de círculo e no arredondamento de meio-conjurador, não no catálogo. A validação obrigatória de magias não foi desativada; regressões cobrem o registro real de Ranger e as escolhas preparadas.
- Todos os 12 personagens foram criados integralmente usando controles reais do wizard, com escolhas obrigatórias concluídas e sem fixtures/injeção de estado. Logs em `artifacts/f00-class-{bard,cleric,druid,fighter,paladin,ranger,monk,barbarian,rogue,sorcerer,warlock,wizard}.log`; capturas `artifacts/f00-class-*-complete.png`. O pacote inicial de Monge havia escolhido ferramenta pelo ID estável do catálogo, mas o resolvedor aceitava somente o nome. `starting-equipment.ts` agora aceita ID e nome legado, com regressão; catálogo corrigido também para salvaguardas de Monge (Força/Destreza, SRD 5.2.1) em `proficiencies.spec.ts`.
- Edição por interface, salvamento, retorno à biblioteca, reabertura e reload mantiveram o nome alterado do Ladino: `artifacts/f00-class-rogue-edit.log` e screenshot da sessão. Causa: carregamento do personagem selecionado não sincronizava `nameDraft`; correção e teste em `character-creator-page.spec.ts`.
- Fluxos do criador, editor de aparência, biblioteca e tabuleiro foram medidos em 320, 768 e 1024 CSS px: `documentElement.scrollWidth` coincidiu com viewport. O fluxo integral de aventura já havia sido verificado em 390×844 e 1440×1000. Evidências atuais: `artifacts/f00-creator-{320,768,1024}.png`, `f00-editor-{320,768,1024}.png`, `f00-library-{320,768,1024}.png`, `f00-board-{320,768,1024}.png`.
- Teclado real: Tab moveu foco ao controle nomeado “Corpo”, com outline visível de 2 px; Enter ativou a opção. Botões visíveis do editor tinham nomes acessíveis; configuração `prefers-reduced-motion: reduce` removeu animação. Isso cobre os controles exercitados, não constitui auditoria WCAG completa. A falha de carregamento do catálogo exibiu mensagem e retry após recuperação de rede abriu o criador sem reload (`artifacts/f00-network-audit.log`, `f00-network-recovery.png`).
- Isolamento entre contas já havia sido comprovado pelo teste de UI F18-A, que não foi repetido nesta sessão por ausência de alteração no escopo de isolamento. A persistência local usa escopo de conta/personagem e dados de navegador; não equivale a autenticação ou sincronização remota.
- Codificação: teste de regressão anterior cobre os 87 rótulos corrigidos de `pt-BR`; esta revisão removeu sequências UTF-8 mal decodificadas de pontuação nos catálogos de classes, talentos, espécies, subclasses, equipamentos, monstros e magias. O teste em `catalog-localization.spec.ts` percorre todas as categorias do manifest e rejeita caracteres de controle indevidos. “Âmbar” em `miniature-components.json` foi conferido como palavra legítima, não mojibake.
- O retry de carregamento do catálogo revelou promessa rejeitada retida em cache. `CharacterService` agora descarta a promessa falha para permitir nova tentativa; regressão em `character.service.spec.ts` e confirmação por falha/recovery via navegador.
- O aviso de orçamento CSS do editor de aparência foi eliminado sem elevar o limite: regras duplicadas/sobrescritas e seletores sem elemento correspondente removidos de `miniature-appearance-editor.css`; arquivo reduzido de 26.172 para 20.113 bytes, abaixo do orçamento de 20 kB reportado. Capturas do editor nos três viewports estão acima. A revisão de F05-J continua separada.
- Workflow Pages atualizado para executar `npm test -- --watch=false` antes de `npm run build:pages`. Build e suíte passaram localmente. Uma simulação local serviu `404.html` como fallback da rota direta, carregou shell, bundle e manifest (200) e deixou a guarda redirecionar a sessão visitante. Naquele registro ainda não havia execução remota; F00-R1-CI-VERIFY posterior comprova a CI verde sem deploy. Smoke test do domínio publicado e publicação permanecem fora desta homologação.
- Validação final: `npm.cmd test -- --watch=false` — 678 testes em 76 arquivos; builds `npm.cmd run build` e `npm.cmd run build:pages` passaram sem aviso de orçamento CSS; `git diff --check` passou com somente avisos de normalização LF/CRLF. Nenhum erro de console/overflow nos fluxos de navegador exercitados.
- **Critérios desta retomada:** criação completa 12/12 classes — cumprido; editar/salvar/reabrir — cumprido; larguras 320/768/1024 nos fluxos criador/editor/biblioteca/tabuleiro e 390/1440 no playthrough — cumprido no recorte documentado; teclado/foco/nomes/reduced-motion — cumprido para controles exercitados, auditoria WCAG integral não alegada; isolamento — evidência F18-A anterior reutilizada; persistência e falha transitória de rede — cumpridos; build/rotas Pages local — cumpridos por build e fallback simulado; CI remoto — concluído posteriormente no run 48857352624 sem deploy; aviso CSS — corrigido sem alterar orçamento; localização/regra — corrigidos com regressões; suíte/builds/diff-check — cumpridos.
- **Ainda não homologado:** smoke test da versão publicada (reservado para F22-A, não executado); auditoria abrangente de acessibilidade e todos os fluxos em cada uma das cinco larguras; homologação artística F05-J. A ausência de artes não bloqueou mecânicas. F22-A não foi iniciada.
- Chromium mediu o início da aplicação nas larguras 320, 390, 768, 1024 e 1440 CSS px: document/body mantiveram a largura do viewport, `main` estava visível e nenhum erro de página ocorreu. A tecla Tab moveu o foco para o link de início nomeado. Em 390 px, o nome foi digitado pelo campo real do criador, manteve-se após avançar e a largura do documento continuou 390 px. Isso não substitui percorrer todas as ações/jornadas em cada largura nem a inspeção integral de acessibilidade.
- A checagem de codificação encontrou 87 rótulos do locale `pt-BR` com `?` literal substituindo acentos; foram corrigidos. Um teste de regressão impede placeholders `?` nas traduções e verifica “Surto de Ação” e “Ancestralidade Dracônica”; a interface atualizada exibiu corretamente os doze nomes de classe.
- Dois playthroughs Chromium pelos controles reais chegaram a estado terminal: desktop concluiu a investigação, recebeu 150 XP/500 CP/equipamento, conjurou Hunter’s Mark (concentração em Skeleton, minuto 60), venceu o encontro (75 XP) e a aventura terminou em sucesso; no mobile 390×844, a mesma jornada investigativa terminou em derrota após as salvaguardas contra a morte, sem recompensa de clímax. Evidências: `artifacts/f00-combat-terminal-ui.png` (sucesso desktop), `artifacts/f00-mobile-combat-terminal-ui.png` (derrota mobile), mais `f00-crypt-dialogue-clues.png` e `f00-deduction-ui.png`.
- Validação final: 673 testes em 76 arquivos aprovados; builds `npm.cmd run build` e `npm.cmd run build:pages` aprovados; `git diff --check` aprovado (avisos de normalização LF/CRLF). Um par de builds concorrentes falhou com `EBUSY` ao copiar assets para `dist`; ambos foram repetidos em sequência e passaram. As builds mantêm aviso do orçamento de `miniature-appearance-editor.css` (25,80 kB contra 20 kB); pertence ao editor visual e permanece pendente sem alteração para manter F05-J separada.
- **Ainda não homologado:** edição/reabertura de personagem por UI, conclusão de personagem nas 12 classes (as 12 opções foram selecionadas, mas não concluídas), jornadas em todos os viewports além do início nas cinco larguras e das jornadas em 390/1440 px, navegação por teclado para todos os fluxos, reduced-motion, isolamento entre contas validado novamente, console/rede integral, CI/rotas/assets Pages e revisão da Criadora. O F05-J continua separado como homologação artística; sua pendência não invalida a mecânica já exercitada.

### Evidência de pré-publicação

- CI remoto [run 48872011328](https://github.com/AmandokaMagicka/AmandokaMagicka.github.io/actions/runs/48872011328), evento `push`, `success`, commit `72452fac1fe6fee117e4669111032db03fa0cb2f`; passaram instalação, Chromium, suíte, builds padrão/Pages e Playwright. O percurso E2E incluiu a F05-J em 1024 e 390 CSS px.
- Validação local: 725 testes/77 arquivos; builds padrão e Pages sequenciais; `node --check` e `git diff --check` aprovados. Bundle inicial 647,52 kB; sem aviso CSS.

### 17. F22-A — Preparar e publicar a entrega do MVP

- **Objetivo:** garantir que a versão validada do MVP seja a que chega ao GitHub Pages.
- **Estado atual:** **Concluída** em 2026-12-11 após CI, publicação e smoke test.
- **Prioridade:** P0.
- **Dependências:** F00-R1.
- **Escopo entregue:** suíte automatizada e build Pages no workflow; fallback 404; commit de release identificável; publicação autorizada no GitHub Pages; registro de evidências e smoke test pós-publicação.
- **Aceite:** CI bloqueia deploy se testes ou build falharem; workflow publica somente artefato validado; rota de jogo funciona em navegação direta/reload no domínio Pages; smoke test confirma assets e ausência de erro crítico.
- **Testes:** execução do workflow em branch autorizada, verificação de artifact/404, teste HTTP e navegador da versão publicada.
- **Conclusão:** CI, publicação e smoke test da versão `v0.1.0-mvp` concluídos. F05-J artística não foi aprovada e ficou fora dos gates do MVP por decisão expressa da Criadora.

## Matriz de dependências

| Entrega | Dependências diretas |
|---|---|
| F05-J | F04-J |
| F06-A | F04-J, F03-H, F05-H |
| F07-A | F06-A, F04-F |
| F08-A | F05-H, F06-A |
| F09-A | F08-A, F06-A, F03 |
| F10-A | F08-A, F09-A |
| F15-A | F03-E/F, F06-A, F09-A |
| F11-A | F06-A, F07-A, F08-A, F09-A, F15-A |
| F12-A | F06-A, F07-A, F11-A, F15-A |
| F13-A | F11-A, F12-A, F15-A |
| F14-A | F10-A |
| F14-B | F14-A, F10-A, F15-A |
| F17-A | F06-A, F07-A, F12-A |
| F16-A | F10-A, F13-A, F14-B, F15-A, F17-A |
| F18-A | estado integrado de F06-A–F17-A, especialmente F16-A |
| F00-R1 | Fluxos integrados de F06-A–F18-A |

| F22-A | F00-R1 |

### Caminho crítico

F06-A → F07-A → F08-A → F09-A → F10-A → F15-A → F11-A → F12-A → F13-A; em paralelo, F10-A → F14-A → F14-B e F06-A/F07-A/F12-A → F17-A; os ramos convergiram em F16-A → F18-A. F00-R1 e F22-A foram concluídas no recorte aprovado do MVP.

F05-J foi formalmente transferida ao pós-MVP e não é gate de publicação. Sua homologação continua pendente e a transferência não aceita as bases, proporções, encaixes ou outras artes existentes.

Há três ramos que convergiram em F16-A: F13-A pelo combate; F10-A → F14-A → F14-B para NPCs/investigação; e F06-A/F07-A/F12-A → F17-A para recompensas/evolução. F16-A, F18-A, F00-R1 e F22-A foram concluídas no recorte do MVP. A expansão artística F05, os editores F19/F20 e a plataforma social não estão no caminho crítico e constam no backlog pós-MVP.

#### Homologação em produção F22-A (2026-12-11)

| Verificação | Resultado | Evidência e limite |
|---|---|---|
| Workflow Pages | **Sucesso** | [Run 48873469740](https://github.com/AmandokaMagicka/AmandokaMagicka.github.io/actions/runs/48873469740), evento `push`, commit `5e87c6207c4441553beb8fb6a390bac880a5b549`. Suíte, build Pages, fallback SPA e deploy passaram. |
| Site e artefato | **Sucesso** | `https://amandokamagicka.github.io/` respondeu 200. JS (557.506 bytes) e CSS (90.010 bytes) publicados retornaram 200 e têm SHA-256 idêntico ao build local validado. |
| Jornada desktop/mobile | **Sucesso** | Playwright percorreu em 1440×960 e 390×844 criação/acesso de conta local, personagem, ficha/inventário/equipamento, O Eco Sem Nome, exploração, diálogo, pistas, combate, recompensa, edição e save/resume. Sem overflow ou erro de página; Axe sem violações nos estados percorridos. |
| Personalização F05-J | **Sucesso técnico; arte não aprovada** | Editor, bases e composição, importação/exportação de aparência e PNG com/sem moldura percorridos em 1024 e 390 px. Isso não equivale a homologação artística; F05-J está no pós-MVP. |
| Rotas diretas/reload | **Sucesso** | Rota autenticada de tabuleiro abriu diretamente e permaneceu após reload. GitHub Pages respondeu com status HTTP 404 no fallback SPA, servindo `404.html`; aplicação resolvida a rota e retomou a campanha. |
| Rede/console | **Sucesso no smoke executado** | Home 1440/390 px: HTTP 200, assets estáticos 200, sem erros de console/página, recursos HTTP inválidos ou falhas de rede. Fluxo completo não mostrou exceções JavaScript. |
| Capturas | **Registradas localmente** | Arquivos `artifacts/f22-production-*`, ignorados pelo Git conforme regra de capturas locais. |

O commit `5e87c6207c4441553beb8fb6a390bac880a5b549` publicou o código `v0.1.0-mvp`; o tag de release aponta para esse commit. A homologação F05-J continua pendente por decisão da Criadora e não certifica as artes.

## Riscos e bloqueios

| Risco | Efeito | Resposta planejada |
|---|---|---|
| Não há ciclo de jogo nem estado de campanha | Sem isso, nenhuma aventura pode ser jogada ou retomada; F18 permanece bloqueada | Definir o agregado de jogo em F06 e manter um estado canônico entre motor/UI/save |
| Regras/catalogação tratadas como sistema executável | Erro de combate, magia ou progressão apesar de catálogos e testes isolados | Executar somente o recorte usado na aventura e auditar cada campo mecânico desse recorte contra SRD 5.2.1 |
| LocalStorage/conta local confundidos com segurança remota | Falsa promessa de autenticação, recuperação ou proteção contra edição no dispositivo | Declarar escopo local; não alegar sincronização; backend e mudanças de política exigem decisão/autorização separada |
| Arte modular atual não está visualmente fechada | Encaixes incorretos ou aparência inconsistente em personagens | Concluir F05-J com navegador real e aprovação; usar só combinações compatíveis disponíveis |
| F05-J artística adiada | A diversidade e integração de arte permanecem limitadas | Manter a homologação no backlog pós-MVP; não considerar artes existentes aprovadas |
| Orçamento CSS do editor excedido | Crescimento do bundle/folha e manutenção do editor | Acompanhar durante F05-J; reduzir somente se melhorar o fluxo sem refatoração fora de escopo |
| Cobertura de homologação não exaustiva | A matriz ainda identifica combinações de viewport/teclado que não foram percorridas integralmente | Manter as lacunas documentadas no backlog e não alegar validação além das evidências registradas |
| Escopo cresce para editor, arte e plataforma social | Adia a experiência central do MVP | Congelar MVP no conjunto F05-J–F18-A; mover expansões para pós-MVP |

F18-A persiste o runtime e a campanha em snapshots versionados; não há migração entre versões, apenas rejeição preservadora de payload incompatível. Concentração foi retomada em navegador e os estados temporários são cobertos pelo motor; a UI atual não expõe relógio para acionar a expiração em navegador. A matriz de cobertura e as limitações mecânicas continuam documentadas; não são gates adicionais de publicação para o escopo aprovado do MVP.

## Checklist de homologação

Os itens abaixo são gates da entrega integrada. F16-A validou a jornada narrativa e F18-A validou a retomada; as verificações automatizadas documentadas foram concluídas; a auditoria WCAG manual integral continua fora da homologação executada.

- [x] Criar, personalizar, editar e salvar personagem; reabrir os mesmos dados (12/12 classes completas; edição do Ladino confirmada após reload).
- [x] Entrar na aventura com um personagem válido e estado inicial determinístico (fixture de personagem preparada por API de teste no playthrough F16-A).
- [x] Explorar cenas distintas em desktop e mobile; mover tokens e interagir com objetos.
- [x] Conversar com NPCs; descobrir pistas e solucionar o mistério; consequências aparecem no estado.
- [x] Concluir combate com iniciativa, turnos, ações, rolagens, dano, efeitos e finais coerentes em vitória/derrota.
- [x] Receber XP e recompensas de aventura sem duplicação; aplicar avanço ao nível 2 e verificar ficha durante a sessão.
- [x] Salvar durante aventura, fechar/recarregar e retomar movimento/mapa, diálogo, pista, tentativa de dedução, combate ativo, uso de recurso, recompensa e avanço de nível.
- [x] Retomar durante concentração e confirmar alvo/duração/turno/consumo sem duplicação em desktop/mobile; condição temporária faz round-trip e expira uma vez nos testes do runtime. A UI atual não oferece controle para avançar o relógio e acionar a expiração temporal no navegador.
- [x] Concluir e retomar os finais de sucesso e falha sem softlock; reabrir o save terminal sem repetir recompensa.
- [x] Confirmar isolamento de personagens e campanhas entre duas contas locais no mesmo navegador.
- [ ] Percorrer todos os fluxos essenciais em viewports 320, 390, 768, 1024 e 1440 CSS px. (Playwright percorreu criação/edição/reabertura/exploração/diálogo em 320/768/1024 nesta retomada; falta combate, recompensa, retomada e final nessas larguras, além de repetir os trechos ausentes em 390/1440.)
- [ ] Percorrer todas as ações por teclado e conferir foco, nomes de controles, mensagens de erro e movimento reduzido. (Tab/Enter, foco, nomes, Axe e reduced-motion passaram nos estados documentados; falta cobrir combate/conjuração/save-resume e auditoria manual.)
- [x] Obter suíte automatizada e build Pages verdes no CI; recarregar rotas diretas e verificar assets publicados. (Execução remota da branch de homologação e publicação Pages documentadas no registro F22-A.)
- [~] Revisão visual final da Criadora: F05-J foi transferida para pós-MVP por decisão expressa. As artes continuam sem aprovação e não bloquearam a publicação.

## Backlog pós-MVP original (registro histórico; plano ativo acima)

Esta lista foi preservada da auditoria do MVP em 2026-12-11. A ordenação atual de v0.2.0–v1.0.0, dependências e tarefas executáveis é a seção no início deste documento; itens F05/J/F19/F20/F21 aqui não formam um backlog concorrente nem sobrepõem as versões novas.

| ID/área | Expansão fora da primeira entrega |
|---|---|
| F01-R3/R5 e perfil | Concluir acabamentos visuais, coleções, conquistas de campanha, histórico, apresentação e preferências avançadas; não inventar progresso antes da integração com jogo. |
| F02-R3/R4 | Refinar a mesa 3D, animações, áudio e classificação visual além do rolador funcional necessário. |
| F05-J e F05 posterior | **Homologação artística F05-J formalmente transferida para pós-MVP e continua sem aprovação da Criadora.** Retomar a avaliação das composições atuais ou produzir/substituir cabeças e camadas faciais registradas por base; variantes adicionais de olhos/cabelos, marcas para espécies, barba, maquiagem, roupas, armaduras, armas, escudo e acessórios. Bases pequenas/grandes, múltiplas perspectivas, estudos de cabeças completas e variantes não são conteúdo implementado ou aprovado. |
| F07/F12/F13 | Lojas, crafting, efeitos de todo o catálogo de itens/magias e IA tática avançada; o MVP implementa somente o recorte usado pela aventura. |
| F14/F16 | Relações complexas, campanhas longas, histórias múltiplas, conteúdo ramificado extenso e mais aventuras. |
| F19 | Editor visual de mapas. |
| F20 | Editor de campanhas. |
| F21 | Transferência/backup de campanhas e ferramentas de importação/exportação além do personagem existente. |
| F22 | Comunidade, compartilhamento e funcionalidades online/multiplayer. |
| Fundação/contas | Backend, login remoto, sincronização entre dispositivos, recuperação de conta e identidade global; requer autorização de segurança/privacidade. |
| F03/catalogs | Auditoria linha a linha e execução mecânica de todo o catálogo de 867 registros, em vez do recorte explicitamente selecionado para o MVP. |

F06-A, F07-A, F08-A, F09-A, F10-A e F15-A foram concluídas localmente em 2026-12-08; F11-A, F12-A e F13-A em 2026-12-09; F14-A/B, F17-A, F16-A e F18-A em 2026-12-10. A fotografia de prontidão após F18-A era 74,50%, com 5/5 pontos de persistência. A auditoria F00-R1 elevou o cálculo a **75,50%** ao aumentar o crédito de homologação integrada de 30% para 40%. A F00-R1 segue parcial; o próximo item de caminho crítico após completar seus gates é **F22-A**, ainda não iniciada. Nenhuma alteração foi publicada. F05-J permanece separada como homologação artística.

## Fechamento da retomada F00-R1 (2026-12-11)

### Registro histórico — fechamento local F00-R1 (79,00%, antes de F09-B)

O checklist e a matriz residual abaixo registram sessões F00-R1 anteriores à F09-B. Esta fotografia histórica foi superada pela conclusão F22-A no início do documento. Naquele momento, o cálculo era 97,25%; F05-J foi posteriormente retirada do gate e transferida ao pós-MVP, sem aprovação artística.

### Critérios desta retomada e evidência

| Critério | Resultado nesta execução | Evidência/limite |
|---|---|---|
| Jornada da aventura em 320/768/1024 px | **Cumprido** | O Playwright parametrizado, usando controles reais, criou o Guerreiro e equipou arma/armadura pela ficha; percorreu pistas, dedução, combate ativo, ataque, salvamento/retomada, recompensa, nível 2 e conclusão de sucesso. `scrollWidth` correspondeu à viewport em cada estágio. Capturas `artifacts/f00-e2e-{clues-grove,deduction,combat-active,combat-resumed,victory-reward,campaign-success}-{320,768,1024}.png`. |
| Trechos restantes e largura adicional (390/1440 px) | **Cumprido** | O mesmo fluxo integral de sucesso/retomada passou também em 390 e 1440 px. O caminho de derrota previamente homologado em F16-A foi reutilizado sem repetição: `artifacts/f16-adventure-defeat-mobile.png` e `artifacts/f16-adventure-defeat-desktop.png`. |
| Teclado, ordem de foco, nomes e acessibilidade | **Cumprido no escopo automatizado** | Investigação e ações de combate são acionadas por Enter/Espaço; o teste percorre Tab/Shift+Tab entre ataques, confirma ordem natural, nome acessível e outline visível; salvar/retomar pela biblioteca usa Enter. Axe WCAG 2.0/2.1 A/AA retornou zero violações em início, conta, criador/revisão, exploração, dedução, combate ativo/após ação/retomada/vitória e final retomado em cinco larguras. Isso não substitui auditoria manual com tecnologia assistiva. |
| Corrigir defeitos reproduzidos | **Cumprido** | No novo estado de investigação, Axe encontrou `label-content-name-mismatch`: o `aria-label` de uma ação direta de objeto não continha seu texto visível. O atributo redundante foi removido e o nome vem do próprio texto. No histórico de combate, Axe encontrou região de rolagem sem acesso por teclado; a lista agora tem `tabindex="0"`. Regressões em `adventure-board-page.spec.ts`; Axe passou nos estados novos em todas as larguras. |
| Separar CI de publicação | **Implementado localmente; execução remota pendente** | `.github/workflows/ci.yml` roda testes, builds padrão/Pages e Playwright em PR ou dispatch; não tem permissões/etapas de deploy. `.github/workflows/pages.yml` continua sendo o workflow separado de publicação. Não houve push, dispatch remoto ou publicação nesta sessão. |
| Reutilizar verificações comprovadas | **Cumprido** | A criação completa das 12 classes, isolamento entre contas, rede/retry, regra Ranger e rota 404 simulada foram reutilizados dos registros anteriores; não foram repetidos. A matriz atual exercitou Ladino nos três novos viewports. |
| F05-J | **Mantida separada** | Permanece pendente de homologação artística pela Criadora. Nenhuma decisão estética foi presumida nesta execução. |
| Testes/build/diff | **Cumprido** | `npm.cmd test -- --watch=false`: **681 testes/76 arquivos aprovados**. `npm.cmd run build` e `npm.cmd run build:pages` aprovados, sem aviso CSS. O Playwright `tools/f00-responsive-e2e.cjs --matrix` passou em 320/390/768/1024/1440; `node --check tools/f00-responsive-e2e.cjs` e `git diff --check` passaram. |

## F00-R1-ACC-01 — critérios comprovados (2,00 pp concluídos)

| Critério | Resultado | Evidência e limite |
|---|---|---|
| Criar conta, entrar, sair e restaurar sessão | **Cumprido** | tools/f00-responsive-e2e.cjs --account-matrix percorreu cadastro, login, logout, recarga e restauração por controles reais em Chromium 1024×900 e 390×900; logout com falha de remoção manteve a sessão e mostrou alerta, e a nova tentativa concluiu a saída. |
| Guarda de rotas e URL direta | **Cumprido** | Sem sessão, acesso direto a /personagens, ficha, tabuleiro e criação redirecionou para a raiz, sem página em branco; após login, a restauração persistiu no reload. |
| Isolamento de personagens, campanhas, inventários e dados | **Cumprido por evidência combinada** | O fluxo atual comprovou troca entre duas contas locais e manteve ambos os registros. Evidência F06: segunda conta não vê personagens; F07: isolamento de inventário/economia; F18: campanha ausente na segunda conta e restaurada na primeira. O histórico de rolagens agora também tem namespace por conta, coberto por teste parametrizado. As verificações foram reutilizadas, sem repetir o playthrough. |
| Dados JSON inválidos, envelopes futuros e corrupção | **Cumprido** | A UI mostrou mensagens para JSON malformado e versão futura; os valores brutos permaneceram idênticos e não foram substituídos. Restaurar o registro permitiu login posterior. Testes unitários cobrem também perfil e personagens. |
| Armazenamento indisponível e falha de escrita | **Cumprido** | Playwright bloqueou a leitura do catálogo local e observou mensagem recuperável, sem erro de página; testes confirmam que falha de escrita não ativa conta e que falhas de perfil/personagem preservam o registro anterior. |
| Não sobrescrever silenciosamente e mensagens recuperáveis | **Cumprido** | accountStore usa leitura não destrutiva, rejeita registros inválidos/incompatíveis e interrompe gravação. Logout só troca a sessão ativa após persistir a remoção; falha mantém a conta visível e oferece nova tentativa. |
| Escopo local e sem backend | **Cumprido** | Nenhum serviço remoto ou autenticação de servidor foi adicionado. Saves continuam locais ao perfil do navegador; limpar dados do site ainda pode removê-los e não há sincronização/recuperação remota. |

| Testes, builds e diff | **Cumprido** | npm.cmd test -- --watch=false: 725 testes em 77 arquivos; --account-matrix passou em 1024 e 390 px; node --check passou. npm.cmd run build e npm.cmd run build:pages passaram sequencialmente, bundle inicial 647,52 kB, sem avisos. git diff --check saiu com código 0; Git apenas alertou que CRLF será normalizado em arquivos LF. |
### Decomposição histórica dos pontos restantes antes de F22-A

Os pesos não mudaram. Esta fotografia anterior à publicação registrava **97,25/100** e um déficit de **2,75 pontos** para F05-J. O registro é histórico e foi supersedido: esses pontos foram transferidos para pós-MVP por decisão expressa da Criadora, sem redistribuição ou aprovação artística.

| ID e pacote; crédito restante | Tipo, prioridade e dependências | Trabalho/funcionalidade que falta e aceite objetivo |
|---|---|---|
| **F05-J — homologação artística (2,75 pp históricos)** | Transferida para pós-MVP; sem aprovação; não é gate de publicação | Quando retomada por direção futura da Criadora, revisar as composições atuais e decidir se aceita ou solicita alteração. Este registro não converte capturas/CI em aprovação. |

### Ordem até 100% e fronteiras de escopo

1. **F05-J:** próxima tarefa, homologação visual independente pela Criadora. Arte nova não bloqueia mecânicas, mas o pacote visual ponderado não chega a 100% sem esta decisão.
2. **F22-A:** somente após F00-R1 e com autorização; workflow Pages, publicação e smoke test do domínio. Não iniciada nesta sessão.

Cobertura efetiva declarada: **5/339 magias** executáveis, **3/235 perfis de criatura** executáveis e, entre as características de classe de nível 1–2 catalogadas, **5 executáveis ou parcialmente executáveis**: Second Wind, Action Surge, Cunning Action (Dash/Disengage; Hide indisponível), Expertise de Ladino e Hunter’s Mark/Favored Enemy. Quatro recursos adicionais de classe são reconciliados/persistidos sem efeito ativo completo: Channel Divinity, Wild Shape, Monk’s Focus e Sorcery Points. As demais características auditadas têm indisponibilidade e motivo explícitos na ficha. Assim, 334 magias e 232 criaturas, além de traits não mapeados (incluindo efeitos de área, Multiattack e Undead Fortitude), continuam explicitamente indisponíveis; ver `SPELLCASTING.md` e `COMBAT.md`. Implementar os catálogos completos não é requisito de O Eco Sem Nome. IA tática geral, características de classe após nível 2, novas aventuras, editor F19/F20, sincronização online, arte adicional e comunidade são P2 e permanecem no backlog pós-MVP.

### Próxima execução e bloqueios verificáveis

A próxima tarefa concreta é **F05-J — homologar a personalização visual mínima**, mediante revisão e decisão artística da Criadora. F00-R1-CI-VERIFY foi concluída pelo run [48857352624](https://github.com/AmandokaMagicka/AmandokaMagicka.github.io/actions/runs/48857352624); F22-A e o smoke test no domínio publicado permanecem fora desta sessão e dependem de autorização própria.
