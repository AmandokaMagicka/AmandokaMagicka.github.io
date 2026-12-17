# V02-09 — Migrações e recuperação

**Estado:** infraestrutura implementada localmente em 14/12/2026. Nenhuma migração automática foi executada nos dados locais.

## Fronteiras e contratos

`src/engine/storage/recoverable-migration-journal.ts` implementa um journal puro, sem dependência Angular. `RecoverableMigrationJournal` recebe um adaptador compatível com `Storage` e opera somente quando chamado explicitamente. `src/app/core/content/content-data-migration.service.ts` integra prévias e migrações registradas aos sidecars V02 de seleção de conteúdo ativo e vínculos versionados. A formação de escopo/chaves está em `content-storage-keys.ts` e `local-account-scope.ts`.

O journal aceita somente as chaves account-scoped exatas de personagens, seleção ativa e vínculos versionados. A fachada V02 migra apenas seleção e vínculos; `CharacterService` fornece a operação explícita para a loja legada de personagens. Saves de campanha não são alvos desta etapa e permanecem v1. O journal não troca envelope LocalStorage v1, schema de personagem/save, schema do sidecar, SemVer de pacote, versão das regras ou `engineApi`. Nenhum payload persistido pode fornecer código de migração; definições são registradas por código da aplicação, com área, versão de origem/destino, leitura de versão, validação e transformação.

Os dados da seleção de pacote (`formatVersion: 1`) e do sidecar de vínculos (`schemaVersion: 1`) já estão na versão suportada. Não há uma conversão real pendente nesses dois formatos e, portanto, o registry começa vazio. Migrações futuras precisam registrar cada transição consecutiva `vN -> vN+1`, validar cada origem/destino da cadeia e terminar no formato que os leitores atuais aceitam. Repetir a mesma prévia retorna o estado terminal do journal; nova prévia encontra a versão já avançada e não reaplica a transformação. A V02-09 não cria uma mudança fictícia de versão nem altera pins/referências.

## Plano, prévia e aplicação

O fluxo é explícito:

1. Registrar uma definição versionada em código.
2. Chamar `preview(migrationIds)`. A prévia lê os bytes originais, confere envelope v1, formato/versão/shape de origem, executa a transformação sobre cópia JSON e valida cada destino. Ela retorna chaves, versões, caminhos alterados e diagnósticos sem gravar dados.
3. Revisar o resultado e chamar `apply(previewId)`. Se `selectedPackages`, `packages`, `records` ou `legacyReferences` mudarem, também é necessário reconhecer explicitamente a alteração. O destino mantém o envelope LocalStorage v1 e precisa corresponder ao schema atualmente suportado.
4. Em falha, o fluxo tenta rollback; em interrupção, `inspect()` localiza a operação e `recover(transactionId, 'resume' | 'rollback')` conclui a retomada ou restaura as origens.

`CharacterService` removeu a gravação implícita que ocorria ao ler lojas antigas. Para manter a leitura dos personagens existentes, uma loja legada válida é projetada em memória para consumo da aplicação; os bytes persistidos não mudam e gravações normais ficam bloqueadas até uma migração explícita. `previewLegacyStoreMigration()` reconhece os formatos legados já suportados pelo motor (`formatVersion: 0` com `characters`, ou sem versão com `records`), valida todos os registros e prepara uma conversão para `CharacterStoreV1`. `applyLegacyStoreMigration()` exige reconhecimento explícito e usa o mesmo journal/bloqueio por conta. `inspectLegacyStoreMigrations()` localiza operações após reload e `recoverLegacyStoreMigration()` retoma ou reverte a transação por ID explícito. `CharacterStoreV1`, personagem v1 e o JSON de transferência v1 não mudam.

Os saves de campanha continuam em `AdventureCampaignSaveV1` v1 e não são migrados. A V02-08 persiste pins como sidecar; personagem/save/autoria v1 permanecem separados. Leituras de seleção/vínculo continuam não destrutivas. Versões futuras ou payloads inválidos são diagnosticados e preservados.

## Journal e estados recuperáveis

