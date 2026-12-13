# Personagens — F04-A

## Modelo

`src/engine/characters/character.ts` define `CharacterRecord`, um agregado puro em TypeScript. Ele compõe `AbilityScoreSet`, `ProficiencyGrant`, `HitPointTrack`, `ConditionState` e `RecoverableResource` dos motores existentes. Nível total é derivado da soma da progressão por classe; o primeiro item da progressão identifica a classe inicial. Bônus de proficiência, Dados de Vida agrupados, especializações (Expertise) e CA são derivados pelos motores F03. Nenhum desses resultados derivados é armazenado em duplicidade.

Espécie, classe, subclasse, antecedente, talentos, idiomas, itens, equipamentos e magias são referências por ID/categoria aos catálogos F03-G. O registro guarda `catalogSnapshot` com versão do formato e versão da origem SRD. `isCatalogCompatible` permite detectar incompatibilidade; cada leitura também verifica que as referências ainda existem. Uma versão de catálogo diferente não apaga nem reescreve o snapshot do personagem. Referências removidas invalidam a leitura e preservam o payload original para recuperação.

O registro contempla XP, escolhas de perícia, concessões explícitas, inventário/equipamentos, movimento, condições, recursos recuperáveis, narrativa, referência opcional de aparência e datas ISO de criação/atualização. Expertise é derivada de concessões `rank: expertise`. Aparência aceita somente uma referência (por exemplo, uma chave ou caminho), nunca bytes ou URL `data:image`.

## Estados e conclusão

- `draft`: estado inicial; escolhas incompletas são permitidas e não é jogável.
- `complete`: só pode ser alcançado por `CharacterService.complete`, após validação de referências, origem, classe e progressão, atributos, proficiências, talento, idiomas, equipamento, PV, CA e deslocamento.
- `in-adventure`: o modelo aceita o estado com `campaignId`, mas F04-A não oferece vínculo/desvínculo de campanha. Esse fluxo pertence a uma etapa futura.

`isCharacterPlayable` retorna falso para rascunhos e valida novamente qualquer estado jogável. A validação de conclusão confere as duas salvaguardas da classe inicial usando os dados SRD do catálogo, duas perícias proficientes, um talento de origem, Comum e dois idiomas adicionais, além de equipamento inicial. Ela não concede capacidades. A escolha de classe/espécie usa F04-B; antecedentes, talentos e idiomas usam F04-C. Benefícios de espécie/classe e efeitos de talentos não são aplicados automaticamente.

## Persistência e migração

`CharacterService` exige sessão ativa em `LocalAccountService` para todas as operações. Cada conta guarda vários personagens em chave própria de `LocalStorageService`, isolada pelo nickname normalizado e pela data de criação imutável da conta. A data impede que uma nova conta que reutilize o mesmo nickname recupere dados da conta apagada. O payload usa o envelope versionado existente, mais `formatVersion` próprio do conjunto. O formato v1 conserva IDs já utilizados em `reservedIds`, inclusive após exclusão, para não os reutilizar. Criar, salvar, obter por ID, listar, atualizar, concluir e excluir são operações explícitas. `id` e `createdAt` não são editáveis; transições de estado têm guardas próprias.

O migrador aceita o formato legado v0 e a coleção não versionada `records`. Ele acrescenta os campos ausentes como valores vazios de rascunho e preserva propriedades antigas desconhecidas. O novo payload só substitui o anterior depois que migração e validação terminam. Versões futuras desconhecidas e registros malformados geram erro sem sobrescrever o conteúdo salvo. Dados sem snapshot são marcados `legacy-unknown` e aparecem incompatíveis até revisão. Excluir uma conta ainda não limpa seus registros de personagem órfãos; eles continuam inacessíveis sob a chave que inclui a data de criação da conta.

### Compatibilidade planejada com pacotes (ainda não implementada)

