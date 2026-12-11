# F04-F — equipamento inicial

## Modelo e fluxo

`src/engine/characters/starting-equipment.ts` implementa seleção e validação em TypeScript puro. Os pacotes oficiais são estruturados em `mechanics.startingEquipment` nos registros de classe; os quatro pacotes de antecedente continuam sendo lidos de `mechanics.creation` por `origins.ts`. Escolhas variáveis são identificadas no pacote e resolvidas por referências dos catálogos. Cada item e concessão monetária registra a origem `starting-equipment:class:<id>` ou `starting-equipment:background:<id>`.

Somente a primeira classe concede equipamento inicial. Multiclasse não dá pacotes; selecionar um pacote não cria concessões por mudança posterior de classe/nível. Durante a criação, trocar classe ou antecedente remove itens e dinheiro vinculados à origem anterior sem apagar inventário de outra fonte, invalida as escolhas para nova seleção e evita duplicar grants. A conclusão exige ambos os pacotes e escolhas válidas. Registros anteriores sem marcador F04-F continuam legíveis como dados legados; os personagens novos carregam o estado explícito e não podem ser concluídos sem suas escolhas. A persistência segue o `CharacterService` e o snapshot versionado de catálogo.

O inventário inicial representa referências, quantidades e moedas (cp, sp, ep, gp, pp), proveniência, slots equipados e peso. `getCharacterInventorySummary` deriva peso transportado e capacidade; `getCharacterEquipmentEffects` compõe CA com F03-D e proficiências com F03-B/E, aplica o bônus do escudo quando há treinamento e reporta impedimentos sem confundir falta de proficiência de arma com impedimento de uso. Não há ataque, compra/venda, combate ou gestão completa de inventário. Itens de outros fluxos podem persistir, mas esta etapa não cria uma UI para inventário.

## Auditoria SRD e registros

Fonte normativa: [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf). Foram auditados os doze pacotes de classe e suas quantidades/opções (Character Creation, pp. 20–23; classes: Barbarian p. 28, Bard p. 31, Cleric p. 36, Druid p. 41, Fighter p. 47, Monk p. 50, Paladin p. 53, Ranger p. 58, Rogue p. 61, Sorcerer p. 64, Warlock p. 70 e Wizard p. 77). Pacotes de antecedentes preservam o catálogo F04-C. Os testes percorrem todas as referências de itens, preços, pesos e propriedades dos catálogos de armas, armaduras, escudo, ferramentas e equipamentos; focos arcanos ausentes do catálogo foram incluídos. Bastões de foco que também são quarterstaff referenciam o registro de arma existente, sem duplicar suas propriedades.

Armas usam preço em cobre e peso em libras do Equipment, pp. 90–91; armaduras, escudo e foco arcano seguem pp. 92–95. Propriedades de armas provêm dos registros SRD e são avaliadas por referência. A projeção inclui treinamento de armadura/escudo, requisito de Strength para velocidade, desvantagem de Stealth e propriedade Heavy. Armadura sem treinamento impõe desvantagem em testes de Força/Destreza e impede conjuração; escudo sem treinamento não concede seu bônus. Carga deriva de Strength e categoria de tamanho; moedas pesam 1 lb por 50 moedas. Não se misturam as regras de equipamentos de 2014.

As regras de capacidade de carga e empurrar/arrastar/erguer são referenciadas ao glossário SRD, p. 177. A penalidade de propriedade Heavy usa o requisito de 13 de Força ou Destreza conforme a arma e a regra oficial. Proficiência de arma/ferramenta é informativa; a resolução de ataque permanece fora do escopo.

## F07-A — inventário e economia na ficha

`src/engine/characters/inventory-economy.ts` implementa aquisições idempotentes, compra por preço de catálogo, remoção/consumo de unidades, ajuste monetário em peças de cobre e equipagem por slot. Preços, referências e compatibilidade vêm dos catálogos e de `starting-equipment.ts`; CA, peso, capacidade, proficiências e impedimentos continuam projetados pelas regras F03/F04. Compras debitam o preço total antes da persistência e não permitem saldo negativo. Valores restantes são devolvidos como troco em moedas menores.

`currencyGrants` preserva a origem de cada concessão inicial; `currencyTransactions` registra alterações em cobre com IDs estáveis para repetição idempotente; a carteira materializada deve corresponder a esses lançamentos. Personagens legados que só tinham o saldo materializado recebem um lançamento de abertura na primeira transação. `inventoryEventIds` evita duplicar saque/aquisição quando o mesmo evento é reaplicado. O `CharacterService` continua fazendo toda leitura e gravação sob a chave local da conta ativa.

F17-A usa essas mesmas operações para recompensas: XP tem ledger `experienceEventIds`, e cada evento deriva IDs estáveis para crédito monetário e aquisição de item. Assim, concluir duas vezes o mesmo objetivo não altera saldo nem quantidade do inventário. O conteúdo atual concede 500 CP e uma bolsa de componentes pela conclusão do mistério; efeitos de uso dessa bolsa continuam não executáveis.

A ficha permite comprar, registrar um achado, remover/consumir quantidade, equipar/desequipar e receber/gastar moedas. Remover ou consumir unidades equipadas é rejeitado até que sejam desequipadas. A ação de consumo reduz a quantidade; efeitos de itens que não tenham regra executável não são simulados. Lojas, venda, crafting e efeitos do catálogo completo permanecem fora do escopo MVP.

Validação F07-A: 561 testes em 60 arquivos; build Pages aprovado com aviso CSS preexistente em `miniature-appearance-editor.css`; diff-check aprovado. Edge confirmou compra de mochilas e armadura, consumo de uma unidade, equipagem com CA recalculada, ajuste de moedas e persistência após reload; uma segunda conta não acessou o personagem. Capturas e medidas estão registradas em `docs/ROADMAP.md`.
