# V02-08 — Pins de conteúdo em personagens e campanhas

**Estado:** implementado localmente em 14/12/2026. Esta etapa associa versões exatas a personagens e campanhas sem migrar ou alterar seus contratos v1.

## 1. Contrato versionado

O contrato TypeScript canônico está em `src/engine/catalog/content-usage-bindings.ts`; o serviço de persistência e diagnóstico está em `src/app/core/content/content-usage-binding.service.ts`.

Cada `ContentUsageBindingV1` contém:

| Campo | Significado |
|---|---|
| `format` / `schemaVersion` | `amandoka-magicka.content-usage-binding`, versão estrutural 1. |
| `owner` | Tipo (`character` ou `campaign`) e ID estável do registro proprietário. O nome de exibição não participa da identidade. |
| `rulesCompatibility` | `systemId` e versão exata das regras. É independente da versão do schema e da versão dos pacotes. |
| `packages` | Pins exatos `(packageId, SemVer)` com papel `direct` ou `dependency` e arestas `requiredBy`. |
| `records` | Endereços qualificados `(packageId, category, recordId, revision)`. A versão do pacote é localizada pelo pin daquele `packageId`. |
| `legacyReferences` | IDs e categorias antigos, com caminho opcional no registro de origem. Preservam evidências e valores que não puderam ser resolvidos. |

O pacote SRD usa o ID reservado da V02-03 e release `1.0.0`; a regra vinculada é `dnd-2024@SRD 5.2.1`. A versão da aplicação/engine continua governada pela política de compatibilidade do pacote, e não é copiada para `rulesCompatibility`.

Exemplo abreviado:

```json
{
  "format": "amandoka-magicka.content-usage-binding",
  "schemaVersion": 1,
  "owner": { "kind": "character", "id": "character-uuid" },
  "rulesCompatibility": { "systemId": "dnd-2024", "rulesVersion": "SRD 5.2.1" },
  "packages": [
    { "packageId": "urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465", "version": "1.0.0", "role": "direct", "requiredBy": [] }
  ],
  "records": [
    { "packageId": "urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465", "category": "species", "recordId": "species.human", "revision": 1 }
  ],
  "legacyReferences": [{ "id": "species.human", "category": "species", "path": "$.species" }]
}
```

O validador impõe limites de 2.000 vínculos por conta, 256 pacotes, 5.000 referências qualificadas, 5.000 IDs legados e 1 MiB por vínculo. IDs locais, categorias, revisões, versões, caminhos e chaves são verificados; propriedades desconhecidas são recusadas. O snapshot rejeita dependências órfãs e ciclos. A normalização ordena as listas, congela o resultado e não altera o objeto recebido.

## 2. Persistência e compatibilidade v1

O agregado fica em uma chave account-scoped do LocalStorage existente: `amandoka-magicka.content-usage-bindings.<nickname-normalizado>.<createdAt>`. A chave usa a mesma separação local por conta já adotada no conjunto ativo. Seu payload é `amandoka-magicka.content-usage-binding-store`, versão 1, dentro do envelope LocalStorage v1.

`CharacterRecord`, os saves de personagem, `AdventureCampaignSaveV1`, `AuthoredAdventure` e `AuthoredMap` não foram alterados. O vínculo é sidecar e não é injetado no JSON antigo. `exportBinding`/`importBindingExport` usam um arquivo complementar versionado, preservando a transferência legada. A importação recebe o novo ID do proprietário e recusa sobrescrever um vínculo existente; uma substituição explícita será definida junto da futura interface de gerenciamento.

Ao ler um personagem v1 sem sidecar, `readCharacter` sintetiza em memória um vínculo direto ao SRD `1.0.0`, resolve referências oficiais pelo adaptador e guarda no resultado todos os IDs legados originais. Isso não grava migração nem altera o personagem. IDs desconhecidos, ambíguos ou sem alias permanecem como foram recebidos e recebem diagnóstico. Uma campanha/autoria sem vínculo recebe a mesma associação lógica padrão; campanhas com vínculos existentes não copiam a seleção geral da conta.

Sidecars inválidos, incompatíveis, inacessíveis ou corrompidos são sinalizados; o payload original não é removido nem substituído. Falha de gravação mantém a chave anterior. Os pins mantêm suas versões exatas mesmo quando a release deixa de estar disponível; a resolução passa a `blocked`, sem substituição automática.