`catalogSnapshot` v1 não identifica pacote, ruleset ou versão semântica do conteúdo. A transição de v0.2 planeja adicionar `contentSet` opcional com pins resolvidos aos personagens novos, sem remover nem reinterpretar `catalogSnapshot`, referências antigas, `reservedIds` ou ledgers. Personagens existentes devem continuar abrindo pelo conjunto SRD padrão quando suas referências forem resolvidas por aliases; conteúdo desconhecido/incompatível deve permanecer preservado e bloquear sobrescrita automática. Uma ficha/campanha que dependa de um pacote não poderá continuar com substituto silencioso se esse pacote for desabilitado. Migrações futuras serão sequenciais e validadas antes da gravação; não se altera o formato v1 nesta documentação como se a capacidade já existisse. Contratos propostos em [ARCHITECTURE.md](ARCHITECTURE.md#direção-pós-mvp--pacotes-e-regras-modulares-2026-12-12).

## SRD e limites desta etapa

A forma cobre origem, classe, XP/nível, seis atributos, proficiências, PV, Dados de Vida, CA, movimento, idiomas, talento e equipamento descritos em Character Creation, Level Advancement, Ability Scores, Proficiency, Armor Class e Equipment do [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf). F04-A não implementa escolhas automáticas nem executa características, magias ou efeitos de itens. A progressão de XP/nível manual descrita nesta etapa foi posteriormente integrada em F17-A; veja [Progressão de personagem](#f17-a--recompensas-e-progressão).

F04-A não cria interface, galeria, miniaturas ou integração com perfil/campanha. Não altera imagens nem persiste conteúdo visual binário.

## F00-R1 — regressões verificadas no criador

O criador apresenta os doze IDs de classe do catálogo porque todos têm dado de vida reconhecido pelo adaptador F03. Chromium selecionou cada um dos doze cards pela interface sem erro; a criação completa foi feita em navegador apenas para o Ranger nesta revisão, e as outras onze conclusões permanecem por validar. A regressão de Ranger nível 1 estava no motor de conjuração, documentada em [SPELLCASTING.md](SPELLCASTING.md); a validação de conclusão continua exigindo as magias preparadas aplicáveis.

Na interface, os aumentos de atributo do antecedente (`+2/+1`) agora preservam a primeira escolha antes da segunda e atualizam o par quando a segunda é selecionada. O nome do personagem é mantido em `nameDraft`: campos de identidade como idade, altura e peso podem substituir o objeto de rascunho e não devem apagar o nome digitado. O wizard sincroniza esse campo ao persistir ou avançar e o restaura ao reabrir. Testes de regressão em `character-creator-page.spec.ts` cobrem seleção parcial, identidade completa e nome salvo. Chromium confirmou, com controles reais, criação, recarga e entrada na aventura de um Ranger nível 1; a criação completa das outras onze classes ainda precisa de validação de navegador.

### Retomada F00-R1 — cobertura de classes e edição (2026-12-11)

A pendência histórica acima foi encerrada: Playwright/Chromium completou os doze personagens por controles reais, cobrindo escolhas obrigatórias de cada classe. A edição do Ladino foi salva pela interface, reaberta na biblioteca e confirmada após reload. Logs e capturas `artifacts/f00-class-*-complete.png` e `artifacts/f00-class-rogue-edit.log` são evidências mecânicas locais; não representam aprovação artística F05-J.

A seleção do kit inicial do Monge usa o ID `tools.alchemists-supplies`; `resolveDynamicChoice('proficient-tool')` passou a reconhecer IDs de catálogo e nomes legados. Regressão em `starting-equipment.spec.ts`. O catálogo de salvaguardas do Monge agora declara Força e Destreza conforme SRD 5.2.1, com regressão em `proficiencies.spec.ts`. O adaptador geral de ferramentas permanece orientado por IDs estáveis.

## F04-B — escolha de classe e espécie

O módulo puro `src/engine/characters/class-species.ts` fornece opções diretamente do índice dos catálogos F03-G. Só oferece classes reconhecidas pelo adaptador de classe/dados de vida F03-D; espécie e subclasse permanecem IDs do catálogo, sem cópia de dados nem aplicação automática de características. A subclasse é filtrada pelo vínculo estável `subclass_of.key` e exigida a partir do 3º nível. O total de níveis não pode exceder 20.

A validação de multiclasse usa os pré-requisitos do SRD 5.2.1, p. 25: valor 13 nos atributos exigidos por cada classe, incluindo a alternativa do Guerreiro e os pares de Monge, Paladino e Patrulheiro. Consulta o valor efetivo pelo motor F03-A. Como depende de atributos distribuídos, a elegibilidade de multiclasse só fica validável quando F04-D fornecer esses valores. Rascunhos podem manter escolhas incompletas.

Esta etapa limita-se a modelos, opções e validação: não inclui interface, concessões automáticas ou progressão de características.

## F04-C — antecedentes, talentos e idiomas

`src/engine/characters/origins.ts` projeta benefícios dos catálogos F03-G em contratos puros. Antecedentes usam metadados `mechanics.creation` no próprio JSON: os quatro fundos SRD têm atributos elegíveis, perícias F03-B, referência do talento de origem, ferramenta(s) disponíveis e pacotes A/B com quantidades, ouro e IDs de equipamento. A seleção de antecedente substitui somente concessões com fonte `background:<id>`; conserva fontes de classe/espécie e remove a fonte antiga do talento. O Soldier oferece quatro Gaming Sets pelo ID de ferramenta.

Os aumentos possíveis reutilizam `BackgroundAbilityIncrease` do F03-A e são enumerados (seis distribuições + uma opção de +1/+1/+1). Quando scores já existem, `getLegalBackgroundAbilityIncreaseOptions` verifica o limite efetivo de 20; não aplica os aumentos. F04-D continua responsável pela distribuição final.

Talentos são carregados e categorizados como Origin, General, Fighting Style ou Epic Boon. Pré-requisitos de nível, Strength/Dexterity e features de Fighting Style/Spellcasting são verificados com estado explícito, derivando features existentes do catálogo de classes quando integrados ao personagem. Repetibilidade é lida do texto-fonte do talento; Magic Initiate exige uma lista distinta em cada seleção. Benefícios sem motor consumidor são retornados como descrições estruturadas `pending`; em particular, atributos, escolhas de proficiência e magias não são aplicados automaticamente. A validação falha de forma fechada se surgir um pré-requisito de formato ainda desconhecido.

Os 19 idiomas têm metadado `languageCategory` (10 Standard, 9 Rare). Idiomas iniciais são Comum e dois idiomas Standard distintos; idiomas concedidos por qualquer fonte podem ser unidos pela referência estável, preservando todas as fontes sem duplicar o idioma. O campo `sources` em referências existentes de talento/idioma acrescenta proveniência sem copiar registros de catálogo. Campos são opcionais para leituras legadas; a versão do snapshot do personagem continua sendo a referência de compatibilidade do conjunto de catálogos.

Auditoria normativa: SRD 5.2.1, Character Backgrounds p. 83 e Character Creation pp. 19–20; Feats pp. 87–88. As descrições dos quatro antecedentes, perícias, ferramentas, talentos, atributos e equipamentos foram conferidas com o texto oficial. Os efeitos de talentos e concessões por espécie/classe continuam fora do motor; F04-C não introduz tela nem inicia F04-D/E/F/G.

## F04-D — distribuição de atributos

`src/engine/characters/ability-distribution.ts` registra no agregado `CharacterRecord` o método `standard-array`, `point-buy` ou `random-generation`. A seleção é permitida apenas em rascunhos; a troca de método invalida os valores, aumentos de antecedente e PV dependentes. Array padrão, compra por pontos, rolagens 4d6 descartando o menor e aumentos usam F03-A/F02; métodos não repetem tabelas nem fórmulas. O custo de point-buy e saldo são derivados dos custos F03-A. Uma nova rolagem aleatória exige uma operação explícita e bloqueia uma segunda rolagem do mesmo pool; os seis totais ficam persistidos em `abilityDistribution.generatedScores` e são validados sem consumir aleatoriedade na recuperação.

Os scores base e modificações com fonte ficam em `AbilityScoreSet`; o score efetivo é calculado pelo F03-A e não é duplicado no registro. `backgroundAbilityIncrease` guarda a escolha da F04-C; modificações são aplicadas por `applyBackgroundAbilityIncreases`, respeitam os três atributos do antecedente, ficam sob o limite 20 e são substituídas sem resíduos ao trocar de antecedente ou método. O formato de armazenamento v1 recebe propriedades opcionais aditivas, sem regravar registros antigos; novos personagens concluídos precisam de distribuição válida e dos aumentos quando o registro F03-G oferece os metadados de criação.

`deriveCharacterAbilityValues` projeta modificadores, 18 perícias, salvaguardas, bônus de proficiência, Percepção passiva, PV de nível 1 e CA desarmada pela composição dos motores F03-A/B/D. O salvamento/revalidação do agregado aciona as validações existentes de multiclasse (F04-B) e pré-requisitos de talentos (F04-C). Nenhum valor efetivo é mantido como segunda fonte de verdade.

Auditoria normativa: [SRD 5.2.1, Generate Your Scores e Adjust Ability Scores, p. 20 (PDF p. 21)](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=21): array 15/14/13/12/10/8; point-buy de 27 pontos, scores 8–15 e custos da tabela; seis conjuntos de 4d6 mantendo os três maiores; aumentos de antecedente +2/+1 ou +1 em três atributos distintos, sem elevar score acima de 20.

Validação parcial nesta worktree: 106 testes de motores F02/F03/F04-A/B/C/D em cinco arquivos aprovados. Suíte Angular completa, TypeScript da aplicação/testes e build Pages não compilam na base `d9189b7`, por erros fora desta etapa: import `normalizeNickname` ausente em `local-profile.service.ts` e argumentos `allowReservedCreator`/`allowReservedNickname` incompatíveis em `profile-page.ts`. Nenhum arquivo de perfil/Home foi alterado pela F04-D; `git diff --check` e deploy ainda dependem de validação final.
Atualizacao da validacao: vitest run --globals src/engine aprovou 241 testes em 14 arquivos.

### Atualização da integração e validação (2026-12-04)

A branch também integrou `a1776d6` de `main`, que restaurou a compilação dos arquivos de perfil. Na versão integrada, TypeScript da aplicação e dos testes passou; `npm test -- --watch=false` executou 365 testes, com 360 aprovados e 5 falhas nos testes preexistentes de perfil/Home (F01), fora da F04-D. `npm run build:pages` passou, com avisos do bundle inicial (562,03 kB / 500 kB), CSS Home (7,83 kB / 4 kB) e Legado (7,87 kB / 4 kB). A comparação executada em 2026-12-04 confirmou as mesmas cinco falhas em `main` e `feature/f04-d`: duas em `local-profile.service.spec.ts`, uma em `local-account.service.spec.ts`, uma em `profile-page.spec.ts` e uma em `app.spec.ts`. São pendências independentes de Perfil/Home e não regressões da F04-D. F04-D validada: 241 testes de motores em 14 arquivos; TypeScript app/spec; build Pages; `git diff --check`. Build emite avisos conhecidos: bundle inicial 562,03 kB/500 kB, CSS Home 7,83 kB/4 kB, CSS Legado 7,87 kB/4 kB.
## F04-E — perícias e proficiências (2026-12-04)

`src/engine/characters/proficiencies.ts` deriva escolhas e concessões rastreadas por origem no agregado. `reconcileCharacterProficiencies` recompõe concessões de classe, espécie, antecedente, talento e subclasse no save/update/complete; remove fontes antigas, preserva origens independentes e mantém o F03-B como autoridade para bônus sem empilhamento. Inclui listas/contagens de perícias, salvaguardas iniciais, armas e treinamento de armaduras, concessões restritas de multiclasse, Human Skillful, Skilled, Expertise de Bard/Rogue/Ranger, Primal Knowledge de Barbarian, salvaguardas do Monk no nível 14 e Bonus Proficiencies do College of Lore. A escolha de ferramenta do antecedente Soldier fica vinculada aos IDs do catálogo. Escolhas obrigatórias são exigidas ao concluir personagens novos; registros anteriores sem `proficiencyChoices` mantêm as concessões F03-B já persistidas.

Auditoria: registros e regras comparados ao [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf), Character Creation pp. 19–25, classes pp. 27–78, proficiências p. 9 e treinamento de armaduras p. 97. Os catálogos contêm descrições, mas não metadados estruturados completos de perícias de classe; a matriz mecânica validada fica no motor TypeScript e usa referências de catálogo para itens nomeados. Benefícios não modelados ficam explicitamente fora do cálculo, sem inferência textual em runtime.
Integração e publicação F04-E (2026-12-04): 369/369 testes da suíte, 245 testes de motores, TypeScript app/spec, build Pages e git diff --check aprovados. Commit integrado em main: e78aff8. GitHub Actions Pages run 47350162759 concluiu SUCCESS; site publicado respondeu HTTP 200 e Last-Modified 2026-12-04 14:05:49 UTC. Avisos de orçamento existentes: bundle inicial 576,44 kB/500 kB, CSS Home 7,83 kB/4 kB e CSS Legado 7,73 kB/4 kB. F04-F não iniciada.

## F04-F — equipamentos iniciais

O motor `starting-equipment.ts` lê os pacotes de classe estruturados nos catálogos e os pacotes de antecedente de F04-C. Registra as referências, quantidades, moedas, origem dos grants e escolhas obrigatórias; resolve escolhas com os catálogos SRD já existentes. Apenas a classe inicial concede pacote. Trocar classe/antecedente durante o rascunho remove os grants obsoletos e preserva inventário independente; concluir impede novo recebimento. O modelo permite inventário não equipado e equipado, peso/carga e derivados de armadura, escudo, arma e ferramenta; não inclui interface, combate, ataques, compras ou inventário completo. Regras, tabelas auditadas, fórmulas e fontes estão em [EQUIPMENT.md](EQUIPMENT.md).

Compatibilidade: personagem salvo antes de F04-F sem `startingEquipment` continua legível como registro legado. Personagens novos carregam marcador explícito; não podem ser concluídos sem pacotes e escolhas obrigatórias. F04-F não altera Perfil, Home ou Mesa Arcana.

Validação integrada em `main` (2026-12-04): 258 testes de motores F02–F04 em 17 arquivos; suíte completa 382/382 em 36 arquivos; TypeScript app/spec, `npm run build:pages` e `git diff --check` aprovados. Build Pages: bundle inicial 579,09 kB/500 kB, CSS Home 7,81 kB/4 kB e Legado 7,91 kB/4 kB (avisos; todos abaixo do teto hard de 8 kB). A primeira tentativa na base `c85176e` mostrou Home CSS 8,66 kB e falhou; a main atualizou depois para `f048af6`, que corrigiu o limite sem alterações F04-F. Commit de implementação `f436c5a`; merge `ae0073f`; documentação de integração `34f9c20`; documentação de publicação `5561263`. Push de `main` concluído. GitHub Pages run [47359182118](https://github.com/AmandokaMagicka/AmandokaMagicka.github.io/actions/runs/47359182118) concluiu SUCCESS para `34f9c20`, e a atualização documental também foi publicada com SUCCESS no run [47359503521](https://github.com/AmandokaMagicka/AmandokaMagicka.github.io/actions/runs/47359503521). O site respondeu HTTP 200 em 2026-12-04 14:58:37 UTC; os bundles JS `main-AMLY4QIQ.js` e CSS `styles-V4G54RMI.css` responderam HTTP 200.

## F04-G — magias iniciais

O agregado persiste truques, magias preparadas, grimório e características por referências aos catálogos, com fonte e atributo de conjuração. `spell-selection.ts` valida listas, círculo aprendido por classe, limites e escolhas especiais. `spell-slots.ts` calcula espaços convencionais e de Magia de Pacto separadamente, inclusive multiclasse; `special-spells.ts` deriva concessões de classe/característica, subclasse, espécie e talento; `spell-reconciliation.ts` integra os motores ao `CharacterService`. Usos gratuitos usam `RecoverableResource` do F03-F; Wild Companion compartilha o recurso de Wild Shape. Salvamentos preservam gastos e removem concessões/escolhas que perderam sua origem ou requisitos, sem quebrar personagens antigos ou não conjuradores.

Estão cobertos Wizard Spell Mastery/Signature Spells, Warlock Mystic Arcanum e Contact Patron, Bard Magical Secrets/Words of Creation e Magical Discoveries do College of Lore, concessões Druid/Cleric/Paladin/Ranger, além de subclasses, espécies e talentos já suportados pelo motor. A auditoria normativa usa o [SRD 5.2.1 oficial](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf); motores, fronteiras e limites estão em [Conjuração e magias do personagem](SPELLCASTING.md).

A F04-G não inclui interface de seleção, execução de magias durante campanhas, combate mágico, efeitos, concentração ou animações. Validação desta entrega: 432 testes em 40 arquivos, TypeScript da aplicação e testes, build Pages e `git diff --check` aprovados.

## F04-H — nome, identidade e história do personagem

`CharacterRecord.name` é o nome obrigatório do personagem e permanece separado do nickname/identidade da conta. O bloco opcional `identity` guarda apelido, idade, gênero, altura em centímetros, peso em quilogramas, descrição da aparência e alinhamento (`lawful-good` a `chaotic-evil`, além de `unaligned`). Apelido e gênero são opcionais. `appearanceRef` continua sendo somente uma referência visual existente; não contém imagem nem substitui a descrição textual.

`narrative` guarda história pessoal, personalidade, ideais, vínculos, defeitos, objetivos e motivações; `notes` continua disponível para observações. Esses campos são dados narrativos e não produzem efeitos mecânicos. Durante o rascunho podem ser editados pelo `CharacterService.update`. Os valores fornecidos são validados: idade inteira de 1 a 1000; altura e peso positivos até 1000 nas unidades indicadas; texto do apelido/gênero limitado a 100 caracteres e aparência a 5000; alinhamento restrito aos valores do modelo. Para concluir um personagem novo, idade, altura, peso, aparência e alinhamento, além de história, personalidade, ideais, vínculos, defeitos, objetivos e motivações, devem estar preenchidos. A remoção do bloco de identidade de um rascunho novo é recusada pelo serviço.

Compatibilidade: `identity` e os novos campos narrativos são aditivos. Registros anteriores sem `identity` continuam válidos, inclusive quando já concluídos; `objectives` e `motivations` ausentes em narrativas antigas não invalidam a leitura. Personagens novos recebem `identity: {}` e precisam preencher os requisitos antes da conclusão. Nomes reservados para a conta da Criadora não são tratados como nickname de conta quando usados como nome/apelido de personagem. A persistência continua protegida pela sessão e pela chave isolada de cada conta.

Validação da F04-H: 434 testes em 40 arquivos, TypeScript da aplicação e testes, build Pages e `git diff --check` aprovados. Não há interface, miniaturas, geração automática de história ou alteração do perfil da conta.

## F05-A — modelo de miniaturas de personagens

`CharacterRecord.miniatureAppearance` guarda a personalização visual individual, separada dos campos mecânicos. O modelo versionado contém camadas independentes para corpo, tom de pele, rosto, olhos, cabelo, barba, características de espécie, roupas, armaduras, armas, escudos e acessórios. Cada camada tem ID estável, referência estática de asset PNG com transparência alfa, ordem inteira explícita (menor ao fundo) e, opcionalmente, cores hexadecimais em slots nomeados. IDs de camada e posições de sobreposição não podem se repetir; caminhos de assets ficam sob `assets/miniatures/`.

Personagens novos recebem uma configuração vazia. O campo é opcional no formato persistido, então personagens anteriores sem miniatura continuam legíveis sem migração destrutiva. `CharacterService` valida e persiste a configuração pelos fluxos usuais de leitura/atualização e conserva o isolamento por conta já aplicado ao agregado. O modelo não armazena bytes de imagem, não aplica efeitos mecânicos e não inclui catálogo de artes, interface ou composição/renderização; os caminhos permitem adicionar PNGs estáticos posteriormente.

Validação F05-A: `npm.cmd test -- --watch=false` — 466 testes em 45 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado. Os testes unitários do modelo e integrados do serviço cobrem tipos de componente, PNG alfa, cores, ordem, IDs, caminhos, compatibilidade legada e isolamento entre contas.

## F05-B — catálogo de componentes visuais

`public/data/character/miniature-components.json` organiza registros pelas 12 categorias de F05-A. IDs estáveis identificam cada componente/asset; cada registro guarda nome, categoria, caminho PNG alfa, ordem, dimensões de quadro, posição, âncoras normalizadas, compatibilidade de espécies/tipos de corpo, dependências visuais e variantes de cor. O espaço comum é um quadro PNG de 1024×1024 px, origem no canto superior esquerdo e coordenadas de âncora/posição normalizadas de 0 a 1. Os tipos de corpo iniciais são `humanoid-standard`, `humanoid-small` e `humanoid-large`.

As entradas estão disponíveis como dados de catálogo, enquanto `artworkStatus` diferencia as artes: nesta etapa todas estão `pending`, `availableImagePaths` está vazio e nenhum PNG substituto foi criado. O caminho reservado de cada imagem já é declarado para permitir incluir recursos artísticos depois por alteração do JSON. Variantes cromáticas usam IDs próprios e mapas de slots hexadecimais. `colorSlots` declara as cores RGB reservadas nos PNGs para permitir recoloração seletiva futura, preservando bordas e transparências. Regras de compatibilidade e incompatibilidade ficam nos dados e a validação identifica referências ausentes, IDs duplicados, dados geométricos fora do quadro e seleções incompatíveis. `MiniatureCatalogService` carrega o JSON pelo `PublicDataService` e verifica IDs de espécie contra `species.json`, preservando o caminho `/data/` do Pages.

O catálogo é somente estético e não altera regras, equipamento ou efeitos mecânicos. Esta etapa não inclui artes, interface nem renderizador. Validação F05-B: `npm.cmd test -- --watch=false` — 486 testes em 47 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado.

## F05-C — motor de composição de miniaturas

`composeCharacterMiniature` recebe a configuração F05-A, o catálogo F05-B e as referências de espécie/tipo de corpo. Resolve assets por ID estável e exige que categoria, caminho e contrato PNG alfa coincidam. Ausências, divergências, componentes indisponíveis, artes pendentes, incompatibilidades, dependências e variações sem slot são retornadas como ocorrências tipadas; camadas sem arte não viram imagens quebradas nem imagens substitutas. Camadas elegíveis usam a ordem persistida no personagem. O catálogo fornece as dimensões, posição e âncoras normalizadas; âncoras comuns alinham sobreposições ao corpo e a geometria preserva as proporções do quadro.

`MiniatureCompositionComponent` é standalone e reutilizável. Recebe composição, catálogo, espécie e tipo de corpo, então refaz a pilha quando esses inputs mudam. HTML/CSS sobrepõe PNGs em um contêiner proporcional; imagens alfa mantêm sua transparência original. Para cores, `MiniatureImageProcessorService` altera somente pixels RGB que correspondem aos slots declarados em `colorSlots`, mantém os bytes alfa e devolve PNG. O processamento de cor é executado apenas em camadas que pedem alteração. O componente não lê nem altera dados mecânicos.

Os testes usam pequenos PNGs RGBA sintéticos em base64 e fixtures de catálogo para verificar dimensões, canal alfa, sobreposição, ancoragem, compatibilidade, recoloração e mudança de inputs. Eles não são artes do produto. F05-C não inclui editor de personalização nem tabuleiro.

Validação F05-C: `npm.cmd test -- --watch=false` — 499 testes em 50 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado.

## F05-D — motor de personalização de aparência

`miniature-personalization.ts` concentra as operações estéticas sobre `CharacterMiniatureAppearance`: consulta de escolhas compatíveis, seleção/substituição e remoção de componentes personalizáveis, seleção de tipo de corpo, aplicação de variantes cromáticas declaradas pelo catálogo, restauração do padrão e reconciliação. A F05-D cobre corpo, tom de pele, rosto, olhos, cabelo, barba e características de espécie; roupas, acessórios e a representação do equipamento mecânico são descritos em F05-E.

As opções são resolvidas pelos IDs estáveis do catálogo e filtradas pelo tipo de corpo, espécie, dependências, incompatibilidades e estado da arte. Recursos ausentes, pendentes ou incompatíveis não são inventados. Na troca de tipo de corpo, o motor escolhe um corpo compatível disponível e mantém as escolhas ainda compatíveis; na troca de espécie, remove apenas camadas que deixaram de ser válidas. A restauração usa os componentes disponíveis do catálogo, sem definir caminhos próprios.

`CharacterService` reconcilia alterações de aparência e de espécie nos fluxos de salvamento, atualização e importação. Registros antigos sem `miniatureAppearance` continuam sem esse campo até uma edição estética explícita. A aparência permanece independente dos atributos, recursos e demais efeitos mecânicos; o serviço continua usando a chave isolada da conta ativa.

Validação F05-D: `npm.cmd test -- --watch=false` — 506 testes em 51 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado. Os unitários cobrem filtros, seleção, substituição, cores, remoção, restauração, troca de tipo de corpo/espécie e referências obsoletas; os testes integrados verificam persistência, isolamento, compatibilidade legada e preservação dos dados mecânicos.

## F05-E — personalização visual de equipamentos

Os componentes do JSON de miniaturas podem declarar `equipmentRefs`, referências exatas aos catálogos mecânicos de equipamentos, armas, armaduras e escudos. `MiniatureCatalogService` valida essas referências contra os JSONs SRD existentes. Os vínculos iniciais cobrem roupas de viajante, túnica, armadura de couro, espada curta, escudo e amuleto; cada componente continua identificado por seu próprio ID visual. Atributos visuais e IDs mecânicos não são convertidos entre si.

`reconcileMiniatureEquipment` recebe somente os espaços já equipados no registro F04-F e projeta os componentes visuais compatíveis nas camadas armor, weapon e shield. A sincronização acompanha equipar, desequipar, importar e salvar personagens; cores de camadas preservadas continuam válidas enquanto o item permanece equipado. Camadas de roupa e acessório podem ser escolhidas como estética independente e não escrevem no inventário nem nos espaços mecânicos. Itens sem vínculo, componentes incompatíveis, componentes pendentes e artes pendentes são retornados como ocorrências tipadas, sem criar imagem substituta.

As artes associadas permanecem `pending` no catálogo desta etapa; por isso, os vínculos já são verificáveis e expansíveis, mas não são apresentadas imagens de equipamento indisponíveis. Personagens antigos sem configuração visual continuam sem ela até receberem uma personalização explícita. A alteração dos campos estéticos não concede nem remove itens ou benefícios mecânicos.

Validação F05-E: `npm.cmd test -- --watch=false` — 511 testes em 52 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado. Os unitários cobrem associação, ordem, compatibilidade, preservação de roupas/acessórios, remoção de camadas ao desequipar, variantes cromáticas e arte ausente; os integrados cobrem referências aos catálogos SRD, persistência pelo serviço, legado e isolamento entre aparência e inventário.

## F05-F — interface de personalização de miniaturas

`MiniatureAppearanceEditorComponent` é integrado à biblioteca de personagens e reutiliza `MiniatureCatalogService`, as regras puras de F05-D, a sincronização de equipamentos F05-E e `MiniatureCompositionComponent`. A prévia central mostra somente as camadas de arte disponíveis; componentes sem arte permanecem identificados e desabilitados, sem imagem genérica. As categorias de corpo, pele, rosto, olhos, cabelo, barba, espécie, roupas, armadura, armas, escudos e acessórios ficam em controles compactos. Armaduras, armas e escudos refletem o equipamento já equipado; a interface estética não pode editá-lo.

O editor mantém uma cópia temporária da configuração. Cancelar fecha a edição sem chamar a persistência e sem alterar a aparência salva. Salvar envia somente `miniatureAppearance` pelo `CharacterService`; a aparência padrão usa as opções do catálogo e mantém o equipamento mecanicamente equipado. A composição e os controles se reorganizam para telas estreitas.

Capturas reais em Edge headless, com janela de desktop e viewport móvel:

- [Editor desktop](../artifacts/f05-f/miniature-editor-desktop.png)
- [Editor mobile](../artifacts/f05-f/miniature-editor-mobile.png)

As capturas mostram o estado atual do catálogo, em que as artes corporais e de roupas estão pendentes; a prévia apresenta uma área vazia informativa, sem arte substituta.

Validação F05-F: `npm.cmd test -- --watch=false` — 516 testes em 53 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado. Testes unitários cobrem categorias, estados pendentes, cores, restauração, cancelar e salvar; testes integrados cobrem persistência somente visual via biblioteca e cancelamento sem gravação.

## F05-G — integração das miniaturas com a ficha

A seção **Ver ficha** da biblioteca agora incorpora `MiniatureCompositionComponent` e o catálogo estático compartilhado. A miniatura usa a aparência persistida ou, para personagens antigos, uma configuração vazia compatível com o catálogo; a composição mantém as proporções e reconstrói quando o registro do personagem muda. O acesso **Editar aparência** abre o `MiniatureAppearanceEditorComponent` existente. Após salvar, `CharacterService` atualiza o registro da biblioteca e a miniatura recebe imediatamente a nova configuração.

A ficha projeta os espaços mecânicos já equipados usando `reconcileMiniatureEquipment`, sem escrever no inventário ou nos equipamentos. Vínculos ausentes, incompatibilidades e artes pendentes são identificados; o catálogo atual ainda não contém artes corporais, então o quadro informa a pendência e não mostra imagem substituta. A área se ajusta a telas desktop e mobile.

Capturas reais da ficha local, renderizada em Chromium com um personagem legado de demonstração:

- [Ficha desktop](../artifacts/f05-g/character-sheet-desktop.png)
- [Ficha mobile](../artifacts/f05-g/character-sheet-mobile.png)

Validação F05-G: `npm.cmd test -- --watch=false` — 518 testes em 53 arquivos aprovados; TypeScript da aplicação e testes aprovado; `npm.cmd run build:pages` aprovado; `git diff --check` aprovado. Testes integrados cobrem personagem legado, abertura do compositor e projeção de equipamento equipado sem alterar os campos mecânicos.

## F05-H — preparação para o tabuleiro tático

`src/engine/characters/miniature-tactical.ts` converte as seis categorias de tamanho em ocupação visual de uma grade parametrizada. No padrão de 5 pés, Tiny usa um subespaço de 2,5 pés (quatro por célula); Small e Medium usam 1×1 célula; Large, 2×2; Huge, 3×3; Gargantuan, 4×4. A leitura do tamanho reutiliza o campo mecânico estruturado ou o traço legado “Size” por `getCreatureSizeCategory`, também compartilhado com a projeção de capacidade de carga. A tabela adotada é a do [SRD 5.2.1, seção Combat](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf#page=14).

`placeTacticalMiniature` calcula o retângulo em pixels a partir de posição de grade, escala da célula e âncora de centro, base ou canto. `fitMiniatureComposition` reduz a composição para caber na ocupação sem distorcer ou cortar o canal alfa. `TacticalMiniatureTokenComponent` recebe aparência, catálogo, tamanho, coordenada, seleção e rótulos visuais; reutiliza `MiniatureCompositionComponent` para camadas e equipamento já sincronizados. Seleção e estados são somente indicadores de apresentação: o componente não move criaturas nem executa regras de combate. O mesmo contrato aceita NPCs e criaturas sem depender de `CharacterRecord`.

Artes corporais ausentes ou pendentes são sinalizadas sem substituir imagens. `MiniatureImageProcessorService` compartilha promessas de recoloração por asset e paleta, evitando refazer o mesmo processamento entre miniaturas; o cache é limitado a 256 combinações e remove resultados com falha.

Validação F05-H: 530 testes em 57 arquivos aprovados; TypeScript da aplicação e testes aprovado; build Pages aprovado; `git diff --check` aprovado. Os testes cobrem as seis ocupações, Tiny em quarto de célula, escalas, três âncoras, preservação de proporções, seleção/estados, camadas de equipamento, arte pendente e cache de recoloração.

## F05-I — encerramento integrado

O sistema de miniaturas F05-A–H está implementado: modelo visual versionado e persistido por personagem, catálogo estático validado, composição por camadas, personalização, sincronização de equipamentos, editor aprovado, miniatura na ficha, compatibilidade com registros antigos e token preparatório reutilizável. `CharacterService` mantém a aparência no agregado da conta ativa, preserva registros antigos sem o campo e reconcilia apenas mudanças visuais/equipamento já existente; testes de serviço cobrem leitura e escrita entre contas distintas. A suíte integrada verifica modelo, catálogo, composição, personalização, equipamento, editor, ficha e geometria/token tático.

O sistema funcional não significa que as ilustrações finais estejam prontas. Na conclusão da F05-I, `availableImagePaths` continuava vazio e os 13 registros de componentes do catálogo permaneciam com `artworkStatus: pending`; nenhum PNG artístico, imagem genérica ou recurso substituto havia sido criado. O editor, a ficha e o tabuleiro exibem o estado pendente e não quebram quando os arquivos de arte não existem. F05-H fornece somente geometria e representação reutilizável; F08-A usa essa geometria no tabuleiro e F09-A a consome para movimento, sem depender de arte final.

### Especificação para as artes definitivas pendentes

Produzir um PNG RGBA transparente por componente catalogado, usando o caminho declarado em `public/data/character/miniature-components.json` sob `assets/miniatures/components/`. O quadro comum é 1024×1024 px, origem no canto superior esquerdo; todos os registros atuais usam `position: { x: 0, y: 0 }`, então a arte deve ser exportada no quadro completo, sem recorte individual nem deslocamento embutido. Manter o posicionamento do desenho relativo às âncoras normalizadas abaixo e preservar o canal alfa; pixels transparentes devem permanecer transparentes, inclusive após recoloração. A cor de chave indicada por `colorSlots` é reservada para a região recolorível e não deve aparecer como cor final da arte. Não achatar sobre fundo opaco.

| Categoria e arquivo | Dimensão e posição | Âncoras normalizadas (x, y) |
|---|---|---|
| `body/humanoid-standard.png` | 1024×1024; (0, 0) | cabeça (0,50; 0,08), olhos (0,50; 0,16), pescoço (0,50; 0,23), ombros (0,34/0,66; 0,29), cintura (0,50; 0,57), mãos (0,16/0,84; 0,49), pés (0,40/0,60; 0,96) |
| `skin-tone/base.png` | 1024×1024; (0, 0) | pescoço (0,50; 0,23), mãos (0,16/0,84; 0,49) |
| `face/neutral.png`, `eyes/default.png` | 1024×1024; (0, 0) | olhos (0,50; 0,16); rosto também usa pescoço (0,50; 0,23) |
| `hair/short.png` | 1024×1024; (0, 0) | topo da cabeça (0,50; 0,08), olhos (0,50; 0,16) |
| `beard/short.png` | 1024×1024; (0, 0) | olhos (0,50; 0,16), pescoço (0,50; 0,23) |
| `species-trait/dragonborn-horns.png` | 1024×1024; (0, 0) | topo da cabeça (0,50; 0,08) |
| `clothing/traveler.png`, `clothing/robe.png`, `armor/leather.png` | 1024×1024; (0, 0) | pescoço (0,50; 0,23), ombros (0,34/0,66; 0,29), cintura (0,50; 0,57) |
| `weapon/short-sword.png` | 1024×1024; (0, 0) | mão direita (0,84; 0,49) |
| `shield/round.png` | 1024×1024; (0, 0) | mão esquerda (0,16; 0,49) |
| `accessory/pendant.png` | 1024×1024; (0, 0) | pescoço (0,50; 0,23) |

Os IDs, caminhos, ordem de camada, posição, âncoras, compatibilidade, cores reservadas e variantes do catálogo são a referência normativa para produção e integração das artes. A escala de personagem e a ocupação do token são calculadas pelos motores; a arte não deve ser redimensionada para o tamanho da célula.

Validação integrada F05-I: 530 testes em 57 arquivos aprovados (`npm.cmd test -- --watch=false`); TypeScript de aplicação e testes aprovado (`npx.cmd tsc -p tsconfig.app.json --noEmit` e `npx.cmd tsc -p tsconfig.spec.json --noEmit`); `npm.cmd run build:pages` aprovado; `git diff --check` aprovado. O build produz bundle inicial de 640,64 kB e reporta avisos de orçamento existentes; não impede a compilação. Interfaces F05-F e F05-G têm aprovação visual registrada. Publicação e commit exclusivos da F05 serão registrados em `MEMORY.md` após confirmação do Pages.

## F04-I — criação, retomada e edição

O fluxo em `CharacterCreatorPage` grava o mesmo registro por ID. Salvar não exige que os requisitos de conclusão tenham sido atendidos e retorna à biblioteca `/personagens`; a ação de concluir continua usando a validação mecânica completa. `CharacterService.updateProgress` permite que a tela de criação/edição persista escolhas intermediárias com avisos, enquanto `update` e `complete` preservam a validação estrita usada pelos demais fluxos. A biblioteca oferece edição para rascunhos, fichas concluídas e personagens em aventura, restaurando campos persistidos no criador sem duplicar o registro.

Pendências de regras são reunidas em um indicador expansível. A etapa de perícias apresenta cartões responsivos com estado selecionado e descrições localizadas. A etapa de magias inicia com todos os filtros neutros e lista o catálogo; fonte, círculo, escola, busca e tipo podem restringir a lista. A elegibilidade é indicada por cartão, e escolhas selecionadas continuam removíveis.

Descrições de perícias usadas pelos cartões estão traduzidas em `public/data/locales/pt-BR.json`. A auditoria F00 encontrou 87 traduções com `?` literal substituindo acentos cedilha; foram corrigidas e `catalog-localization.spec.ts` agora rejeita placeholders desse tipo e fixa exemplos de nomes. Os catálogos e textos permanecem em UTF-8 (`.editorconfig`). A inspeção também distingue a leitura padrão do PowerShell, que pode exibir acentos corretamente gravados como mojibake, de conteúdo realmente corrompido; para inspecionar arquivos no PowerShell, usar `Get-Content -Encoding utf8`.

## Exportação da miniatura

A biblioteca compõe as camadas visuais persistidas e exporta diretamente PNG com transparência, sem capturar elementos da tela. A opção com moldura desenha um contorno ornamental dourado no próprio canvas; a opção sem moldura mantém apenas a composição. Ambas preservam dimensões, cores e camadas do catálogo.

### Validação F04-I/J

`npm.cmd test -- --watch=false`: 533 testes em 57 arquivos aprovados. `npx.cmd tsc -p tsconfig.app.json --noEmit`, `npx.cmd tsc -p tsconfig.spec.json --noEmit`, `npm.cmd run build:pages` e `git diff --check` aprovados. Edge confirmou gravação de rascunho incompleto na biblioteca, reabertura do mesmo registro com o nome restaurado, 339 magias com filtros neutros e classificação de elegibilidade. Capturas reais: `artifacts/character-create-desktop.png`, `artifacts/character-create-mobile.png`, `artifacts/character-skills-desktop.png`, `artifacts/character-skills-mobile.png`, `artifacts/character-spells-desktop.png` e `artifacts/character-spells-mobile.png`. O Edge exportou `artifacts/miniatura-sem-moldura.png` e `artifacts/miniatura-com-moldura.png`; ambos sao PNG RGBA 1024x1024 com pixels externos transparentes, e apenas o segundo inclui moldura. As telas mobile em 390 px não apresentaram overflow e o navegador não registrou erros de página.

Na validação publicada da F05-I, o catálogo ainda declarava `availableImagePaths: []` e mantinha as 13 artes pendentes, portanto a exportação não produzia uma miniatura composta. As bases corporais atuais e as primeiras camadas registradas são descritas abaixo; itens restantes permanecem pendentes.

## F05-J — bases corporais e modularização inicial

O criador e a biblioteca reutilizam o mesmo editor visual, persistindo as escolhas no CharacterRecord. As bases masculina e feminina em PNG RGBA 1024×1024 mantêm a pose aprovada em ¾, o contorno forte e o sombreamento angular. As artes originais com rosto fechado foram preservadas; o catálogo agora referencia versões sem traços faciais para compor cada rosto em camadas.

Há camadas iniciais independentes para olhos, sobrancelhas, nariz, boca e um estilo de cabelo curto. O editor separa as categorias e oferece cinco cores de íris, cor personalizada preservando os tons de sombra, 35 opções de pele e cor personalizada de pele. A base feminina foi refeita a partir da referência enviada, preservando a silhueta atlética, as coxas marcadas e os punhos fechados, já sem rosto. As âncoras posicionam as novas artes sobre as duas bases; as opções de sobrancelhas, nariz, boca e cabelo ainda têm uma variação cada e são o ponto de partida da biblioteca modular.

O catálogo atual contém 22 componentes, 9 com arte disponível e 13 pendentes. Há três bases corporais PNG sem rosto, compartilhadas genericamente pelas nove espécies; portes padrão, pequeno e grande são tipos de enquadramento, não variações ilustradas. Continuam pendentes outras variações de rosto e cabelo, barba, orelhas e traços de espécie, roupas, armaduras, armas, tatuagens e acessórios, além de pontos de ancoragem e variações de pegada para equipamento. A cobertura visual disponível é uma pose ¾; outras direções exigem bases e camadas compatíveis. A seleção da base não tem consequência mecânica.

As entradas pendentes ainda cadastradas são body/humanoid-standard.png, skin-tone/base.png, face/neutral.png, eyes/default.png, hair/short.png, beard/short.png, species-trait/dragonborn-horns.png, clothing/traveler.png, clothing/robe.png, armor/leather.png, weapon/short-sword.png, shield/round.png e accessory/pendant.png. As camadas faciais e de cabelo disponíveis usam arquivos separados e não substituem essas entradas pendentes.

Validação desta etapa: 534 testes em 57 arquivos; TypeScript de aplicação e testes, build Pages e diff-check aprovados. Chromium confirmou seis camadas carregadas a 1024×1024, acesso às categorias de olhos, sobrancelhas, nariz, boca e cabelo, recoloração da íris e nenhum erro de página. Em viewport mobile de 390 px, não houve overflow horizontal. Capturas: artifacts/character-appearance-modular-desktop.png e artifacts/character-appearance-modular-mobile.png. A aprovação visual e a publicação continuam pendentes.

### Correção de uso do editor (2026-12-07)

O editor agora oferece um seletor explícito de base corporal masculina/feminina, separado do seletor de porte. A troca da base preserva a cor de pele personalizada. Olhos, nariz e boca usam novas camadas PNG transparentes em perspectiva de três quartos, com âncoras ajustadas aos pontos faciais das bases. A composição propaga a cor de pele escolhida às áreas sombreadas do nariz e da boca; os controles de cor aplicam a prévia durante a seleção. Validação: 537 testes em 57 arquivos, build Pages e `git diff --check` aprovados. Captura de navegador desta correção ainda não foi obtida.

O editor foi reorganizado conforme o mockup fornecido: categorias à esquerda, personagem em destaque ao centro e opções à direita. Em telas menores, as áreas são empilhadas. As artes e opções ainda pendentes permanecem identificadas no catálogo. Capturas reais no Edge: `artifacts/creator-reference-desktop.png` e `artifacts/creator-reference-mobile.png`; a base feminina e uma cor de pele foram selecionadas, sem erro de página ou overflow em 390 px. A revisão visual da Criadora permanece pendente.

### Redesenho da personalização

O editor apresenta categorias com ícones SVG, prévia sobre símbolo arcano independente da exportação, grade compacta com busca e filtro de disponibilidade, paletas, barra de ações, zoom, sorteio, restauração e enquadramento de retrato ou corpo inteiro. O botão Próximo salva a aparência antes de avançar. A vista em três quartos é a única perspectiva com arte disponível; as demais e a rotação estão identificadas como pendentes. Cores adicionais, mechas, lados e demais recursos dependem dos componentes e dados correspondentes, ainda não disponíveis. O seletor de base reflete corretamente a escolha salva ao reabrir. Capturas reais para revisão: `artifacts/creator-redesign-desktop.png` e `artifacts/creator-redesign-mobile.png`.

Após revisão visual da Criadora, o editor foi ampliado para a janela, com molduras angulares, menu maior, prévia dimensionada pela altura, controles laterais e barra compacta de perspectivas. No desktop, o catálogo e as categorias têm rolagem interna; no celular, as áreas são empilhadas. Capturas para nova revisão: `artifacts/creator-immersive-desktop.png` e `artifacts/creator-immersive-mobile.png`. A falta de artes limita a densidade real do catálogo em relação ao mockup; as demais perspectivas continuam pendentes.

### Encaixe da cabeça por base

As bases declaram pontos para centro da cabeça e do rosto, cabelo frontal e traseiro, orelha visível e transição entre maxilar e pescoço, além das âncoras faciais existentes. Cada arte facial ou de cabelo disponível declara encaixe próprio por ID da base, com âncora, escala, deslocamento e perspectiva ¾ direita; o catálogo valida as referências e o compositor recusa uma camada sem encaixe na base escolhida. A orelha oculta não recebe posição inventada. As escalas das sobrancelhas, olhos, nariz, boca e cabelo foram ajustadas por base. O enquadramento de retrato foi corrigido para preservar o topo do cabelo. Capturas reais no Edge para ambas as bases, com e sem o único cabelo disponível, em desktop e mobile: `artifacts/encaixe-*.png`. Outras combinações dependem de novas artes; perspectivas adicionais continuam pendentes.

### Base corporal andrógina

Adicionada a referência `miniature.body.humanoid-androgynous` ao catálogo visual, independente da identidade de gênero. A arte sem rosto foi extraída da imagem fornecida, com fundo transparente e enquadrada sem distorção no canvas 1024 × 1024. A base declara âncoras anatômicas próprias e 35 tons; a recoloração sombreada normaliza a luminosidade pela cor de origem, preservando variação entre cores claras e escuras. O Edge confirmou escolha, tom fantástico, gravação, reabertura e exportação/importação JSON; capturas: `artifacts/androgina-base-desktop.png`, `artifacts/androgina-base-mobile.png` e `artifacts/androgina-desktop-pele.png`. Os encaixes atuais de rosto e cabelo são adaptações provisórias das artes existentes e **não foram aprovados visualmente**; a interface informa essa pendência. Outros ângulos, tatuagens e personalização assimétrica continuam pendentes no projeto e não são declarados implementados pela nova base.

### Ajustes no editor de aparência

As bases são apresentadas como Base corporal 1, 2 e 3, mantendo seus IDs persistidos. Os tons naturais, fantásticos e personalizados ficam em Corpo; a categoria Pele saiu da navegação. Os botões de perspectivas foram ocultados, mantendo corpo inteiro e retrato. O asset de olhos foi editado para retirar os traços superiores semelhantes a sobrancelhas, mantendo a camada existente de sobrancelhas separada. Capturas Edge: `artifacts/sobrancelhas-base-1.png`, `artifacts/sobrancelhas-base-2.png`, `artifacts/sobrancelhas-base-3.png`, `artifacts/cores-corpo-desktop.png` e `artifacts/cores-corpo-mobile.png`. Maquiagem aparece como pendente; ainda faltam artes e máscaras registradas para boca e bochechas e persistência de intensidade/opacidade. A interface não apresenta esses efeitos como implementados.

### Par de sobrancelhas e edição independente (2026-12-07)

O ícone da categoria Sobrancelhas agora representa um único par. A arte em par foi separada em camadas transparentes para o lado esquerdo e direito; o editor alterna o lado ativo e permite escolher ou remover cada sobrancelha sem alterar a outra. A restauração e a aleatorização tratam os dois lados separadamente. Os assets de olhos, bases faciais e camadas de nariz e boca inspecionados não contêm sobrancelhas embutidas; a arte de olhos já está limpa e as bases faciais são sem rosto.

### Revisão visual F05-J (2026-12-11)

O editor de aparência agora expõe categorias de pele, olhos, sobrancelhas, nariz e boca, além das categorias já existentes. A seleção da paleta e cor personalizada de pele, o encaixe das bases, o par de sobrancelhas, nariz, boca, cabelo e o round-trip de aparência JSON foram exercitados pelos controles reais no Chromium a 1024 e 390 CSS px. Axe não encontrou violações no editor, e `document.documentElement.scrollWidth` e `document.body.scrollWidth` corresponderam à viewport nas duas larguras. O roteiro também exportou os modos PNG com e sem moldura e verificou a assinatura de arquivo PNG.

Pranchas comparativas de corpo e retrato, e capturas reais locais: `artifacts/f05j-f05j-body-comparison-1024.png`, `artifacts/f05j-f05j-body-comparison-390.png`, `artifacts/f05j-f05j-face-comparison-1024.png`, `artifacts/f05j-f05j-face-comparison-390.png`, `artifacts/f05j-f05j-editor-1024.png`, `artifacts/f05j-f05j-editor-390.png`, `artifacts/f05j-f05j-import-roundtrip-1024.png` e `artifacts/f05j-f05j-import-roundtrip-390.png`; capturas por camada usam o prefixo `artifacts/f05j-f05j-layer-`. PNGs baixados: `artifacts/f05j-f05j-miniature-no-frame-1024.png`, `f05j-f05j-miniature-framed-1024.png` e equivalentes em 390.

O catálogo declara 27 caminhos disponíveis, todos presentes; há mais 7 PNGs legados locais sem referência no catálogo, não expostos no editor. A interface mostra uma opção de olhos disponível e uma pendente, mas não dispõe de variantes alternativas aprovadas. As nove espécies usam as mesmas bases humanoides, sem anatomia específica de espécie. A compatibilidade técnica e a troca de imagem não certificam os traços nem suas proporções; a base andrógina e as combinações faciais continuam sob revisão da Criadora. Nenhuma base ou arte foi alterada nesta revisão. F05-J continua **sem homologação artística** e foi transferida para pós-MVP por decisão expressa; capturas não equivalem a aprovação.

## F06-A — ficha de jogo

## F09-A — deslocamento efetivo no tabuleiro

`AdventureBoardPage` consome `CharacterRecord.movement.walk` e aplica os efeitos já estruturados por `deriveConditionMovementEffects`: Exaustão reduz velocidade, condições incapacitantes levam velocidade a zero, Prone exige crawling e paga metade do deslocamento para ficar de pé, e Frightened bloqueia aproximação voluntária às fontes identificadas. A velocidade usada na prévia e na confirmação é fornecida ao motor puro `src/engine/adventure/movement.ts`, que valida novamente o percurso; componente e CSS não definem regras de custo ou colisão.

O tamanho da espécie determina o footprint por `getTacticalCellFootprint`; o motor verifica ocupação da entidade inteira em cada passo. Pequena e Média ocupam 5×5 pés, Grande 10×10, Enorme 15×15 e Imensa 20×20; Minúscula ocupa 2,5×2,5 pés dentro de um quadrado compartilhável. Movimentos de NPCs/criaturas podem usar o mesmo motor quando um consumidor fornecer velocidade mecânica validada; as entidades atuais das cenas F08-A ainda não declaram velocidades próprias. Ver [Tabuleiro de aventura — movimento e alcance](BOARD.md#movimento-e-alcance-f09-a).

`src/engine/characters/character-sheet.ts` projeta a ficha a partir do `CharacterRecord` e do índice/catalogo atual. A projeção deriva atributos e modificadores, bônus de proficiência, salvaguardas, perícias, percepção passiva, CA, movimento, PV/Dados de Vida, condições ativas/derivadas, recursos, equipamentos, inventário e magias/conjuração por meio dos motores F03/F04. Não persiste esses resultados derivados e não duplica regra dentro do componente Angular.

`CharacterSheetPage` usa a rota protegida `/personagens/:id/ficha` e a `CharacterService` account-scoped já existente. A biblioteca disponibiliza a ficha para registros concluídos ou em aventura; rascunhos e IDs de outra conta não são expostos. Testes de atributo, perícia e salvaguarda usam `resolveD20Test`; dano, cura e PV temporários chamam F03-D; gasto de espaços usa o recurso persistido F04. Cada ação grava o agregado original com `updateProgress`; ao recarregar, a página recompõe a projeção dos valores gravados. Ações completas de ataque, descanso e execução dos efeitos de magias continuam fora deste escopo.

Durante a integração, o registro `classes.fighter` em `public/data/character/classes.json` foi corrigido de Dexterity/Strength para Strength/Constitution, alinhando o catálogo ao mapa de salvaguardas já usado por `src/engine/characters/proficiencies.ts` e ao SRD 5.2.1. A inconsistência anterior impedia a conclusão estrita de um Guerreiro criado com os dados reais.

Personagens completos podem persistir 0 PV e morte para refletir o resultado de dano, continuam acessíveis para leitura e não são considerados jogáveis por `isCharacterPlayable`. `CharacterService.complete` impede concluir um rascunho com 0 PV ou morto. O retrato tenta reutilizar o compositor F05; catálogo ou arte ausentes deixam o aviso de arte pendente, sem bloquear funções mecânicas. F05-J continua pendente de homologação visual pela Criadora.

Referências de magia legadas sem `spellSelections` não registram tipo, origem nem atributo de conjuração; a projeção mostra esses campos como não registrados, sem presumir que sejam truques, características ou magias de Inteligência.

## F17-A — recompensas e avanço de nível

`src/engine/characters/progression.ts` guarda os limiares de XP do SRD 5.2.1, um ledger opcional `experienceEventIds` compatível com registros legados e a operação pura `applyAdventureReward`. Cada evento soma XP uma vez e reutiliza `transactCharacterCurrency`/`acquireCharacterItem` com IDs filhos estáveis para moedas e inventário. O personagem completo continua sendo a fonte de verdade, no armazenamento account-scoped existente; o ledger é JSON simples para o adaptador de campanha F18-A.

O runtime de combate concede XP conforme o valor `experience_points` do perfil de criatura carregado do catálogo e só no estado de vitória. A ativação do Altar Lunar concede XP; resolver o Eco Sem Nome concede XP e completa o objetivo, com mais XP, 500 CP e uma bolsa de componentes. Todos os gatilhos usam IDs próprios para impedir repetição. O conteúdo entrega 25 XP do Goblin Minion, 50 XP da exploração, 75 XP da investigação e 150 XP do objetivo: 300 XP para avançar do nível 1 para 2.

`advanceCharacterLevel` compõe o dado de vida de F03-D; permite método fixo do SRD ou rolagem F02, avanço em classe já possuída, subclasse catalogada no 3º nível e escolhas de +2 ou +1/+1 quando o catálogo declara Ability Score Improvement. A alternativa de escolher talento nessa melhoria ainda não está conectada. `CharacterService.updateProgress` mantém a gravação atômica no agregado e reconcilia concessões de proficiência, magias/espaços, equipamento e recursos; a ficha recalcula bônus de proficiência e valores derivados na leitura. PV atuais são preservados quando o máximo aumenta, conforme o contrato F03-D. Na conclusão de F17-A, Action Surge e várias progressões eram exibidas como indisponíveis; F17-B executa Action Surge e classifica explicitamente as características restantes de nível 1–2 na matriz abaixo.

### F17-B — características e recursos até o nível 2

`src/engine/characters/class-features.ts` mantém o contrato explícito de execução para **todas as 53 características de classe** que o catálogo `classes.json` concede nos níveis 1–2 das 12 classes. A spec compara nomes e níveis da matriz com o catálogo real, de modo que registro novo/removido exige classificação e motivo. A ficha projeta as características ativas como Executável, Parcial ou Indisponível; o resumo da aventura usa o mesmo contrato. Característica incompleta não ganha botão utilizável.

`reconcileClassFeatureResources` executa durante criação/atualização de personagem e avanço. Action Surge (1 uso; recupera 1 em descanso curto e todos em longo), Channel Divinity (2; recupera 1 em curto e todos em longo), Monk’s Focus (máximo igual ao nível; todos em curto/longo) e Sorcery Points (máximo igual ao nível; todos em longo) são recursos JSON do agregado. A reconciliação calcula usos gastos em vez de restaurar a reserva em reload/edição. Wild Shape continua no reconciliador de conjuração existente e não ganha um contador duplicado.

Action Surge está integrado ao runtime de combate: exige turno do Fighter nível 2+, recurso, ação normal já consumida e uso ainda disponível. Concede uma ação adicional única, que pode atacar ou usar Dash/Disengage/Dodge e não pode conjurar magia; replay do mesmo comando não consome novamente. Cunning Action do Ladino permite Dash e Disengage como ação bônus usando o motor de combate e seu orçamento de deslocamento; Hide permanece indisponível. Expertise de Ladino reutiliza escolhas e cálculos de proficiência existentes.

Os demais efeitos até nível 2 estão classificados na [matriz de aceite F17-B do roadmap](ROADMAP.md#f17-b--características-e-recursos-de-classe-no-nível-2). Recursos de Channel Divinity, Focus, Sorcery Points e Wild Shape são serializados, mas isso não os torna ações executáveis: Divine Spark/Turn Undead, artes do Monge, conversão de Font of Magic, transformação em besta e demais escolhas/efeitos sem consumidor aparecem como indisponíveis na ficha. Referências de regra e validações integradas estão em [COMBAT.md](COMBAT.md).

Validação F17-A: suíte completa com 650 testes em 73 arquivos; build Pages aprovado com aviso CSS preexistente em `miniature-appearance-editor.css` (25,80 kB para o aviso de 20 kB). Chromium percorreu o ledger de recompensa, nível 2 e recarga da ficha em desktop 1440×960 e mobile 390×844; ficha reaberta mostrou 300 XP e 20 PV máximos, sem erros de página nem overflow horizontal. Capturas em `artifacts/f17-rewards-desktop.png`, `artifacts/f17-progression-desktop.png`, `artifacts/f17-sheet-reload-desktop.png` e `artifacts/f17-sheet-reload-mobile.png`.

Verificação F06-A em Edge local: projeção, componente, serviço e integração com motores cobertos pela suíte completa (557 testes/60 arquivos); build Pages concluído; Guerreiro criado pelo fluxo real com catálogo atual, rolagem de atributo, dano persistido 12→6 PV, recarga, cura persistida 6→9 PV, nova recarga e tentativa de leitura em segunda conta. Sem erros de página ou rede, sem overflow em viewports 1440×960 e 390×844. Capturas: `artifacts/f06-sheet-desktop.png` e `artifacts/f06-sheet-mobile.png`.

## Ficha de Personagem e fluxo do criador

A etapa final do criador utiliza `CharacterSheetOverviewComponent`, compartilhado com a visualização dos personagens salvos. A apresentação aceita rascunhos parciais, omite painéis sem dados e reutiliza `deriveCharacterAbilityValues` e `getCharacterSpellcastingStats` para valores derivados; ela não cria regras ou atributos próprios. A miniatura só é exibida quando a aparência persistida contém camadas renderizáveis do catálogo de personalização.

Os atalhos de edição retornam à etapa responsável pela informação. Pendências aparecem junto da ficha com links para as etapas correspondentes. Concluir uma ficha válida usa `CharacterService.complete`; uma ficha ainda incompleta pode ser salva como rascunho e o fluxo retorna à lista de personagens. A mesma apresentação fica disponível na tela de personagens salvos, acima dos controles de jogo existentes.
