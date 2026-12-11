# F03-E — Condições e estados

Motor de regras puro em `src/engine/rules/conditions.ts`. Os identificadores estáveis em inglês pertencem ao domínio; os rótulos pt-BR ficam em `condition-labels.pt.ts`, sem dependência do motor.

## Dados e gerenciamento

- `ConditionState` mantém instâncias por identificador, fonte, responsável e duração. Instâncias da mesma condição mantêm seus próprios prazos; os efeitos ordinários não se acumulam. Exaustão é aditiva e chega ao limite fatal de 6 níveis.
- Durações aceitam fim por turno, instante numérico ou evento nomeado. `expireConditions` recebe o evento explicitamente para manter a execução determinística.
- `removeConditionSource` remove uma única aplicação. Imunidades também são rastreadas por fonte; Petrificado concede imunidade derivada a Envenenado e esta impede nova aplicação.
- Paralisado, Petrificado e Atordoado implicam Incapacitado; Inconsciente implica Incapacitado e Caído. Ao terminar Inconsciente, Caído permanece até o evento `stand-up`.

## Regras por condição e implementação

As descrições abaixo resumem o SRD 5.2.1 (glossário, pp. 179–190). Contratos individuais estão em `CONDITION_EFFECT_CONTRACTS`; `execution: implemented` indica apenas aquele domínio, não todos os efeitos da condição.

| Identificador | Regra representada no catálogo | Efeitos executados nesta etapa |
|---|---|---|
| `blinded` | Não vê; falha em testes que exigem visão; seus ataques têm desvantagem e ataques contra ela vantagem. | Falha automática em teste dependente de visão; ataque tem desvantagem e ataques contra têm vantagem. |
| `charmed` | Não ataca nem escolhe o encantador como alvo de efeitos danosos; encantador tem vantagem em testes sociais. | Vantagem no teste social indicado e proibição de atacar o encantador responsável; outros efeitos danosos aguardam F12-A. |
| `deafened` | Não ouve; falha em testes que exigem audição. | Falha automática em teste de habilidade marcado como dependente de audição. |
| `exhaustion` | Cada nível reduz testes d20 em 2 e deslocamento em 5 pés; nível 6 causa morte. | Penalidade d20, sinal fatal em testes, redução de deslocamento e recuperação de um nível em descanso longo concluído. |
| `frightened` | Desvantagem em testes e ataques enquanto vê a origem; não se aproxima voluntariamente dela. | Desvantagem com origem visível, bloqueio de movimento que aproxima da fonte e desvantagem de ataque enquanto vê a origem. |
| `grappled` | Deslocamento 0; desvantagem em ataques exceto contra quem a agarrou; arraste tem custo de deslocamento. | Deslocamento zero; desvantagem de ataque contra alvos diferentes do responsável. Arraste ainda não é oferecido. |
| `incapacitated` | Não realiza ações, ações bônus ou reações; concentração termina; não fala. | Implicação por condição derivada; bloqueia ações, ações bônus, movimento voluntário e reações. Concentração/fala ficam para fases futuras. |
| `invisible` | Efeitos que exigem alvo visível não a afetam se a origem não puder vê-la; equipamento fica oculto. | Alvo invisível impõe desvantagem em ataques; atacante Invisível ganha vantagem salvo se o alvo puder ver invisibilidade; restrições de magia ficam para F12-A. |
| `paralyzed` | Incapacitado, deslocamento 0, falha em salvaguardas Força/Destreza, ataques contra têm vantagem e acertos próximos são críticos. | Incapacitado, deslocamento zero, falha automática nessas salvaguardas, vantagem contra e crítico em acerto corpo a corpo a até 5 pés. |
| `petrified` | Inanimado, peso x10, sem envelhecimento; Incapacitado, deslocamento 0, falha Força/Destreza, resistência a todo dano e imunidade a veneno/Envenenado. | Incapacitado, salvaguardas, deslocamento zero, resistência a todo dano, imunidade a dano de veneno e a Envenenado; demais traços narrativos não simulados. |
| `poisoned` | Desvantagem em ataques e testes de habilidade. | Desvantagem em testes e ataques. |
| `prone` | Rasteja ou gasta metade do deslocamento para se levantar; alcance afeta vantagens; seus ataques têm desvantagem. | Rasteja/levanta pelo motor de movimento; ataque próprio tem desvantagem, ataque corpo a corpo próximo contra tem vantagem e ataque distante tem desvantagem. |
| `restrained` | Deslocamento 0; ataques contra têm vantagem, próprios têm desvantagem; desvantagem em salvaguardas Destreza. | Deslocamento zero, desvantagem em salvaguardas Destreza, desvantagem própria e vantagem de ataque contra. |
| `stunned` | Incapacitado; falha em salvaguardas Força/Destreza; ataques contra têm vantagem. | Incapacitado, deslocamento zero, falha automática nessas salvaguardas e vantagem de ataque contra. |
| `unconscious` | Incapacitado e Caído; solta itens, deslocamento 0, falha Força/Destreza, ataques próximos críticos; ao terminar, continua Caído. | Condições derivadas, deslocamento zero, salvaguardas, vantagem de ataques contra e crítico em acerto corpo a corpo a até 5 pés; largar itens ainda não é simulado. |

