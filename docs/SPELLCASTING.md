# Conjuração e magias do personagem — F04-G

## Fronteiras dos motores

As regras de magia do personagem ficam em TypeScript puro sob `src/engine/characters`; não dependem do Angular nem executam efeitos de campanha.

- `character.ts` persiste cada escolha como referência ao catálogo, tipo, fonte, lista e atributo de conjuração. Registros sem `spellSelections` continuam válidos para compatibilidade com personagens antigos e não conjuradores.
- `spell-selection.ts` valida referências, listas de classe, círculos aprendidos, quantidade de truques/preparadas, grimório e requisitos das características. O nível de magia aprendido por uma classe permanece distinto dos espaços compartilhados por multiclasse.
- `getSpellChoiceProgress` expõe à Etapa 7 os limites derivados das tabelas de classe e os requisitos de talentos, sem repetir esses números na interface. Para Magia de Iniciado, o progresso conta as escolhas do personagem ou, depois da reconciliação, as concessões correspondentes; isso evita contagem zerada ou duplicada.
- Magias do Mago podem aparecer uma vez no grimório e uma vez entre as preparadas. A validação distingue o mesmo identificador por categoria de escolha, permitindo preparar uma magia conhecida sem criar duplicata dentro de cada categoria.
- `spell-slots.ts` calcula espaços convencionais e de Magia de Pacto; aplica a progressão multiclasse e o arredondamento SRD de meio conjuradores para cima e conjuradores de um terço para baixo. Espaços de Pacto permanecem separados.
- `special-spells.ts` deriva concessões fixas e escolhas especiais de classe, subclasse, espécie e talento; também traduz usos gratuitos em `RecoverableResource` ou os vincula a um recurso compartilhado.
- `spell-reconciliation.ts` é chamado pelo `CharacterService` antes de salvar, atualizar ou concluir. Recalcula concessões e espaços, remove escolhas sem fonte/requisito válido e conserva gastos anteriores ao recalcular máximos.
- O motor F03-F de descansos recupera os recursos mágicos pela regra declarada. Wild Companion aponta para o mesmo recurso de Wild Shape, evitando um contador independente.

## Regras cobertas

As seleções mantêm a proveniência e o atributo de conjuração. A validação distingue truques, magias preparadas, grimório e características; exige referências existentes e confere os metadados de lista/círculo do catálogo. A conclusão exige escolhas obrigatórias aplicáveis, inclusive Wizard Spell Mastery/Signature Spells, Mystic Arcanum e Magical Discoveries; personagens sem escolhas de conjuração permanecem elegíveis.

As regras especiais incluem Spell Mastery no Wizard 18 (magias de 1º e 2º círculos, no grimório e com tempo de uma ação, sempre preparadas e conjuradas no menor círculo sem espaço), Signature Spells no Wizard 20 (duas magias de 3º círculo do grimório, sempre preparadas e uma conjuração gratuita de cada por descanso curto ou longo), e Mystic Arcanum do Warlock nos níveis 11/13/15/17 para círculos 6/7/8/9.

Também são representados Magical Secrets do Bard, Magical Discoveries do College of Lore, Words of Creation, Druidic e Wild Companion, as escolhas de cantrip de Divine Order/Primal Order, Blessed Warrior/Druidic Warrior, Paladin’s Smite, Faithful Steed, Favored Enemy e Contact Patron. Magias sempre preparadas por subclasses e concessões de espécies/talentos usam fonte própria para que uma concessão removida não apague benefícios independentes.

Magias gratuitas mantêm máximo, usos atuais, recuperação e compatibilidade com espaços quando aplicável. Pact Magic e espaços convencionais têm recursos separados. A reconciliação preserva recursos gastos ao mudar nível ou fontes e ajusta os limites novos sem restaurar usos já consumidos.

## Execução F12-A na aventura

