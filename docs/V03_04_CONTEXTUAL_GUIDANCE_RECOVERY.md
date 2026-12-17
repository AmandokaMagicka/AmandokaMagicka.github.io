# V03-04 — Orientação contextual e estado recuperável

**Estado:** concluída localmente em 15/12/2026. Sem commit, push ou publicação.

## Escopo entregue

A etapa adiciona uma infraestrutura reutilizável para explicar escolhas nos fluxos existentes e para retomar um rascunho de personagem sem reconstruir decisões temporárias. A interface não depende de conhecimento prévio de D&D para explicar atributos, modificadores, perícias, proficiência, PV, equipamento, magias e rolagens. As explicações são curtas, aparecem junto à tarefa relevante e indicam a próxima ação possível.

A mesma `ContextualGuidanceComponent` atende aos modos de experiência. No modo padrão, a orientação da etapa atual aparece aberta e progressivamente; no avançado, começa recolhida, com consulta manual sempre disponível. A pessoa pode recolher, dispensar por tópico e conta e reabrir a orientação. Preferências inválidas ou indisponíveis não substituem conteúdo local anterior; a explicação permanece acessível.

## Componentes e persistência

- `GuidancePreferenceService` usa uma chave versionada por conta local e tópico. Armazena somente a preferência booleana de dispensa, não o texto ou o estado do jogo.
- `ContextualGuidanceComponent` é o único componente visual e aplica a preferência de modo, a leitura/consulta, os estados de erro de armazenamento e os controles acessíveis por teclado.
- `CharacterDraftProgressService` mantém um sidecar versionado, isolado por conta e ID de rascunho. Ele guarda a etapa atual e escolhas temporárias ainda não incorporadas ao registro principal: distribuição parcial de atributos, idiomas, perícias, aumentos de atributo do antecedente e opções de equipamento.
- `CharacterService.saveDraftProgressIfCurrent` exige a conta e `updatedAt` esperados. Se outra aba, fluxo ou conta já atualizou a ficha, a gravação antiga é recusada. O sidecar só é reaplicado quando sua versão de origem coincide com o `updatedAt` mais recente do personagem.
- Personagens, campanhas, mapas e aventuras continuam usando suas lojas existentes. O sidecar não replica esses agregados nem migra os contratos v1. Saves inválidos, incompatíveis ou indisponíveis são preservados e exibem uma mensagem compreensível.

Campos de texto do criador são salvos após uma curta pausa de digitação ou ao mudar de controle; as transições entre etapas e o comando Salvar rascunho também persistem o estado. A escolha de atributos incompleta fica no sidecar até poder ser validada como valor mecânico. Se o registro principal mudou depois do sidecar, os dados principais mais recentes prevalecem e a escolha temporária antiga é ignorada, sem sobrescrever a ficha.

## Fluxos e orientações

| Fluxo | Orientação/estado apresentado |
|---|---|
| Criador de personagem | Nove etapas explicam identidade, espécie/classe, antecedente, atributos/modificadores, treinamentos, equipamento, magias, aparência e revisão. A lista distingue rascunho pendente, etapa recuperável, registro principal mais recente e etapa temporária indisponível. |
| Ficha | Define atributo e modificador, perícia, proficiência, PV, inventário/equipado e origem/limites de magias. |
| Mesa de rolagens | Explica d20, expressões como `2d6+3` e a diferença entre rolagem livre e teste solicitado pela aventura, evitando repetir testes já registrados. |
| Biblioteca e tabuleiro de aventuras | Indica como retomar o checkpoint local da aventura oficial. O tabuleiro distingue campanha em andamento, concluída e interrompida; sugere conversa, exame de objetos, leitura do diário ou ação disponível no turno. |
| Editor de aventura e biblioteca de mapas | Explica salvamento existente, retomada pela biblioteca, grade de cinco pés, revisão antes de exportar e limites da pré-visualização. A autoria customizada pode ser editada/exportada, mas ainda não é executada pelo jogo. |

O save da aventura oficial usa o checkpoint validado de campanha já existente na V0.2. Recarregar o tabuleiro ou voltar pela biblioteca restaura a exploração/combate, pistas e recursos salvos. Desfechos de sucesso e falha ficam registrados para consulta. Uma derrota/fuga terminal não reabre combate nem permite retentativa segura nesta versão; a orientação informa essa limitação e mantém o resultado, sem reaplicar recompensa. Nenhuma nova mecânica foi criada.

