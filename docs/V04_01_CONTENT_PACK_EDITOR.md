# V04-01 — Editor comum de pacotes Homebrew

**Estado:** implementação concluída localmente em 15/12/2026. Nenhum commit, push ou publicação.

## Implementação

- A rota autenticada `/pacotes` usa a identidade Arcano Onírico, navegação e componentes compartilhados. A biblioteca separa visualmente o SRD oficial (somente leitura, 872 registros) dos pacotes personalizados da conta local.
- A autoria é feita por formulários nos modos Padrão e Avançado. Nome, versão, tipo, autoria, descrição, licença, atribuição e proveniência estão disponíveis no fluxo guiado. Avançado acrescenta compatibilidade, dependências com versão exata, conflitos e campos simples de metadados.
- A proveniência é preservada como `metadata.provenance` (`documentId`, `reference`, `section`, `page`), usando metadados JSON inertes já aceitos pelo schema V0.2. Nenhum código ou JSON bruto é executado ou solicitado.
- Criar usa identidade UUID v4. Editar e renomear geram nova release imutável sob o mesmo ID; duplicar cria novo ID e copia o conteúdo disponível; arquivar/restaurar altera somente o estado de gerenciamento. Salvar, fechar e reabrir usa a biblioteca local. Personagens, campanhas, saves e sidecars de vínculos continuam apontando para suas versões exatas, sem migração ou regravação.
- Exportação produz somente o pacote no schema V0.2, verifica limite de 3 MiB e faz parse/validação de round-trip antes do download. A exportação não inclui o wrapper local de arquivamento.
- A identidade reservada do SRD é sempre recusada em gravação pessoal. O adaptador oficial continua sendo a fonte dos 872 registros; os dados oficiais não são copiados para a biblioteca local.
- `LocalContentPackService` persiste em `amandoka-magicka.local-content-packs.<scope>`, usando `LocalStorageService.inspect`, escrita account-scoped e bloqueio exclusivo já disponível. Dados inválidos ou de versão incompatível permanecem preservados para inspeção. A recuperação é explícita: arquiva os bytes originais em uma chave local de recuperação antes de criar uma biblioteca vazia.
- O pipeline de schema/validação V0.2 e `resolveContentPackSet` são reutilizados. A estrutura do pacote precisa ser válida para salvar; dependências indisponíveis permanecem declaradas e recebem diagnóstico de resolução. Dependências do SRD resolvidas pelo pacote builtin não exibem mais um diagnóstico obsoleto de indisponibilidade. Nada é ativado pela biblioteca e efeitos permanecem sem execução mecânica.
- A tela é responsiva; estados de foco visíveis, controles operáveis por teclado, controles com dimensões acessíveis e `prefers-reduced-motion` são preservados. Não foram adicionados assets, dependências ou serviços externos.

## Validação e evidências

- `local-content-pack.service.spec.ts`: **9 testes** cobrem criação/reabertura/exportação round-trip, versões imutáveis e pins de personagem/campanha, duplicação/arquivamento, isolamento por conta, SRD protegido, recuperação com cópia bruta, pacote inválido, dependência oficial resolvida e diagnóstico de dependência indisponível sem ativação.
- Suíte completa: **102 arquivos e 917 testes aprovados**. A baseline V03-05 era 908 testes; esta etapa acrescenta os nove testes do serviço.
- `npm.cmd run build:pages -- --output-path dist/v04-01-pages`: concluído em diretório isolado, sem avisos de compilação; bundle inicial 568,33 kB.
- `tools/v04-01-content-pack-e2e.cjs`: fluxo real de navegador passou nos modos Padrão e Avançado, incluindo salvar/fechar/reabrir, criar release, duplicar, download JSON, arquivar/restaurar, compatibilidade, dependência SRD, conflito e metadados simples. Sem erros de página ou console.
- Viewports verificados no editor e na biblioteca, nos dois modos: desktop 1440 px, tablet 768 px, mobile 390 px e mobile estreito 320 px. Sem overflow horizontal. Axe não registrou violações nos estados de editor desktop, pacote salvo desktop e biblioteca mobile com movimento reduzido. O teste também verifica foco por teclado, `prefers-reduced-motion` e duração de animação reduzida a zero.
- Relatório automatizado e capturas reais ficam localmente em `artifacts/v04-01/`: `report.json`, `library-desktop.png`, `package-desktop.png`, `editor-advanced-desktop.png`, capturas de biblioteca nos quatro viewports e `library-mobile-reduced-motion.png`. Esses artefatos não foram versionados.
- O build utilizou `dist/v04-01-pages`; nenhum diretório de build/evidência foi compartilhado com a V03-06. Os arquivos da etapa passaram por validação UTF-8 estrita e `git diff --check` sem erros de whitespace.

## Limites e próxima tarefa

Esta etapa edita metadados comuns do pacote; editores de registros tipados são V04-02 e a DSL de efeitos é V04-03. Importação de arquivo, ativação de pacote e execução mecânica Homebrew continuam fora do escopo. A V03-06 mantém seu estado independente: preparação técnica/documental concluída e homologação humana pendente de decisão da Criadora. **V04-02 é a próxima tarefa disponível na sequência Homebrew.**

## Isolamento e integração

A implementação está no branch `codex/v04-01`, no worktree `D:\Dev\amanda\AmandokaMagicka-v04-01`, montado com a implementação local preexistente da V0.2 e V03-01 a V03-05 necessária à compilação. A cópia principal foi mantida separada. O build e as evidências usam `dist/v04-01-pages` e `artifacts/v04-01/`. Nenhuma integração ou merge foi iniciado; o ponto de divergência descoberto e ainda não resolvido está descrito abaixo. Não houve commit, push ou publicação.

Durante a execução, a sessão paralela atualizou no diretório principal `docs/V03_06_BEGINNER_VALIDATION.md`, `tools/v03-06-demo-launcher.cjs` e a linha V03-06/trecho de sequência em `docs/ROADMAP.md`. A cópia isolada mantém o snapshot anterior desses três arquivos. A atualização principal registra um achado Axe moderado `heading-order` e altera os resultados/harness da preparação; o estado de V03-06 continua **preparação técnica/documental concluída, homologação humana pendente**. Esses arquivos não foram copiados, sobrescritos nem revertidos. Na integração futura, preserve as versões atuais da frente V03-06 no diretório principal e reaplique apenas as mudanças V04-01 da tabela/trecho correspondente do Roadmap; o arquivo compartilhado pode exigir resolução manual.