Cada transação tem chave `amandoka-magicka.migration-journal.<tamanho-do-escopo>.<escopo-da-conta>.<transactionId>` e guarda versão/formato do journal, identidade da transação, estado, timestamps, todas as chaves e os bytes `beforeRaw`/`afterRaw` por operação. O tamanho explícito do escopo evita colisões de prefixo entre contas ao enumerar journals. O registro completo é gravado e confirmado antes da primeira chave de dados ser alterada; `beforeRaw` permanece no journal após commit ou rollback como cópia recuperável.

`begin()` prepara, `step()` altera no máximo uma chave e salva o checkpoint, `run()` executa até o fim com rollback em erro, e `recover()` exige a escolha explícita `resume` ou `rollback`. O estado `rolling-back` persiste a direção do trabalho para que uma interrupção no próprio rollback nunca possa continuar como commit. Estados terminais e operações aplicadas são reconciliados por comparação exata dos bytes, então repetir uma operação não reaplica transformações.

Antes de cada escrita, a chave precisa conter a origem prevista ou o destino desta transação. Rollback restaura somente bytes que ainda correspondem ao destino do journal; outro valor é preservado e vira conflito `recovery-required`. Journal corrompido, futuro, origem alterada, conta diferente e armazenamento indisponível bloqueiam a gravação com diagnóstico e recomendação. Não se remove journal nem backup automaticamente.

As operações de personagem, seleção ativa, vínculos e migrações usam um bloqueio nomeado por conta. Em navegadores com Web Locks, `navigator.locks.request()` serializa entre abas/Workers da mesma origem ([documentação MDN da Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)); operações normais usam fila local na ausência da API, enquanto uma migração explícita é recusada sem bloqueio entre contextos. Gravações de personagem também comparam o snapshot bruto lido antes de escrever, recusando uma origem que mudou. O bloqueio coordena gravações neste perfil/origem; ele não transforma LocalStorage em persistência remota ou autenticada.

## Compatibilidade Homebrew e SRD

- A chave de seleção ativa e a chave agregada de vínculos são construídas pelas mesmas funções usadas pelos serviços V02-07/V02-08 e pelo escopo local existente (`nickname` normalizado + `createdAt`). Uma transação pode agrupar ambos os sidecars da mesma conta.
- O engine aceita transações multi-chave sobre chaves account-scoped allowlisted; a fachada V02 só oferece definições para seleção ativa e vínculos. A migração legada do character store é uma operação própria do `CharacterService`. Saves de campanha não estão na allowlist.
- O resolver, pins exatos e referências qualificadas não são alterados pelo journal. Uma mudança em pins/referências aparece na prévia e exige reconhecimento explícito; não há substituição automática de versões ou IDs.
- O pacote/adaptador SRD e seus 872 registros permanecem somente leitura e não são alvos da migração V02. Os contratos de personagem/save v1 e o estado `mechanicallyExecutable: false` permanecem preservados.
- Não foi habilitada execução mecânica de Homebrew, persistência/instalação de pacotes pessoais ou mudança de interface.

## Cobertura automatizada

`recoverable-migration-journal.spec.ts` cobre commit multi-chave e backups, interrupção depois da escrita/antes do checkpoint, retomada em nova instância, interrupção durante rollback e retomada, rollback depois de falha de storage, JSON corrompido, journal futuro, isolamento por conta inclusive colisão de prefixo, conflito com escrita concorrente, repetição idempotente e nova tentativa explícita após rollback. `content-data-migration.service.spec.ts` cobre prévia sem escrita, migração agrupada de seleção/vínculos, reconhecimento para mudança de pins, corrupção/incompatibilidade, troca de conta e repetição. `character.service.spec.ts` cobre leitura legada projetada sem gravação, bloqueio de mutação até a migração explícita, prévia, reconhecimento, commit e preservação do snapshot original no journal.

**Próxima tarefa oficial:** **V02-10 — Homologação do pacote padrão e release**, conforme o roadmap. Esta entrega não realizou commit, push, publicação ou aprovação de release.