## Identidade e acessibilidade

As orientações usam a superfície funcional roxa/dourada já existente, tipografia e tokens do projeto. Não introduzem assets, ícones decorativos ou animações. Em desktop, tablet e mobile, as capturas do criador mostram a orientação integrada à etapa e controles existentes. A página continua sem overflow horizontal nos viewports verificados.

Evidências Chromium:

- [Criador, modo padrão — desktop 1440 px](../artifacts/v03-04-guidance-recovery/guidance-standard-desktop-1440.png)
- [Atributos parciais e checkpoint — desktop 1440 px](../artifacts/v03-04-guidance-recovery/guidance-recovery-desktop-1440.png)
- [Atributos e retomada — tablet 768 px](../artifacts/v03-04-guidance-recovery/guidance-standard-tablet-768.png)
- [Atributos e retomada — mobile 390 px](../artifacts/v03-04-guidance-recovery/guidance-standard-mobile-390.png)
- [Criador, modo avançado — desktop 1440 px](../artifacts/v03-04-guidance-recovery/guidance-advanced-desktop-1440.png)
- [Exploração retomada — mobile 390 px](../artifacts/v03-04-campaign-f00-e2e-clues-grove-390.png)
- [Combate retomado — mobile 390 px](../artifacts/v03-04-campaign-f00-e2e-combat-resumed-390.png)

`node tools/v03-04-guidance-recovery-e2e.cjs` passou. Cobriu uso de teclado para dispensar e reabrir, modo avançado recolhido e consulta manual, cinco estados com Axe sem violações, emulação de `prefers-reduced-motion`, overflow horizontal em 390/768/1440 px, troca de modo sem alterar bytes do personagem e duas contas locais com lojas/preferências isoladas. O mesmo fluxo percorreu criação do personagem e reload com retomada da etapa e do atributo parcial.

A jornada real de **O Eco Sem Nome** no Chromium percorreu exploração, diálogo, combate, retorno à ficha/biblioteca, reload, retomada por teclado e conferência de pistas e recompensas sem duplicação. Os estados com Axe da campanha ficaram sem violações; o viewport 390 px ficou sem overflow. A evidência cobre checkpoints salvos de exploração, combate ativo, combate retomado, vitória e campanha concluída. Um teste de componente também aciona o desfecho terminal de derrota e verifica os rótulos “Interrompida” e a impossibilidade de retentativa segura. `prefers-reduced-motion: reduce` e navegação por teclado foram exercitados.

Validação final: `npm.cmd test -- --watch=false` passou em **101 arquivos / 904 testes** (baseline informada: 98 arquivos / 895 testes); `npm.cmd run build:pages` passou, bundle inicial 559,57 kB, sem aviso de compilação; UTF-8 estrito passou nos 28 arquivos textuais desta entrega; `git diff --check` passou sem erros de whitespace (Git emitiu somente avisos existentes de normalização LF/CRLF em arquivos locais). A automação de navegador está em [`tools/v03-04-guidance-recovery-e2e.cjs`](../tools/v03-04-guidance-recovery-e2e.cjs).

## Limites restantes

- A aventura guiada **O Eco Sem Nome — A Vigília sob a Lua**, personagem pronto e fluxo tutorial continuam sem implementação; a infraestrutura contextual poderá ser reutilizada quando forem aprovados nas etapas próprias.
- Uma campanha com desfecho terminal de falha pode ser consultada, mas não reaberta para retentativa segura. Não houve migração de save para habilitar isso.
- Checkpoints permanecem locais à conta e ao dispositivo. Não há sincronização nem backup novo.
- Conteúdo Homebrew continua não executável; orientação nos editores não altera essa capacidade.
- Uma edição simultânea detectada recusa a gravação antiga. O texto, ficha ou campanha mais recentes permanecem como fonte, e a escolha temporária divergente precisa ser revista pela pessoa.

Próxima tarefa oficial: **V03-05 — acessibilidade da jornada inicial**, dependente da V03-04. V03-06 segue depois de V03-02..05 e requer decisão da Criadora sobre validação moderada com iniciantes.
