# V02-07 — Conjunto ativo e seleção persistida

**Data:** 14/12/2026
**Estado:** serviço de seleção account-scoped implementado; catálogos legados e consumidores atuais preservados.

## Responsabilidade e fronteiras

`ActiveContentSetService` coordena seleção, resolução e persistência. Ele reutiliza `resolveContentPackSet` da V02-05 e o `SrdCatalogAdapter` da V02-06. A projeção dos catálogos continua vindo de `public/data`; não existe segunda cópia editável do SRD.

O serviço diferencia disponibilidade, seleção explícita, ativação efetiva e compatibilidade. Dependências transitivas entram no conjunto efetivo e na ordem de carregamento, mas não são gravadas como seleções diretas. A seleção contém somente pares exatos `{ packageId, version }`. A ordem persistida é canônica e não participa da escolha de versões.

| Conceito | Contrato atual |
|---|---|
| Nativo | Release fornecida pelo registro confiável da aplicação por `builtinPackages`; no momento, D&D — SRD 5.2.1 `1.0.0`. |
| Pessoal disponível | Pacote de schema válido entregue pelo chamador, mantido em memória e associado ao escopo da conta local ativa. |
| Selecionado | Release exata solicitada pelo usuário; SRD obrigatório também é uma raiz selecionada. |
| Ativo | Nó incluído no plano resolvido, inclusive dependências transitivas. |
| Bloqueado | Seleção preservada, mas com dependência ausente/incompatível, colisão ou conflito; não é aplicada parcialmente. |
| Incompatível | Pacote estruturalmente válido que não atende às regras/API atuais ou cuja release exata não está disponível. |
| Executável | `false` para todo o conjunto; pacote carregável não cria consumidor mecânico Homebrew. |

`state()` expõe estado imutável para integração futura de interface: status da seleção/persistência, releases selecionadas e ativas, ordem de carregamento, pacotes disponíveis com origem/autoria/dependências/conflitos/compatibilidade/permissões, plano de resolução e diagnósticos V02 estruturados. Estados por pacote distinguem ativo, disponível, selecionado bloqueado, ausente e incompatível.

## Política do SRD e resolução

- O pacote nativo `urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465@1.0.0` é sempre incluído na seleção e no conjunto efetivo padrão. Solicitações para desativá-lo retornam `package.srd-required`.
- O SRD vem somente de `SrdCatalogAdapter.contentPack` e é enviado ao resolver por `builtinPackages`; nunca entra no inventário pessoal. O alias resolver oficial da V02-03 é passado ao mesmo plano.
- Um pacote pessoal com a identidade SRD continua bloqueado por `package.builtin-collision`. O serviço não edita a origem oficial; o adaptador expõe também o índice de aliases imutável.
- O resolver recebe pins SemVer exatos. Uma segunda versão do mesmo pacote não substitui a selecionada. Dependências, conflitos, ciclos, referências qualificadas e ordem topológica seguem os diagnósticos/limites já definidos em `V02_PACKAGE_RESOLUTION.md`.
- Solicitações são resolvidas antes da gravação. Se o plano não estiver pronto, a operação é rejeitada; a seleção persistida e o snapshot efetivo anterior permanecem intactos.
- Desativar um pacote raiz que ainda seja exigido por outra raiz também é rejeitado com `package.still-required`. A interface não pode anunciar que ele foi removido enquanto continua ativo transitivamente.
- `restoreDefault()` retorna à seleção SRD-only. Não oferece conjunto vazio nesta versão.

## Persistência v1

A chave segue o padrão account-scoped já adotado pelo projeto:

```text
amandoka-magicka.active-content-selection.<nickname-normalizado>.<createdAt>
```

O envelope externo é o existente `LocalStorageService` `schemaVersion: 1`. O payload tem versão própria, distinta do envelope de storage, do schema de pacote e da versão das regras:

```json
{
  "format": "amandoka-magicka.active-content-selection",
  "formatVersion": 1,
  "selectedPackages": [
    {
      "packageId": "urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465",
      "version": "1.0.0"
    }
  ]
}
```

O formato aceita de 1 a 256 pins, sem IDs de pacote duplicados, e exige exatamente uma release SRD `1.0.0`. Não contém os registros dos pacotes. Conta nova ou conta legada sem chave recebe e grava o padrão. Sem conta ativa, o padrão é apenas estado em memória. Desconectar e iniciar uma nova sessão restauram a mesma chave da conta quando o login local volta a identificar a conta.