## 3. Resolução e compatibilidade

`ContentUsageBindingService` reutiliza `ActiveContentSetService.previewPackages`, o resolver V02-05 e o adaptador/aliases SRD V02-06. A disponibilidade é consultada no inventário da mesma conta mais os pacotes nativos; estar disponível não significa estar selecionado, ativo ou mecanicamente executável.

`resolveBinding` calcula novamente dependências e referências sem alterar pins. O resultado diferencia `resolved`, `blocked` e `incompatible`, inclui o plano e diagnósticos de dependência, pacote ausente, conflito de versões, regra incompatível, registro/revisão não resolvidos e mecânica ainda sem consumidor. O retorno sempre declara `mechanicallyExecutable: false`.

`bindCharacter` captura referências de catálogo representadas pelo contrato atual, converte aliases oficiais para endereços qualificados e aceita pins/referências qualificadas adicionais para seleções futuras Homebrew. Para conteúdo pessoal exige versão exata; não infere release por nome. A operação rejeita grafo sem resolução completa e persiste em uma única chave separada.

`bindCampaign` aceita somente roots necessários à campanha e os vínculos fornecidos dos personagens. Não copia preferências gerais da conta. Rejeita divergência de regras ou quando o fecho atualmente disponível não contém exatamente os pins dos personagens; versões antigas não são atualizadas para satisfazer a campanha.

`checkCharacterCampaignCompatibility` verifica versões de regras, conflitos entre releases, disponibilidade dos pacotes, referências e revisões. Diagnósticos não mudam o personagem nem a campanha. Um conflito entre versões do mesmo pacote é reportado mesmo quando as releases estão ausentes.

## 4. Prévia de atualização

`previewUpdate` compara pins antigos com roots propostos, resolve o fecho exato e retorna mudanças de pacote e registro: adição, remoção, versão/revisão alterada e conteúdo alterado sem revisão. Examina registros das releases disponíveis, inclusive os não referenciados; distingue remoções referenciadas e registros ainda sem pin. Release antiga indisponível limita a comparação e gera aviso.

A prévia tem `migrationApplied: false`; não grava o vínculo, não altera referências e não escolhe remapeamentos. Referência ou registro removido, versão incompatível e conteúdo modificado sem revisão bloqueiam a proposta. Revisão alterada exige revisão explícita e impede a resolução do vínculo antigo; o pin salvo não é reescrito.

## 5. Dependências, segurança e limites

- Pacotes pessoais não podem reivindicar o ID oficial SRD. O resolver nativo continua protegendo a origem e os registros oficiais.
- Um vínculo pode ser lido enquanto dependências estão indisponíveis, mas recebe estado bloqueado e conserva todos os pins/referências para recuperação.
- Os limites estruturais são aplicados antes de persistir e os envelopes são lidos com `inspect`, sem remover payload malformado ou de versão futura.
- O escopo é a separação local no perfil do navegador; ainda não existe sincronização remota de pacotes nem armazenamento persistente do inventário Homebrew.
- Não há editor visual, upload, migração, exclusão de vínculo, instalação de pacote, alteração dos motores ou execução dos efeitos declarativos Homebrew nesta etapa.
- Campanhas e aventuras personalizadas continuam descritivas e não passam a usar um runtime genérico. As APIs de sidecar recebem um ID estável do contrato de autoria, sem alterar autoria, mapa ou save.

## 6. Cobertura automatizada

`content-usage-bindings.spec.ts` e `content-usage-binding.service.spec.ts` cobrem validação e ordenação, ciclos/órfãos, preservação do input, pins SRD de legado sem escrita, fechamento transitivo, endereço qualificado, independência da seleção ativa, pins ausentes/incompatíveis, conflitos de versões/regras, isolamento e recarga de conta, preservação de IDs legados desconhecidos, sidecar corrompido, prévia de revisão/adição/remoção de registros, falha de persistência, e exportação complementar sem alterar v1.

## 7. Próxima etapa

A próxima tarefa da sequência V02 é **V02-09 — Migrações e recuperação**. Deve definir journal transacional para mudanças que envolvam múltiplas chaves, cópia recuperável, retomada após interrupção/quota e idempotência. Não converter automaticamente os sidecars ou personagens durante leitura.
