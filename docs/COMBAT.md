# Combate (F11-A/B, F13-A/B)

## Escopo

F11-A entrega um encontro jogável de início a fim em motor TypeScript puro, consumido pela rota protegida do tabuleiro. O recorte usa personagem, ficha, inventário, tabuleiro, movimento e runtime existentes. A interface apresenta iniciativa, rodada, turno, recursos, ações e histórico; não decide resultados de regras. A lista de histórico tem foco por teclado porque possui rolagem independente; ações de combate conservam nomes acessíveis vindos do texto visível.

O estado de combate v1 fica em `AdventureRuntimeState.combat`, em `src/engine/adventure/combat-state.ts`. Posições usam `runtime.scene`; PV e condições pertencem a `runtime.actors[id]`. Perfis de combatente guardam CA, iniciativa, deslocamento, ataques, recursos e defesas, sem cópias desses valores em controles da interface. Cada comando recebe `commandId` e entra no ledger do runtime; repetição retorna o evento original e uma chave reutilizada com operação diferente é recusada. Os objetos são dados plain JSON e passam por `validateAdventureRuntimeState`/`validateCombatState`.

Durante a sessão de combate, o runtime é a fonte mecânica ativa. Após cada comando confirmado, PV e condições do personagem são sincronizados no mesmo `CharacterRecord` account-scoped por `CharacterService.updateProgress`. Inventário e equipamento vêm desse agregado; o adaptador deriva ataques e CA dos motores/catálogos existentes. F18-A grava e retoma campanha, cena, iniciativa, ledger e demais dados de aventura após reload, inclusive concentração demonstrada em desktop e mobile. A E2E-02 também verificou por UI a retomada de combate ativo e a ausência de duplicação de ação, XP ou nível.

## Ciclo e recursos

`startCombat` valida entidades/atores, calcula iniciativa d20 + Destreza, aplica efeitos de Exaustão e condições ao d20 e cria a ordem de turnos. Totais empatados mantêm a ordem declarada nos perfis: uma decisão determinística do DM para o encontro solo. O estado acompanha rodada e ator atual. Recursos por turno incluem ação, ação bônus, reação e deslocamento; ações usadas não podem ser repetidas no turno.

Ações executáveis: Ataque, Disparada, Desengajar e Esquivar. Ataque com arma Leve pode habilitar um ataque bônus com outra arma Leve empunhada; sem característica de Combate com Duas Armas, o modificador positivo de atributo não entra no dano do ataque bônus, e modificador negativo continua. A ação bônus de Desengajar só aparece para perfis que a concedem. Reação é gasta uma vez em Ataque de Oportunidade quando movimento voluntário sai do alcance; Desengajar previne essa reação. Movimento usa `resolveBoardMovement`, footprints, ocupação, terreno, obstáculos e condições do motor F09. Disparada acrescenta um deslocamento efetivo ao orçamento do turno.

## Ataques e efeitos

`buildCharacterCombatant` deriva CA e ataques do equipamento/proficiência atuais. Armas sem munição individual consumível não são disponibilizadas; inventário de munição em pacotes não finge contabilizar flechas ou virotes. Há Golpe Desarmado como alternativa.

`buildSupportedCreature` só libera três IDs explicitamente auditados e confere os campos principais antes de criar o perfil:

| Criatura | Bloco SRD 5.2.1 | Perfil executado |
|---|---|---|
| Goblin Minion | p. 290 | CA 12, 7 PV, deslocamento 30 pés, iniciativa +2, Adaga +4, 1d4+2 perfurante, alcance corpo a corpo 5 e distância 20/60 pés; Nimble Escape dá Desengajar como ação bônus. |
| Skeleton | p. 325 | CA 14, 13 PV, deslocamento 30 pés, iniciativa +3; Shortsword +5, 1d6+3 perfurante corpo a corpo e Shortbow +5, 1d6+3 perfurante, distância 80/320 pés; imunidade a veneno, vulnerabilidade a contundente e imunidades a Exaustão/Envenenado. |
| Zombie | p. 343 | CA 8, 15 PV, deslocamento 20 pés, iniciativa −2; Slam +3, 1d8+1 contundente corpo a corpo; imunidade a veneno, Exaustão e Envenenado. |

As demais 232 entradas do catálogo de 235 criaturas permanecem sem execução. O seletor do encontro permite usar esses três perfis sobre a entidade hostil existente; o adaptador troca o nome/tamanho exibidos, PV e perfil mecânico antes de iniciar. O JSON de catálogo continua `pending` e nenhum outro bloco é inferido como regra.

