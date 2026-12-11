# F03-H — Auditoria e validação integrada do motor

## Escopo

F03-H integra a auditoria de regras F02/F03-A–F, os catálogos versionados da F03-G e os testes de integração em `src/engine/rules/integration.spec.ts`. A referência normativa é o [SRD 5.2.1 oficial](https://www.dndbeyond.com/srd), publicado pela Wizards of the Coast sob CC BY 4.0. O hub oficial continua apresentando 5.2.1 como a versão inglesa mais recente (atualizado em 2 de março de 2026). As páginas citadas na matriz são as páginas impressas do [PDF oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf).

F03-G adiciona 15 catálogos estáticos e adaptadores, sem tela de criação. O motor de regras segue TypeScript puro e sem dependência Angular. Marcações `pending` indicam dados que ainda não são executados; contratos informativos não equivalem a regras aplicadas.

## Matriz de integração

| Regra | Estado da implementação | Cobertura dos testes | Dependências futuras | Referência oficial | Pendências identificadas |
|---|---|---|---|---|---|
| F02: parser, dados suportados, limites e modificadores | Executado pelo motor puro; uma expressão e um grupo de dados por chamada | Unitários: expressões válidas/inválidas, limites, fontes aleatórias e faces; integração: F03-A, F03-C, F03-D e F03-F | Interface/histórico pertencem à camada da aplicação | SRD 5.2.1, D20 Tests, p. 6 | Não é um parser de expressões compostas; não atribui consequências a faces naturais |
| Vantagem/desvantagem d20 | Executado: dois d20, seleciona maior/menor; modos opostos se cancelam | Unitários F02/F03-C e integração com Expertise e condições | Ataques e outros consumidores d20 | SRD, D20 Tests, p. 6 | Sem regra própria para acúmulo; as fontes explicativas são preservadas no resolvedor F03-C |
| Geração aleatória 4d6, array padrão e modificadores de atributo | Executado: F03-A compõe F02; modificador usa score efetivo | Testes F03-A e fluxo determinístico integrado da geração até teste de perícia | Catálogo/modelo de personagem da F03-G e criação F04 | SRD, Ability Scores and Modifiers, p. 6; Character Creation, pp. 21–22 | Atribuição dos valores a atributos é entrada do chamador; não há ficha de personagem |
| Point buy e aumentos de antecedente/progressão | Executado em funções puras com limites contextuais | Testes unitários de custo, atribuição, limites e aumento | Backgrounds, classes e progressão caracterizados por F03-G/F04/F17 | SRD, Character Creation, pp. 21–22; Ability Score Improvement, p. 87; Epic Boon, p. 88 | Sem catálogo de antecedentes, classes ou progressão aplicada automaticamente |
| Bônus de proficiência, perícias, Expertise e meia proficiência | Executado por cálculo sob concessões fornecidas e rastreadas | Unitários F03-B/C e integração: proficiência, Expertise, vantagem e desvantagem | Catálogos e concessão por classe/antecedente em F03-G/F04 | SRD, Proficiency e Skills, pp. 8–9 | Alvos de ferramentas/armas são identificadores textuais; não há concessão automática por classe |
| Testes de atributo, perícia, ferramenta e salvaguardas | Executado por `resolveD20Test`; integra F02, F03-A/B/E | Unitários F03-C/E e cenários integrados; aleatoriedade controlada | Ataques, salvaguardas contra morte e consumo persistente de Inspiração Heroica | SRD, D20 Tests, pp. 6–7; Proficiency, pp. 8–9 | CD customizada e semântica das circunstâncias são entradas do chamador; Inspiração é declarada como gasta, sem inventário do recurso |
| Condições: vantagens, desvantagens, penalidades e falhas automáticas em testes | Executado apenas nos domínios d20 declarados; efeitos retornam fontes | Unitários F03-E/C e integração: Envenenado, Exaustão e Restrained em salvaguarda | Ataques, ações, alvos, movimento e dano | SRD, Rules Glossary, pp. 179–190 | Os efeitos restantes das condições são contratos; não devem ser tratados como regras executadas |
| Condições derivadas, imunidades e durações | Derivação/estado executados; movimento e dano são projeções informativas | Testes unitários de origens, expiração, Petrificado e condições implicadas | Tabuleiro, aplicação de dano tipado e ciclo de turnos | SRD, Rules Glossary, pp. 179–190 | Petrificado ainda não reduz dano no F03-D; condições não conduzem combate nem movimento |
| Pontos de vida, dano, cura e PV temporários | Executado no F03-D; dano consome PV temporários primeiro e cura não os restaura | Testes unitários e integração de absorção, dano e descanso | Combate, tipos de dano, resistências e estados de morte | SRD, Damage and Healing, pp. 16–18 | F03-D recebe dano sem tipo; resistências/imunidades de condição aguardam consumidor compatível |
| PV máximos e alterações de Constituição | Executado por nível rastreável e recálculo explícito do modificador de Constituição | Unitários F03-D e fluxo integrado de alteração de Constituição e descanso | Efeitos de atributos/campanha e ficha F04/F06 | SRD, Character Creation e Gaining a Level, pp. 21–23 | Chamador deve recalcular PV ao mudar Constituição; modificações de atributo não acionam efeitos automaticamente |
| Dados de Vida por classe e multiclasse | Executado: alocações por classe, agregação por tamanho, gasto e restauração | Unitários F03-D/F e integração de gasto/recuperação multiclasses | Modelo de personagem e progressão F03-G/F04 | SRD, Multiclassing — Hit Points and Hit Point Dice, p. 25; Classes, pp. 28+ | Sem classes fora do SRD e sem nível de personagem integrado |
| Descanso curto, dados de vida e recursos genéricos | Executado com tempo de jogo explícito; benefícios interrompidos não são concedidos | Testes F03-F e integração de interrupção por dano | Recursos concretos de classes/magia em F03-G/F04/F12 | SRD, Rules Glossary — Short Rest, p. 187 | O motor não decide quais características recuperam; dados de recurso vêm do chamador |
| Descanso longo, Exaustão, Constituição e PV máximos reduzidos | Executado quando requisitos/eventos são fornecidos; Exaustão reduz um nível | Testes F03-F e integração de recuperação de Exaustão/PV | Sono como condição temporária, recursos específicos e progressão | SRD, Rules Glossary — Long Rest, p. 185; Temporary Hit Points, p. 18 | Sem eventos automáticos de tempo ou sono; reduções restauráveis têm que ser registradas explicitamente |
| Interrupções e janela de descanso curto dentro do descanso longo | Executado para eventos informados em ordem, janela mínima de uma hora e hora adicional por interrupção | Testes F03-F; integração cobre interrupção que invalida descanso curto concluído | Simulação de combate, magia e atividade física | SRD, Rules Glossary — Long Rest, p. 185 | Causas são fornecidas pelo chamador; não há detecção automática de interrupção |
| Classe de Armadura e modificadores | Executado com uma base, contribuição de Destreza, escudo treinado e modificadores identificados | Unitários F03-D e integração com fórmula sem armadura e efeito acumulado; duplicata rejeitada | Catálogo de equipamento e efeitos em F03-G/F07/F11 | SRD, Armor Class, p. 6; Equipment — Armor, p. 92 | Categorias e perfis de armadura são genéricos; `stackingKey` precisa vir estável da origem do efeito |
| Validação de entradas e estados cruzados | Executado em cada motor; estados incoerentes são rejeitados antes de aplicar descanso/rolagem correspondente | Testes negativos unitários e integração com PV inconsistente e amostra aleatória inválida | Validação de payload persistido e migração/modelos em F03-G/F18 | Regras de validação distribuídas pelas seções acima | Os motores não validam um modelo agregado de personagem, pois esse contrato ainda não existe |

## Auditoria: achados e decisão

- Não foi reproduzida divergência mecânica nos caminhos auditados contra o SRD 5.2.1. Em especial, a recuperação integral dos Dados de Vida ao concluir um Descanso Longo está correta para o SRD 2024 consultado (não aplicar a regra de meia quantidade do SRD 2014).
- O trabalho anterior deixou contratos preparatórios que podem parecer execução completa se lidos sem a coluna `execution`: movimento, ataques, ações, alvos, resistências e imunidades de dano ainda não são consumidos pelos respectivos motores.
- A validação das entradas cruzadas é responsabilidade de cada consumidor (por exemplo, o estado de descanso confere Constituição contra a trilha de PV). Ainda não existe estado agregado de personagem que imponha invariantes entre todos os motores; esta integração depende dos modelos da F03-G/F04.
- Não houve correção de motor: os testes de integração foram escritos contra os contratos existentes, e a suíte confirmou os resultados previstos. Assim, nenhuma regra funcional foi refatorada por preferência.

## Novos cenários integrados

`src/engine/rules/integration.spec.ts` cobre com fonte determinística: geração 4d6 → modificador → teste proficiente; Expertise com vantagem/desvantagem e cancelamento; condições e Exaustão em testes/salvaguardas → recuperação em descanso longo; PV temporários → dano → alteração de Constituição → PV máximos/recuperação multiclasse; CA com modificador e chave de acúmulo repetida; descanso curto interrompido por dano; estado de PV inconsistente e amostra aleatória inválida.

Cobertura observada nesta branch: **278 testes em 23 arquivos aprovados**. A cobertura de regras acima significa cobertura de cenários de comportamento listados nos testes, não cobertura percentual de linhas.

## Validação da branch

Base: `421fb53` (`main`/`origin/main` no momento de criação do worktree). Resultados após inclusão dos cenários integrados:

- `npm.cmd test -- --watch=false`: 278 testes em 23 arquivos aprovados.
- `npm.cmd run build`: build de produção aprovado.
- `tsc.cmd --noEmit -p tsconfig.app.json`: verificação TypeScript aprovada.
- `git diff --check`: registrado após a auditoria final do diff.

O Node.js 26.14.0 portátil da máquina foi usado adicionando seu diretório ao `PATH` do processo. As dependências foram completadas somente em `node_modules` ignorado dentro do worktree para contornar a cópia inicial incompleta; nenhum arquivo versionado do checkout principal foi alterado.

## Registro inicial da F03-H

Na branch de trabalho inicial, a F03-H aguardava a integração da F03-G. Essa pendência foi resolvida na validação final abaixo.

## Validação integrada final (2026-12-02)

- Integração Git: `feature/f03-h` foi incorporada a `main` por cherry-pick do commit `ffd2ea6`; sem conflitos. F03-G já estava em `main` no commit `725e735`.
- Catálogos: 15 arquivos, 867 registros. JSON, categorias, contagens do manifesto, IDs únicos e todas as referências entre catálogos foram verificados por script local; nenhum erro encontrado.
- Adaptadores: testes ligam as perícias do catálogo aos identificadores/atributos F03-B e classes aos dados de vida F03-D. Classes sem suporte (ex.: Artificer) são rejeitadas em vez de receber um dado inventado.
- Regras: 305 testes em 26 arquivos passaram; TypeScript estrito passou; build de produção passou. O build emite um aviso de orçamento CSS da home (7,97 kB contra 4,00 kB recomendado). `git diff --check` passou, com aviso de conversão LF/CRLF.
- SRD: a revisão não reproduziu divergências nos caminhos executados e a matriz registra cenários exercitados. O catálogo deriva de Open5e filtrado por `srd-2024`, cuja revisão de origem é identificada como SRD 5.2; a comparação de categorias/contagens com 5.2.1 não representa auditoria linha a linha de cada campo. Permanece necessária uma revisão mecânica detalhada de transcrição antes de tratar todos os registros como autoridade validada.
- Cobertura: comportamento documentado na matriz, sem alegar percentual de linhas. Os cenários integrados cobrem geração → modificador → teste proficiente; Expertise e vantagem/desvantagem; condições/Exaustão e descanso; PV temporários, dano, Constituição, descanso e multiclasse; CA e chaves de acúmulo; interrupção e entradas inválidas.

### Contratos e pendências para F04

F04 pode reutilizar o motor de atributos e os fluxos de geração, os nomes/atributos de perícias, os cálculos de bônus de proficiência, os registros de classes/dados de vida e a progressão de PV. Os catálogos de espécie, classe, antecedente e talentos estão carregáveis, mas são dados de referência. Ainda não há modelo agregado de personagem, validação de invariantes da ficha, composição automática de escolhas/concessões por classe ou antecedente, nem aplicação de traços raciais, talentos e características. F04 precisa definir esses contratos e selecionar explicitamente conteúdo executável; não deve assumir que todo texto mecânico catalogado já tem motor.

No corte original da auditoria F03-H (2026-12-02), continuavam para sistemas futuros ataques/combate, movimento/alvos, defesas tipadas, efeitos completos de equipamento, magias/características, progressão, eventos automáticos e persistência. F09-A, F11-A e F15-A acrescentaram depois consumidores delimitados; as pendências atuais e seus limites estão nas seções e documentos posteriores abaixo. Petrificado ainda não reduzia dano naquele corte; o motor de PV recebeu a integração F15/F11 documentada em [HIT_POINTS_ARMOR.md](HIT_POINTS_ARMOR.md).

### Consumidores adicionados por F11-A (2026-12-09)

O ciclo de combate em `src/engine/adventure/combat.ts` agora consome ataques, alvos, CA, iniciativa, movimento/reação e os domínios de condição usados pelo encontro. Dano tipado usa `applyDamageWithDefenses`; resistência/vulnerabilidade simultâneas ao mesmo tipo se cancelam. `HitPointTrack` passou a representar também PV simples de criatura (`kind: 'creature'`) sem progressão de classe. O recorte auditado de criatura é somente Goblin Minion, identificado em [COMBAT.md](COMBAT.md); o restante dos registros de monstro continua dado estático.

Condições de ataque têm proveniência e aplicam vantagem/desvantagem conforme o atacante, alvo, distância e invisibilidade perceptível. Incapacitado bloqueia ação, ação bônus, reação e deslocamento voluntário. Iniciativa empatada mantém a ordem declarada como adjudicação determinística do DM no modo solo. F12-A ainda deve executar magias e habilidades; F13-A ainda deve ampliar/adaptar criaturas do conteúdo da aventura; F18-A ainda deve persistir e retomar o runtime.

Validação F11-A: `npm.cmd test -- --watch=false` aprovou 615 testes em 66 arquivos; build padrão e Pages concluíram. Casos incluíram vitória, derrota após salvaguardas, estabilização, 20 natural, ataque crítico, paredes, alcance, Desengajar/Ataque de Oportunidade, recurso repetido, cura, imunidade/resistência/vulnerabilidade, fuga válida, condição Invisível e idempotência. O estado é serializável, sem estruturas DOM/Angular no motor.

### Resultado

F03-A–H e a integração dos catálogos atendem ao escopo documentado: motores suportados executáveis, referências verificadas, cobertura comportamental registrada e limitações explicitadas. F03 pode ser marcada concluída com a ressalva de que regras e registros classificados como pendentes pertencem aos sistemas futuros; isso não certifica a transcrição mecânica de todos os 867 registros.
