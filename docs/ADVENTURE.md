# Aventura F16-A — O Eco Sem Nome

## Compatibilidade planejada com pacotes (v0.2+, não implementada)

O save atual `AdventureCampaignSaveV1` valida `adventureId`, cenas estáticas, runtime e criatura suportada pela versão instalada; não guarda pins de pacote. O design pós-MVP acrescentará metadado opcional do conjunto resolvido às novas campanhas e conteúdo versionado para cenas/aventuras. Save v1 continuará legível sob a implementação atual; não converter conteúdo de campanha ativo durante a abertura. Uma aventura ausente ou uma versão pinada indisponível deve produzir estado preservado/inspecionável e bloquear comandos que exigem regras faltantes, sem substituir definições por conteúdo atual com mesmo nome ou slug. O personagem continua autoridade de ficha e progressão; o runtime/campanha conserva seu agregado/ledger atual.

Para campanhas legadas, associação ao pacote SRD padrão depende de todas as referências e cenas resolverem sem ambiguidade. Migração de várias chaves deve usar journal recuperável e preservar checkpoint anterior se alguma escrita falhar. Este é plano técnico, não comportamento já disponível. Ver [Arquitetura](ARCHITECTURE.md#direção-pós-mvp--pacotes-e-regras-modulares-2026-12-12) e [Roadmap](ROADMAP.md#v020--fundação-modular-e-pacotes-de-conteúdo).

## Sinopse

Uma vigília interrompida faz um sino inaudível atravessar o Bosque do Luar. A Guia da Clareira contrata a personagem para descobrir por que vozes repetem nomes que ninguém pronunciou. As evidências conduzem à Cripta Afundada, onde o Guardião protege nomes apagados e um Skeleton, animado pelo vínculo arcano, guarda o sarcófago. A personagem pode deduzir a identidade, a motivação e a localização do Eco Sem Nome por diálogo, exploração e perícia. A hipótese errada alerta a presença, mas preserva as pistas e permite revisar a acusação.

A ambientação combina investigação medieval e arcana com uma visão espiritualista em que os mortos mantêm vontade e memória. A inspiração usa temas de presença, destino, vínculos e passagem sem reutilizar mundos, personagens ou textos de outras obras.

## Estrutura jogável

Os parágrafos, IDs e objetivos versionados vivem em `src/engine/adventure/adventure-content.ts`; `adventure-campaign.ts` mantém somente a máquina de estados e os eventos. `adventure-validation.ts` cruza capítulos com cenas, conversas, pistas, recompensas, magias, características e criaturas suportadas.

| Capítulo | Cena | Conteúdo e caminhos |
|---|---|---|
| A vigília sob a lua | Bosque do Luar | Introdução, movimento, Guia da Clareira, Altar Lunar, pistas por diálogo/perícia/exploração e combate opcional disponível no recorte existente. |
| Nomes guardados | Cripta Afundada | Guardião da Cripta, sarcófago e pistas sobre nome, motivo e esconderijo. Deduções incompatíveis são registradas e recuperáveis. |
| O vigia do sarcófago | Cripta Afundada | Clímax contra Skeleton suportado. A investigação pode ser resolvida antes ou depois do encontro; só a combinação de solução correta e vitória conclui a aventura com sucesso. |

O painel do tabuleiro exibe a introdução do capítulo, sete objetivos atualizados, a escalada após dedução incorreta e o texto terminal. Vitória conclui após a solução do mistério; derrota por personagem morto/0 PV ou fuga encerra em falha. Um combate concluído antes da solução não pula a investigação, e a solução após uma vitória prévia também conclui corretamente.

## Integração de regras

- Cenas, posicionamento, obstáculos, deslocamento e alcance usam `board.ts` e `movement.ts`.
- A Guia e o Guardião usam os grafos e condições de `dialogue.ts`; o diário e as deduções usam `investigation.ts`.
- O Altar Lunar e o sarcófago usam ações de `exploration.ts`; checks de Percepção, Investigação, Arcanismo, Intuição e Força reutilizam F03-C e estados F15.
- O combate reutiliza F11/F13: inimigo é selecionável somente na allowlist Goblin Minion, Skeleton e Zombie. O Skeleton é o padrão do clímax; não há bloco de monstro inventado para o Eco.
- Magias executáveis são Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark. Second Wind é a única característica de classe executável. Efeitos fora das allowlists aparecem indisponíveis no painel já existente.
- O Altar concede 50 XP; a dedução correta concede 75 XP e o objetivo 150 XP, 500 CP e bolsa de componentes. A vitória contra o perfil suportado concede os XP do catálogo e mais 25 XP de clímax, cada qual com ID idempotente. No playthrough testado, a recompensa total chegou a 350 XP e permitiu passar do nível 1 ao 2.

## Estado, reexecução e limites

`AdventureRuntimeState.campaign` guarda somente schema version 1, status, objetivos concluídos, IDs de eventos, número de deduções incorretas e desfecho. É plain JSON; eventos repetidos não reaplicam transições e estados terminais são imutáveis. Recompensas de personagem/economia/inventário usam os ledgers persistidos de F17-A. F18-A agora salva o runtime de cada cena e a exploração em um envelope versionado, sem duplicar o estado mecânico de personagem.

`AdventureCampaignStorageService` grava automaticamente sob uma chave account-scoped que também inclui personagem e aventura. O snapshot v1 guarda cena corrente, runtimes por cena, posições, diálogo, investigação/hipóteses, combate, condições/concentração, recursos e ledgers; a biblioteca resume objetivos e oferece retomar ou rever desfecho. O `CharacterRecord` continua autoritativo para ficha, inventário, XP e recompensas; ao retomar, os deltas persistidos são reconciliados com o runtime. Uma versão de campanha desconhecida, JSON inválido ou cena estática alterada fica preservada e impede continuar/sobrescrever. Não há migração automática nem sincronização remota.

A validação F18-A observou em Chromium desktop movimento, diálogo, descoberta de pista, dedução incorreta, combate ativo, gasto de Second Wind, vitória contra Skeleton, XP 275→325 sem repetição e nível 2 após reload. A dedução correta concluiu o estado da campanha em sucesso, que reabriu em desktop e mobile; em outra personagem, a falha terminal também permaneceu após reload. Uma segunda conta local não viu esses saves. Em mobile 390×844, campanha/conclusão restaurou sem overflow horizontal. Uma execução adicional retomou Hunter’s Mark ativa no Skeleton em desktop/mobile; ver seção de evidências Ranger abaixo. Condições temporárias têm round-trip e expiração cobertos pelos testes de runtime.

Criaturas além dos três perfis, a Fagulha espectral visual, Undead Fortitude, condições aplicadas por ataques inimigos, ações/reações lendárias, magias de criatura e efeitos de magia/característica fora da lista acima continuam sem execução. Artes finais e F05-J não são necessárias para as mecânicas.

## Validação F16-A

- Testes estruturais conferem IDs, referências de cena, conversa, pista, recompensa, criatura, magia e característica. Testes de cenário cobrem dedução errada recuperável, sucesso, derrota, fuga, ordem alternativa entre vitória e dedução, idempotência e round-trip JSON.
- Chromium percorreu Bosque → Cripta, diálogo, exploração do Altar, diário, hipótese incorreta, dedução correta, combate contra Skeleton, entrega de recompensas e nível 2 em desktop 1440×1000 e em execução independente mobile 390×844. Uma execução separada percorreu derrota real em ambos os viewports.
- O documento manteve `scrollWidth` igual ao viewport (1440 ou 390 px). Não foram vistos erros de página ou console.
- Capturas: `artifacts/f16-adventure-success-desktop.png`, `artifacts/f16-adventure-success-mobile.png`, `artifacts/f16-adventure-defeat-desktop.png` e `artifacts/f16-adventure-defeat-mobile.png`.

### Evidência adicional de F18-A: Ranger e Hunter’s Mark (2026-12-10)

Um Ranger de 1º nível foi criado e concluído integralmente pelos controles do wizard. As escolhas obrigatórias foram preenchidas na interface; a validação que impedia conclusão se devia às preparações de magia em nível anterior à característica de conjuração do Ranger, não a uma falha das perícias. Hunter’s Mark ficou disponível pela característica Favored Enemy.

No tabuleiro, o perfil Skeleton foi selecionado, o combate iniciado e Hunter’s Mark conjurada no turno do Ranger. Após reload, o combate restaurou a rodada/iniciativa, concentração no Skeleton, expiração no minuto 60, ação bônus gasta e um evento de conjuração. Ao avançar turno pela interface, o Skeleton resolveu seu turno; o segundo uso gratuito foi então consumido. Após outro reload, a concentração permaneceu ativa, Hunter’s Mark estava esgotada e não houve nova conjuração ou gasto repetido. O percurso foi repetido em desktop (1440×1000) e mobile (390×844), com largura documental igual ao viewport e sem erros de página.

Evidências: `artifacts/f18-ranger-elara-review.png`, `artifacts/f18-ranger-elara-completed.png`, `artifacts/f18-ranger-fixed-cast-desktop.png`, `artifacts/f18-ranger-fixed-resume-desktop.png`, `artifacts/f18-ranger-fixed-resume-mobile.png`, `artifacts/f18-ranger-fixed-next-turn.png`, `artifacts/f18-ranger-fixed-second-cast.png` e `artifacts/f18-ranger-fixed-exhausted-reload.png`.

A condição `prone` temporária sobrevive a JSON round-trip no teste de snapshot de campanha; `advanceRuntimeTime` expira condições por tempo e testes verificam expiração única/idempotente. O teste de combate também serializa/restaura o runtime antes do ataque e confirma que Hunter’s Mark ainda acrescenta dano de força. A UI atual não tem ação para avançar o relógio do jogo ou aplicar `prone`, então esse trecho foi validado no motor, sem inventar estado no navegador.

## Save/resume F18-A (2026-12-10)

- Implementação: `src/engine/adventure/campaign-save.ts` valida o snapshot e os schemas de runtime/cenas; `src/app/core/adventure/adventure-campaign-storage.service.ts` aplica escopo local, envelope, leitura segura e bloqueio contra sobrescrita inválida; `AdventureBoardPage` salva após comandos e restaura ao abrir; `CharacterLibraryPage` mostra status, data e objetivos do save.
- Integridade: o vínculo ativo impede edição do personagem; PV, condições, recursos, XP, economia e inventário seguem no `CharacterRecord`, com seus ledgers idempotentes. Runtime e exploração são plain JSON por cena. A chave usa conta local normalizada + data de criação, ID do personagem e ID da aventura. Dados sem suporte, futuros ou corrompidos não são apagados silenciosamente.
- Validação browser por controles reais: movimentação/dialogue/investigation, reload e reabertura do contexto; início de combate, ação, turno, Second Wind, vitória do Skeleton, recompensa, avanço de nível e reload. Conta secundária viu uma biblioteca vazia; a primeira conta recuperou a campanha. Mobile 390×844 manteve scroll width de 390 e restaurou combate/recursos.
- Limite da homologação: o percurso de sucesso anterior usou personagem válido criado na UI e cópia JSON válida importada pela biblioteca para isolar checkpoints; os novos testes de Ranger e concentração foram feitos pelo wizard/controles reais sem fixtures. Não foram validadas todas as larguras ou operação integral por teclado; F00-R1 continua responsável pela homologação ampla. A UI não oferece comando de avanço do relógio nem aplicação de `prone`, portanto a expiração de condição foi verificada em testes do motor, sem fabricar estado no navegador.
- Evidências: `artifacts/f18-movement-resume-desktop.png`, `artifacts/f18-dialogue-resume-desktop.png`, `artifacts/f18-investigation-resume-desktop.png`, `artifacts/f18-combat-resume-desktop.png`, `artifacts/f18-active-combat-mobile.png`, `artifacts/f18-levelup-desktop.png`, `artifacts/f18-campaign-success-resume-desktop.png`, `artifacts/f18-campaign-success-resume-mobile.png`, `artifacts/f18-campaign-failure-resume-desktop.png`, `artifacts/f18-isolation-second-account.png` e `artifacts/f18-isolation-first-account-restored.png`.

O personagem foi criado como rascunho pela interface; para o fixture E2E, os campos finais foram preparados por API de teste do serviço de personagem e o registro foi marcado completo antes de entrar na aventura. F16-A não homologa aqui todos os passos do criador, ficha recarregada ou retomada do estado de campanha.

O harness Playwright carregou a aplicação real e chamou comandos do componente Angular para avançar ações do tabuleiro; conferiu o estado renderizado, conclusão, viewport e console. Não equivale a operar cada controle de jogo exclusivamente por cliques/teclado; isso permanece para a homologação abrangente F00-R1.