`performCombatAttack` valida turno, recurso, ator ativo, alvo hostil, alcance, linha sem obstáculo e perfil de ataque. O d20 usa F02; 1 natural erra, 20 natural acerta e dobra apenas os dados de dano. Ataques à distância entre alcance normal e longo têm desvantagem; além do alcance longo são rejeitados. Cobertura parcial não é inferida por arte ou terreno: a cena só trata células de parede/obstáculo como bloqueio completo.

Dano percorre `applyDamageWithDefenses`/`HitPointTrack` existente: imunidade reduz a zero, resistência reduz à metade arredondada para baixo, vulnerabilidade dobra e resistência/vulnerabilidade simultâneas do mesmo tipo se cancelam. PV temporários são absorvidos antes dos atuais. Petrificado fornece suas defesas através do motor de condições. A CA vem do motor de ficha/equipamento. Condições aplicáveis ao recorte de ataques incluem vantagem/desvantagem, Exaustão, medo visível, Caído, Agarrado, Restringido, Paralisado, Petrificado, Atordoado, Inconsciente, Envenenado e Invisível; ataques contra alvo invisível têm desvantagem, e Invisível concede vantagem ao atacante salvo se o alvo puder ver invisibilidade.

## 0 PV, encerramento e adversário

Criaturas hostis do perfil F11 são derrotadas ao chegar a 0 PV. Personagens a 0 PV recebem Inconsciente (Incapacitado e Caído por derivação), deixam de agir/mover e fazem salvaguarda contra a morte no início de cada turno próprio: 10 ou mais é sucesso; 1 natural conta como duas falhas; 20 natural restaura 1 PV; três sucessos estabilizam e três falhas matam. Dano recebido enquanto já está em 0 PV acrescenta uma falha, ou duas se o acerto for crítico. Morte instantânea por dano massivo segue o motor compartilhado. Cura acima de 0 PV remove a aplicação de Inconsciente criada pelo combate e limpa a trilha de salvaguardas.

O encontro encerra em vitória quando todos os adversários foram derrotados, derrota quando não resta personagem vivo ou quando o grupo está estabilizado em 0 PV sem alvo legal, ou fuga por uma saída que esteja aberta, adjacente e acessível, sem ameaça próxima salvo se o personagem tiver Desengajado. `resolveBasicOpponentTurn` escolhe deterministicamente o personagem vivo e legal mais próximo, respeita incapacitação, linha de visão, alcance, obstáculos, deslocamento e condições de movimento, e usa somente ataque/recursos declarados no perfil. Se não alcança com um ataque, move pela melhor rota válida e usa Disparada quando ainda precisa se aproximar. Criaturas com Nimble Escape podem gastar a ação bônus de Desengajar e recuar para uma posição de ataque à distância legal. O fluxo do tabuleiro registra a decisão, chama `endCombatTurn` e limita a passagem automatizada ao número de participantes; sem alvo legal, o turno é encerrado sem ação. Isso não é IA tática geral.

O turno inimigo e o avanço de iniciativa são comandos separados no motor e são compostos em sequência pelo runtime da página. Se a criatura estiver Incapacitada, o turno gera um evento `skipped` serializável e ainda pode avançar. Turnos de Goblin, Skeleton e Zombie foram exercitados com aleatoriedade substituível e estado JSON revalidado após o encerramento.

Durante a validação F18-A, um caso real com único personagem estabilizado a 0 PV e sem alvo legal foi encontrado repetindo turnos inimigos. `resolveBasicOpponentTurn` agora encerra esse encontro como derrota; o teste de regressão cobre o encerramento. O recurso Second Wind também é renderizado como característica de combate independentemente de a ficha possuir escolhas de magia.

## F12-A — magias e habilidades

`src/engine/adventure/magic.ts` oferece cinco efeitos de magia auditados: Fire Bolt (ataque mágico e dano de fogo), Sacred Flame (salvaguarda de Destreza e dano radiante), Cure Wounds e Healing Word (cura), e Hunter’s Mark (marca concentrada com 1d6 de dano de força adicional em ataque com arma). Second Wind é a característica de classe suportada. A interface explica indisponibilidade das escolhas fora desse recorte. As validações conferem metadados do catálogo, alvo, alcance, linha de visão quando hostil, turno, recurso e ação/ação bônus antes do consumo.