`LocalStorageService.readRaw()` foi adicionado como leitura sem parse para cópia de recuperação. Leituras de seleção usam `inspect()` e nunca o `get()` destrutivo. Envelopes, payloads e versões desconhecidas ficam preservados e produzem estado `recovery-required`; o conjunto efetivo em memória permanece SRD-only. A restauração explícita arquiva os bytes originais em uma chave de recuperação antes de tentar gravar o padrão. Se a cópia ou a gravação falhar, os bytes e o estado anterior não são substituídos.

Falha de storage ao inicializar uma conta não desativa o SRD em memória e é apresentada como diagnóstico. Alterações Homebrew exigem conta local e persistência bem-sucedida antes de atualizar o snapshot efetivo. A conta é rechecado antes do commit; as chaves pessoais usam o escopo local existente, não nome de pacote ou nome de exibição.

## Disponibilidade e recuperação de pacotes

Não existe ainda armazenamento/importação de releases pessoais. `updateAvailablePackages()` é uma fronteira temporária, em memória e account-scoped, que recebe conteúdos validados e permite integrar importadores futuros. Ela não escreve os pacotes no browser. O SRD é fornecido separadamente pelo adaptador confiável.

Se pins pessoais forem encontrados após recarga, mas suas releases ainda não estiverem disponíveis, o serviço conserva exatamente os pins no storage e no estado `blocked`, ativa apenas o SRD como fallback e informa dependência ausente/incompatível. Quando o inventário da mesma conta voltar a fornecer as releases exatas, `updateAvailablePackages()` pode resolver a seleção preservada. Pacotes de outra conta nunca são consultados. Uma tentativa de substituir inventário que deixaria a seleção sem resolução é rejeitada sem trocar o inventário anterior.

Personagens, aventuras e saves existentes ainda não carregam pins de pacote. Não há exclusão de registros nem substituição de conteúdo referenciado nesta etapa. A referência oficial legada continua válida sem Homebrew instalado; futura persistência de pins e referências próprias ficará na V02-08/09.

## APIs e diagnósticos

- `refresh()`: relê a seleção da conta ativa sem apagar dado malformado.
- `activate(packageId, version)` / `deactivate({ packageId, version })`: calcula o plano completo, valida e persiste atomicamente.
- `updateAvailablePackages(packages)`: substitui o inventário pessoal em memória da conta somente se os pins atuais continuarem resolvidos.
- `restoreDefault()`: arquiva a seleção atual, quando existir, e persiste a seleção obrigatória SRD-only.
- `state()`: fornece o snapshot consumível por futura interface; todos os resultados mantêm `mechanicallyExecutable: false`.

Os resultados de operação são `applied` ou `rejected`, com `ContentPackDiagnostic` que inclui código estável, severidade, caminho, mensagem e recomendação. Códigos da seleção incluem `selection.data-invalid`, `selection.format-incompatible`, `selection.storage-incompatible`, `selection.storage-unavailable`, `selection.concurrent-change`, `selection.account-changed`, `selection.persist-failed`, `selection.recovery-required`, `package.srd-required`, `package.still-required` e `selection.packages-blocked`. Os diagnósticos detalhados do grafo vêm diretamente do resolver existente.

## Compatibilidade e limites

- Não foram modificados os 872 registros, 15 catálogos, fingerprints, aliases, `CharacterRecord`, personagem/save v1, campanha ou isolamento de storage existente.
- Os consumidores atuais continuam carregando D&D pelo caminho legado; o novo serviço ainda não os migra nem filtra consultas.
- Pacotes pessoais não são instalados nem sincronizados entre dispositivos. Indisponibilidade após recarga bloqueia pins pessoais, sem removê-los.
- Conteúdos declarativos, mesmo selecionados, continuam sem execução genérica. Não existe editor Homebrew nem interface de gerenciamento nesta etapa.
- A chave usa nickname normalizado e `createdAt` por compatibilidade com o armazenamento local existente. A futura migração para um ID de conta mais forte requer alteração coordenada da identidade local, fora desta tarefa.

## Verificações e sequência

`active-content-set.service.spec.ts` cobre padrão de conta/visitante, pins exatos e dependências transitivas, conflitos e atomicidade, desativação segura, reidratação e pacote indisponível, isolamento, payload corrompido/futuro, restauração arquivada, falha de persistência, determinismo e imutabilidade SRD. `local-storage.service.spec.ts` cobre a leitura raw sem mutação. A suíte oficial de catálogo/baseline segue responsável por fingerprints, aliases e contratos v1.

**Próxima tarefa executável:** **V02-08 — Pins em personagem/campanha**, acrescentando referências de conteúdo de forma aditiva e preservando round-trip/bytes de personagens e saves v1, sem migrar automaticamente registros legados.
