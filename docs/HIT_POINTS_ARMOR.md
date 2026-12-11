# Pontos de vida e classe de armadura (F03-D)

## Motor e integração

`src/engine/rules/hit-points-armor.ts` é TypeScript puro e compõe o motor de dados F02, os modificadores de F03-A e o treinamento com escudos de F03-B. Não depende do Angular, não aplica regras de descanso e não mantém catálogo de itens.

## Pontos de vida e dados de vida

`HitPointTrack` mantém PV máximos, atuais, temporários, estado de morte instantânea, modificador de Constituição e contribuições por nível. A criação usa o máximo do dado de vida do primeiro nível mais Constituição, com mínimo de 1 PV. A progressão registra, por classe e nível, o valor fixo ou a face rolada; rolagens usam `rollDiceExpression` do F02 com fonte substituível. O valor fixo é `floor(dado / 2) + 1`, e cada nível contribui no mínimo 1 PV após Constituição.

Os doze dados de vida das classes SRD são: Bárbaro d12; Guerreiro, Paladino e Patrulheiro d10; Bardo, Clérigo, Druida, Monge, Ladino e Bruxo d8; Feiticeiro e Mago d6. `HitDicePoolEntry` agrega classes que compartilham o mesmo dado e informa total, usados e disponíveis; os níveis por classe permanecem rastreáveis para multiclasse. O consumo e a recuperação de dados durante descansos são realizados pelo motor F03-F, com auxiliares neste módulo para manter as alocações multiclasse.

Ao mudar o modificador de Constituição, cada contribuição registrada é recalculada com o novo valor e o mínimo de 1 PV por nível. Aumentar o máximo não cura PV atuais; quando o máximo diminui, os PV atuais são limitados ao novo máximo. O resultado informa máximo anterior e variação.

Dano reduz PV temporários primeiro e transfere o restante para PV atuais. O resultado registra absorção, dano aplicado, excesso após chegar a zero e morte instantânea. Morte por dano massivo acontece quando o dano restante depois de reduzir PV a zero iguala ou supera os PV máximos; dano recebido quando a criatura já estava em zero não é interpretado como uma nova transição para zero. Cura restaura apenas PV reais, não passa do máximo e não revive quem já morreu instantaneamente. PV temporários podem ser mantidos ou substituídos, nunca somados nem restaurados por cura.

F11-A acrescenta `kind: 'creature'` para trilhas simples de PV de criaturas, sem dados de vida ou progressão de classe. `applyDamageWithDefenses` aplica tipos de dano e recebe defesas tipadas de perfil e efeitos de condição: imunidade prevalece; resistência reduz à metade arredondada para baixo; vulnerabilidade dobra; resistência e vulnerabilidade ao mesmo tipo se cancelam antes de arredondamento. O fluxo de combate continua usando as mesmas funções de PV para personagem e criatura; salvaguardas contra a morte ficam no motor de combate, usando `HitPointTrack` como estado canônico de PV.

## Classe de armadura

`calculateArmorClass` recebe uma única base discriminada: sem armadura (10 + Destreza), um perfil genérico de armadura ou uma fórmula alternativa genérica com base e termos de atributos. Armaduras leves aplicam Destreza sem teto; médias limitam o bônus a +2 sem remover penalidades negativas; pesadas ignoram Destreza. O perfil não enumera itens específicos.

Um escudo é uma entrada única e concede o bônus informado somente quando F03-B confirma treinamento com escudos. O resultado explica se o escudo foi aplicado e registra suas fontes de treinamento. Fórmulas alternativas só permitem escudo quando marcadas como compatíveis; fórmulas não se somam.

Modificadores de efeitos positivos ou negativos são retornados individualmente com fonte. IDs e `stackingKey` são obrigatórios e únicos dentro do cálculo; o chamador usa a chave estável da fonte/efeito para impedir sua aplicação repetida. Chaves diferentes permanecem cumulativas. A implementação não tenta inferir equivalência semântica nem contém catálogo de efeitos.

## Referências normativas

Regras consultadas no [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf):

- **Character Creation — Hit Points**, p. 21, e **Level Advancement — Gaining a Level**, p. 23: PV iniciais, dado máximo inicial, mínimo de 1 ao subir de nível, valores fixos, rolagem e alteração do modificador de Constituição por nível;
- **Multiclassing — Hit Points and Hit Point Dice**, p. 25: dados de vida somados por classe e agrupados quando compartilham o tipo;
- **Playing the Game — Damage and Healing**, pp. 16–18: PV atuais/máximos, cura limitada ao máximo, PV temporários, dano massivo e buffer temporário;
- **Armor Class**, p. 6, e regra de multiclasse, p. 25: CA base sem armadura e uso de apenas uma fórmula base;
- **Equipment — Armor**, p. 92: categorias, CA de armaduras, teto de Destreza das armaduras médias, armaduras pesadas sem Destreza, bônus +2 do escudo e requisito de treinamento para receber esse bônus;
- **Classes**, pp. 28 em diante: dados de vida associados às classes listadas.

## Limites e evidência

Este módulo não contém catálogo completo de resistências, redução de dano por efeitos não selecionados, ações de combate, salvaguardas contra a morte nem interface. F11-A fornece a primeira integração de defesas e de salvaguardas, delimitada aos perfis executáveis descritos em [COMBAT.md](COMBAT.md). O chamador fornece perfis válidos; `stackingKey` permanece a referência explícita para equivalência de modificadores de CA sem catálogo de efeitos.

Validação F03-D: 206 testes aprovados em 16 arquivos; build de produção sem avisos; `git diff --check` aprovado.

F03-F acrescenta `spendHitDie` e `restoreAllHitDice` para consumo/restauração por alocação de classe, preservando a estrutura multiclasse do pool de F03-D.