Espaços de magia e conjurações gratuitas são consumidos uma vez somente após validação completa e têm estado reconciliado com personagem/runtime. Ações idempotentes repetidas devolvem o evento existente sem aplicar novamente o efeito nem gastar recurso. Hunter’s Mark inicia concentração, expira pelo relógio de jogo segundo o nível do espaço e adiciona o dado ao ataque de arma contra o alvo; dano recebido testa Constituição para manter concentração, com CD máxima entre 10 e metade do dano aplicado. Incapacitação, fim de duração e descanso encerram concentração; os usos e recursos recuperam pelas regras F03-F de descanso. Efeitos resultantes passam pelos motores compartilhados de dano, defesa, cura, PV e condições.

Esse recorte tem 5 magias executáveis de 339 registros catalogados e uma característica de classe. Não há áreas de efeito, magia de componentes materiais, efeitos genéricos ou outras características executáveis. Cura durante exploração permite apenas o próprio personagem; combate permite alvos válidos no grupo/hostis conforme o efeito. F18-A e a validação F11/F12/F13-B confirmaram concentração, alvo, turno e ledger após reload; o ataque ao alvo marcado também foi executado depois da retomada. Regras e cobertura estão em [SPELLCASTING.md](SPELLCASTING.md).

## F11/F12/F13-B — compatibilidade validada

A validação integrada reutiliza `tools/f00-responsive-e2e.cjs --combat-matrix`. Com controles reais, Chromium criou personagens de Mago, Clérigo, Patrulheiro e Guerreiro, iniciou combate e exercitou Goblin Minion, Skeleton e Zombie; a matriz passou em 1440 CSS px e o cenário de Patrulheiro/Hunter’s Mark também em 390 px. Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark foram conjurados em contextos legais. Foram observados ataque mágico, salvaguarda, ação/ação bônus, cura, concentração, ataque de arma marcado, turno inimigo e recursos após reload. O cenário Second Wind confirmou 2→1 uso, mesma rodada/turno e um único evento após recarregar.

Specs parametrizadas cobrem turnos legais do Skeleton e Zombie, recuo/ataque à distância do Goblin e encerramento em vitória para cada um dos três perfis pelo motor compartilhado. `combat.spec.ts` cobre iniciativa, ataque crítico/idempotência, ação/ação bônus/movimento, reação e Ataque de Oportunidade, obstáculo/linha de visão, defesa/dano/cura, concentração após dano, derrota e salvaguardas contra a morte, estabilização, fuga e término sem loop. O roteiro F16-A existente comprova sucesso e derrota da aventura por UI; F11-B não repetiu esses playthroughs.

Na revisão SRD foi reproduzida uma lacuna: Fire Bolt não aplicava desvantagem a ataque mágico à distância quando um inimigo que pudesse ver o conjurador estava a até 5 pés. A conjuração agora chama o mesmo resolvedor de ataque usado por armas, herdando condições e a penalidade de proximidade somente contra hostil não incapacitado e capaz de perceber o conjurador; a interface comunica vantagem/desvantagem. `magic.spec.ts` verifica o menor dos dois d20 e que inimigo incapacitado adjacente não provoca a penalidade. As outras verificações do recorte não revelaram divergências.

Evidências de navegador: `artifacts/f11-f12-f13-wizard-1440.png`, `f11-f12-f13-cleric-1440.png`, `f11-f12-f13-ranger-1440.png`, `f11-f12-f13-ranger-390.png` e `f11-f12-f13-fighter-1440.png`. A rodada final passou 688 testes em 76 arquivos, build padrão e build Pages. Axe teve zero violações nos novos estados e não houve overflow em 390/1440 CSS px. Não houve publicação.

## Referências normativas