`src/engine/adventure/magic.ts` executa apenas cinco magias cujos metadados foram conferidos contra uma definição de efeito fechada: Fire Bolt (ataque/dano de fogo), Sacred Flame (salvaguarda de Destreza/dano radiante), Cure Wounds, Healing Word e Hunter’s Mark. Também executa Second Wind para Fighter. O catálogo tem 339 registros de magia; o restante não é tratado como executável. A página mostra as escolhas e o motivo quando falta suporte, requisito ou recurso.

O comando puro valida personagem/origem de conjuração, correspondência exata de mecânicas no catálogo, nível, alvo, alcance, linha de visão para hostil, ação/ação bônus, turno e disponibilidade de espaço ou uso gratuito. Só depois clona e altera o estado, debita recurso uma vez e grava no ledger idempotente. Ataques, salvaguardas, dano tipado, resistência, cura, descanso e recuperação reutilizam os motores de regras. Healing Word/Cure Wounds curam o personagem durante exploração e alvos válidos durante combate. O segundo uso do mesmo `commandId` reproduz o resultado registrado sem nova rolagem ou consumo; conflito de comando é recusado.

Hunter’s Mark dura uma hora no espaço de 1º/2º círculo, oito horas no 3º/4º e 24 horas em espaço 5º ou superior. Guarda o alvo e a expiração serializáveis no runtime; ataques de arma ao alvo recebem 1d6 de força. Dano sofrido aciona salvaguarda de Constituição, CD 10 ou metade do dano aplicado (o maior); incapacitação, expiração ou descanso encerram a concentração. O dado adicional entra no dano contra defesas do alvo.

## Limites

Não há efeitos de área, componentes materiais, duração de outros efeitos, condições aplicadas por magias, ressurreição, efeitos genéricos de item nem características além de Second Wind. A lista de cinco magias é um recorte mecânico, não cobertura do catálogo inteiro. Falta suporte ou gasto de recurso torna a conjuração indisponível com motivo explícito. F18-A e F11/F12/F13-B persistem concentração/duração no runtime; Chromium confirmou Hunter’s Mark ativa após reload, o turno/ledger preservados, e o dano adicional num ataque de arma posterior. A interface não oferece comando para avançar o relógio e observar a expiração em navegador; essa regra é coberta pelos testes do motor. Não há animações novas.

## Validação integrada F11/F12/F13-B

O Playwright parametrizado `node tools/f00-responsive-e2e.cjs --combat-matrix` concluiu os cenários Mago/Fire Bolt, Clérigo/Sacred Flame + Cure Wounds + Healing Word, Patrulheiro/Hunter’s Mark e Guerreiro/Second Wind. A execução real incluiu quatro classes e os três adversários suportados; os cinco screenshots `artifacts/f11-f12-f13-*.png` registram estados ativos em 1440 px, com Hunter’s Mark também em 390 px. Após reload, a concentração e alvo marcados continuaram disponíveis, o ataque subsequente adicionou dano ao mesmo Skeleton e a quantidade de eventos não aumentou. Second Wind persistiu como 1/2 usos restantes no mesmo turno sem evento duplicado. A revisão do SRD revelou que Fire Bolt ignorava a desvantagem de ataque à distância provocada por hostil visível adjacente e não incapacitado; sua resolução agora reutiliza o motor comum, e regressões confirmam a desvantagem e a exceção para criatura incapacitada. As specs também verificam custos e as demais regras cobertas pelo motor compartilhado.

## Referências

Regras conferidas no [SRD oficial 5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf): [multiclasse e espaços](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=25), [Bard](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=33), [Druid](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=42), [Paladin](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=54), [Ranger](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=59), [Warlock](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=71) e [Wizard](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=79).

Validação da entrega inicial: 432 testes em 40 arquivos, TypeScript app/spec, build Pages e `git diff --check` aprovados.

Validação F12-A: 622 testes em 67 arquivos; builds padrão e Pages aprovados. Chromium desktop 1440×1000 e mobile 390×844 confirmou Fire Bolt, Healing Word, custo gratuito persistido, Hunter’s Mark, concentração e dano de força no ataque subsequente; desktop percorreu derrota. Sacred Flame e sua salvaguarda/dano têm teste unitário direto. Capturas: `artifacts/f12-combat-desktop.png`, `artifacts/f12-combat-mobile.png`, `artifacts/f12-combat-defeat-desktop.png`.