## Integração e limites

`checks.ts` consome os modificadores, vantagem/desvantagem e falhas automáticas com proveniência. O cancelamento continua no resolvedor d20 existente; fontes se mantêm para explicação. Faces naturais não recebem resultado automático.

`AdventureRuntimeState` em `src/engine/adventure/runtime.ts` compõe condições por ator, PV, cena, relógio de aventura, contadores de turno e eventos plain JSON. Comandos de condição, turno, tempo, evento de cenário, teste, movimento, dano, descanso e combate validam o estado e registram fontes/resultado. IDs de comando repetidos reproduzem a resposta registrada; reutilização com outra solicitação é rejeitada. Durações por turno expiram apenas no turno do ator correspondente; avanço de tempo e evento nominal expiram aplicações e imunidades uma vez. Ações F10-A e comandos F11-A usam o mesmo ledger do runtime.

F03-C resolve testes; F09-A consome efeitos de movimento; F11-A consome efeitos de ataque, alvo, ação, reação e defesa. F03-D aplica dano tipado: Petrificado reduz todo dano à metade arredondada para baixo e imuniza a dano de veneno; a camada de defesa de combate aplica resistências/imunidades/vulnerabilidades de perfis suportados e cancela resistência e vulnerabilidade simultâneas do mesmo tipo. PV temporários absorvem o dano restante primeiro. F03-F continua resolvendo Exaustão e recuperação em descanso longo.

O recorte de combate consome apenas os efeitos descritos na tabela e no [COMBAT.md](COMBAT.md). Percepção que não altera ataques/testes, concentração, fala, largar itens e efeitos de condição que dependem de magia permanecem fora do consumidor. A contagem geral de turnos do runtime continua distinta do ciclo de iniciativa em `AdventureRuntimeState.combat`. O estado continua em memória após reload até F18-A implementar salvamento/retomada.

## Referências oficiais

- Wizards of the Coast, [System Reference Document 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf), Rules Glossary: condição/empilhamento (p. 179), efeitos de Blinded e primeiras entradas (p. 180), regras de duração/condições e entradas intermediárias (pp. 180–182), Exhaustion e condições restantes até Unconscious (pp. 181–190). O PDF associa o texto de abertura do glossário a p. 179; as páginas indicadas são as páginas impressas do SRD.
- [D&D Beyond Basic Rules 2024 — Rules Glossary](https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary), usado para conferência da terminologia vigente.

## Validação observada

Validação original F03-E: suíte de 246 testes em 19 arquivos. F15-A: 600 testes em 65 arquivos. F11-A: 615 testes em 66 arquivos, build Pages e navegador desktop/mobile; combate, morte e danos continuam cobertos por testes próprios. Chromium confirmou Petrificado/dano tipado e os fluxos de vitória/derrota; capturas e medidas atuais estão em [COMBAT.md](COMBAT.md) e [ROADMAP.md](ROADMAP.md). Build mantém aviso preexistente de orçamento CSS no editor de miniaturas.

F03-F reutiliza `reduceExhaustionLevels` para reduzir um nível sem apagar níveis/fontes restantes; a aplicação reduzida segue a ordem determinística das fontes armazenadas.