- [SRD 5.2.1 oficial — iniciativa, rodadas e grade](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=13), p. 13.
- [SRD 5.2.1 oficial — ações, alcance e Ataques de Oportunidade](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=15), p. 15.
- [SRD 5.2.1 oficial — dano massivo, 0 PV e salvaguardas contra a morte](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=17), p. 17.
- [Índice oficial do SRD](https://www.dndbeyond.com/srd).

## Limites da entrega

F13-A ainda não executa Multiattack, Undead Fortitude do Zombie, ataques/reações/ações lendárias, magias de criatura, voo, escalada, natação, efeitos de área, Hide, efeitos adicionais que exijam salvaguarda/condição ou características de monstro que não estejam mapeadas acima. Resistências, imunidades e vulnerabilidades listadas nos perfis suportados passam pela defesa compartilhada; imunidades a condições são preservadas no perfil, mas o recorte atual não aplica condições originadas por ataques inimigos. Traits fora do mapa são informados aqui e não alteram o combate. F11/F13 não executam efeitos genéricos de itens, munição individual, cobertura parcial nem IA do catálogo completo. F18-A agora persiste e restaura cena/runtime, iniciativa, turnos, efeitos e ledger por campanha. F05-J e artes finais continuam pendentes, sem bloquear as mecânicas. Esta entrega não foi publicada.

## F13-A — execução de criaturas e turnos inimigos

O tabuleiro usa o catálogo de monstros para selecionar Goblin Minion, Skeleton ou Zombie. Os três adaptadores reutilizam o mesmo `CombatantDefinition`, resolução d20/dano/defesa, movimento F09, runtime F15, ledger idempotente e término de turno F11 usados pelo personagem. Skeleton ataca à distância quando a distância e a linha permitem; Zombie aproxima com deslocamento de 20 pés e usa Slam; Goblin pode recuar com Nimble Escape antes de lançar a adaga. O painel mostra o perfil selecionado e o combate usa tamanho, CA, PV, iniciativa, velocidade, bônus de ataque, dados/tipos de dano e defesas auditadas.

Validação F13-A: 628 testes em 68 arquivos aprovados. Testes diretos cobrem mapeamento de cada bloco e a decisão integrada de turno de Skeleton (Shortbow), Zombie (movimento e Slam corpo a corpo) e Goblin (Desengajar e arremesso); o estado serializado do runtime permanece válido após os turnos testados. Os perfis são uma allowlist 3/235 (1,28%) do catálogo, não suporte amplo ao catálogo. As referências específicas de bloco estão no [SRD oficial 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=290), p. 290, [p. 325](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=325) e [p. 343](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=343).

`npm.cmd run build:pages` compila com o aviso CSS preexistente em `miniature-appearance-editor.css` (25,80 kB contra 20 kB). Chromium real validou o combate com Skeleton em desktop (1440×1000) e mobile (390×844): o histórico registra o Shortbow acertando e o turno inimigo sendo encerrado. Também foi iniciado combate com Zombie no mobile. O viewport mobile não teve overflow horizontal. Capturas: `artifacts/f13-enemy-desktop.png` e `artifacts/f13-enemy-mobile.png`. Esta conferência visual não certifica toda a jornada nem outras resoluções.

## Integração do clímax F16-A

O capítulo final de O Eco Sem Nome seleciona Skeleton, um dos três perfis F13-A suportados. A campanha só encerra em sucesso quando o mistério está resolvido e o encontro termina em vitória; morte/derrota ou fuga encerra em falha. A vitória aplica XP de criatura e o evento idempotente de 25 XP do clímax. O playthrough F16-A confirmou combate completo com 350 XP, nível 2 e desfecho de sucesso; um caminho independente confirmou derrota terminal. Ver [ADVENTURE.md](ADVENTURE.md) para jornada, recompensas, evidências e limites.

## F17-B — recursos e características de classe até o nível 2

`combat-state.ts` persiste a origem da ação de Action Surge junto aos recursos de turno. A operação só autoriza Fighter nível 2+, no próprio turno, com Action Surge disponível e ação normal já consumida; grava o uso no ledger do runtime e concede uma ação adicional. Ataques e ações comuns consomem esse slot. `magic.ts` rejeita conjuração quando a ação disponível veio de Action Surge, pela exceção para Magic action. Replay do `commandId` devolve o resultado anterior sem novo gasto. O recurso 1/1 é reconciliado no agregado e recupera 1 em descanso curto ou todos em descanso longo.

O perfil de combate de Ladino nível 2 declara Dash e Disengage como ações bônus. `useCombatBonusAction` gasta só a ação bônus; Dash adiciona o deslocamento efetivo sem consumir a ação e Desengajar marca o estado que evita ataques de oportunidade. Specs cobrem custo separado, deslocamento, tentativa de segundo uso e JSON serializável. Cunning Action: Hide não é oferecida porque o runtime não mantém estado de esconderijo/percepção.

Channel Divinity, Monk’s Focus, Sorcery Points e Wild Shape são reservas serializáveis com máxima e contrato de descanso, reconciliadas sem restaurar usos gastos. Persistir uma reserva não a apresenta como poder ativo: Channel Divinity, Focus Actions, conversão de pontos, forma de besta e demais características sem consumidor continuam indisponíveis na ficha. `class-features.ts` e `class-features.spec.ts` comparam os 53 registros de classe dos níveis 1–2 com o catálogo; a matriz e o round-trip por UI estão em [ROADMAP.md](ROADMAP.md#f17-b--características-e-recursos-de-classe-no-nível-2) e [CHARACTERS.md](CHARACTERS.md).

Conferência normativa: [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf) e [referência oficial de classes D&D 2024](https://www.dndbeyond.com/sources/dnd/br-2024/character-classes).