### Correção de conformidade Ranger nível 1 (2026-12-10)

A regra D&D 2024 dá Spellcasting ao Ranger já no nível 1. O Ranger escolhe duas magias preparadas de 1º círculo, tem dois espaços de 1º círculo e recebe Hunter’s Mark sempre preparada por Favored Enemy, com dois usos sem espaço por descanso longo. Hunter’s Mark concedida pela característica não ocupa nenhuma das duas escolhas preparadas. A [tabela oficial Ranger](https://www.dndbeyond.com/sources/dnd/br-2024/character-classes) e a seção Spellcasting foram conferidas durante F00-R1.

A divergência anterior vinha de duas regras no motor, não de uma ausência no catálogo: o limite máximo de círculo tratava erroneamente Ranger e Paladino de nível 1 como não conjuradores, e a tabela de espaços arredondava para baixo o nível efetivo de um meio-conjurador quando havia uma só classe. A correção remove o bloqueio incorreto, arredonda para cima o nível efetivo solo e mantém a regra separada de multiclasse do SRD. A validação permanece estrita: exige exatamente as duas escolhas Ranger, rejeita círculo não disponível e não conta a magia concedida por Favored Enemy.

Regressões em `spell-selection.spec.ts` verificam a obrigação das duas escolhas com registro real de Ranger, incluindo a magia concedida pela característica; `spell-slots.spec.ts` cobre dois espaços nos níveis 1 e 2, três no nível 3 e progressão posterior. O playthrough de F00-R1 selecionou duas magias pela interface, concluiu o personagem e viu dois espaços e Hunter’s Mark na aventura.

### Persistência de conjuração verificada na F18-A (2026-12-10)

O consumo de Hunter’s Mark gratuita decrementa os usos no `spellSelections.freeCasting` do runtime e no recurso recuperável referenciado pelo mesmo `resourceId`. A restauração reconcilia pelo recurso persistido; atualizar ambos os contadores impede que o reload reponha usos. O painel de magias lê as seleções e recursos do runtime restaurado. Testes em `magic.spec.ts` e `adventure-board-page.spec.ts` verificam consumo até zero, replay, indisponibilidade e estado salvo com zero usos.

O consumo de Hunter’s Mark gratuita decrementa os usos no `spellSelections.freeCasting` do runtime e no recurso recuperável referenciado pelo mesmo `resourceId`. A restauração reconcilia pelo recurso persistido; atualizar ambos os contadores impede que o reload reponha usos. O painel de magias lê as seleções e recursos do runtime restaurado. Testes em `magic.spec.ts` e `adventure-board-page.spec.ts` verificam consumo até zero, replay, indisponibilidade e estado salvo com zero usos.

Chromium desktop/mobile demonstrou Hunter’s Mark ativa no alvo Skeleton após reload, expiração ainda no minuto 60, combate/turno restaurados e segundo uso consumido uma única vez. Expiração da condição temporária e da concentração pelo relógio têm cobertura de motor em `runtime.spec.ts`/`magic.spec.ts`; a interface atual não expõe comando para avançar o relógio, portanto o browser não foi usado para simular a expiração temporal.

### Integridade de caracteres dos catálogos (2026-12-11)

A auditoria de codificação F00-R1 encontrou sequências UTF-8 interpretadas incorretamente em textos de classes, talentos, espécies, subclasses, equipamentos, monstros e magias. Travessões, apóstrofos tipográficos e sinais matemáticos foram normalizados nos JSON de origem. `catalog-localization.spec.ts` percorre os caminhos do manifest e rejeita caracteres de controle indevidos; verifica ainda `×`, `—` e `–` no catálogo de magias. Nenhum campo mecânico foi alterado nesta normalização.
