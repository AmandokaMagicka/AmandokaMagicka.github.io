# V03-02 — Primeira sessão guiada

**Estado:** especificação editorial e técnica concluída localmente em 15/12/2026. Esta entrega documenta a experiência; não implementa tutorial, personagem pronto, novas cenas ou mudanças no runtime.

## Decisões registradas

- **Tom narrativo:** fantasia sombria com humor irônico, usado em pequenas doses para aliviar a tensão sem desfazê-la.
- **Universo:** fantasia medieval genérica inspirada em D&D. A aventura não exige um cenário autoral nem referências a universos proprietários.
- **Formato:** aventura introdutória imersiva. As regras são explicadas quando uma situação as torna relevantes; não há prólogo em formato de manual.
- **Compatibilidade:** a experiência parte da aventura oficial existente **O Eco Sem Nome**, das cenas Bosque do Luar e Cripta Afundada e dos efeitos já executáveis na baseline V0.2/SRD 5.2.1. Esta decisão editorial não altera texto, IDs, contratos, resultados ou regras no código.
- **Agência do jogador:** a narração usa “você”, “personagem” e construções sem gênero, alinhamento ou personalidade presumidos. Escolher uma ficha pronta é opcional e seus dados mecânicos devem ser apresentados antes de iniciar.
- **Orientação:** dicas podem ser dispensadas. Pular dicas não pula decisões ou resolve ações pelo jogador.
- **Perfil e conta:** preencher o perfil completo não é requisito da aventura. A implementação atual, porém, exige uma sessão de conta local para abrir a área de personagens e guardar a campanha.

## Aventura

### Título e premissa

**O Eco Sem Nome — A Vigília sob a Lua**

Um sino toca sob as raízes de uma clareira onde não existe torre. Desde que as vozes começaram, algumas pessoas voltam sem sombra. A Guia da Clareira pede ajuda para seguir o som; na Cripta Afundada, um guardião espectral protege nomes raspados das lápides. As pistas apontam para uma presença que tenta recuperar o próprio nome, presa junto a um sarcófago. Resolver o mistério exige observar, conversar e agir; nenhuma escolha de personalidade é imposta.

**Sinopse para o jogador:** “Um sino chama debaixo da terra. A Guia da Clareira quer saber o que está repetindo vozes no bosque. Siga as pistas até uma cripta onde até os mortos têm uma política de privacidade melhor que a dos vivos.”

O humor aparece em comentários breves da Guia, do Guardião ou da narração. A ameaça permanece séria: nomes desaparecem, as vozes imitam pessoas e a presença está presa a uma vigília interrompida. Não há paródia de D&D nem dependência de cosmologia externa.

### Personagens não jogáveis

| Personagem | Motivação e comportamento | Uso na sessão |
|---|---|---|
| Guia da Clareira | Quer impedir que as vozes roubem nomes e proteger a vigília. Desconfia de promessas fáceis, mas aceita ajuda sem exigir uma personalidade específica. | Apresenta o mistério, dá uma advertência e oferece rotas de diálogo e pistas. Uma escolha de confiança pode abrir uma resposta condicional do Guardião; não concede bônus mecânico. |
| Guardião da Cripta | Protege o repouso dos mortos e teme que o Eco roube o último nome que os mantém em paz. Não é hostil por princípio. | Explica a vigília e pode permitir passagem segura caso a confiança da Guia tenha sido conquistada. Conversa, investigação e observação dão caminhos alternativos. |
| Eco Sem Nome | Presença espiritual presa ao nome apagado; imita vozes e tenta recuperar o nome que o prendia ao mundo. | É a causa do sino e o centro da dedução. Não fala como vilão que precisa ser derrotado para que a hipótese esteja correta. |
| Vigia do sarcófago | Esqueleto que protege a passagem no confronto final; é uma ameaça mecânica, não uma nova personalidade narrativa. | Ensina iniciativa, turnos, deslocamento, ações, PV e recursos. O perfil usado deve ser o Skeleton já suportado pelo runtime. |

## Jornada do jogador

O caminho pretendido começa numa conta local, permite ir direto ao jogo sem concluir o perfil, oferece duas formas de obter personagem e termina com desfecho, recompensa e possibilidade de retomar. Até os passos marcados como propostos abaixo serem implementados, a pessoa ainda precisa navegar pelos fluxos existentes.

1. **Entrar ou criar conta local.** Informar que campanha e personagens ficam neste navegador/conta, sem sincronização remota. Uma conta local é exigida hoje pelas rotas protegidas; perfil completo não é dependência mecânica da aventura.
2. **Escolher personagem.** “Usar meu personagem” conduz à biblioteca/criação atual. “Usar ficha introdutória” deve criar uma cópia própria do registro pronto na conta da pessoa, sem editar um modelo compartilhado. A ficha e sua classe/espécie devem estar explícitas antes do aceite. Nenhuma ficha introdutória está disponível hoje.
3. **Escolher orientação.** “Jogar com dicas” mostra explicações curtas junto a interações; “Jogar sem dicas” abre a aventura sem esse material. Ambas as opções seguem o mesmo runtime e regras. A escolha não existe ainda.
4. **Receber a chamada para a vigília.** Começar a aventura oficial, ver o aviso de salvamento local e descobrir a Guia na clareira.
5. **Investigar e decidir.** Explorar, conversar, reunir pistas e deduzir. Uma falha de teste é informação sobre a tentativa, não uma ordem para refazer uma escolha de personagem.
6. **Enfrentar o clímax.** Preparar-se na ficha, quando desejado; seguir para a Cripta e decidir como agir no combate. Magias e características aparecem somente se a ficha e o runtime as suportarem.
7. **Concluir e continuar.** Ler o desfecho, conferir XP/equipamento na ficha e retornar à campanha. Um reload deve retomar o último checkpoint local. A campanha não pode ser apresentada como backup transferível ou sincronizado.

## Roteiro dividido em cenas

Os beats abaixo organizam a experiência. Eles reutilizam as duas cenas físicas existentes e não afirmam que o runtime atual imponha esta sequência. A página de tabuleiro hoje permite selecionar cenas; as orientações e o fluxo linear ainda precisam de implementação editorial de interface.

### Prólogo — Escolher como começar

**Texto:** “Há duas formas de entrar nesta vigília: trazer uma ficha sua ou aceitar uma ficha pronta para esta primeira jornada. Você decide quem será. O perfil pode esperar; as sombras, pelo visto, têm agenda.”

**Orientação contextual:** “A ficha reúne atributos, perícias, PV, equipamentos e recursos. Não é preciso conhecer D&D para começar.” Mostrar “Continuar com meu personagem”, “Usar ficha introdutória” e a opção de ir direto sem dicas. Apresentar a conta local e o alcance do save antes de depender dele.

**Escolhas e consequência:** usar personagem próprio preserva sua criação; a ficha introdutória é copiada como personagem normal da conta. Pular orientação não altera a aventura. Não exigir signo, perfil completo, espécie/classe escolhida para outra pessoa ou alinhamento.

**Mecânicas ensinadas:** localização da ficha e significado de PV/recursos como painel de consulta. A explicação usa os valores reais do personagem e não ensina opções indisponíveis.

**Estado técnico:** perfil não é necessário para a campanha; conta local e personagem concluído são requisitos atuais. Ficha pronta e escolha guiada não existem.

### Cena 1 — A lanterna que não acompanha a Guia

**Local:** Bosque do Luar.

**Texto narrativo:** “O sino toca uma vez, embora a clareira não tenha torre. A luz azul da lanterna chega às pedras antes de quem a carrega. A Guia cobre o vidro. ‘Se ouvir seu próprio nome vindo debaixo da pedra, não responda. A mata tem péssimas maneiras e memória excelente.’”

**Orientação:** “A cena mostra lugares, pessoas e objetos com que você pode interagir. A Guia está perto o bastante para conversar. Uma conversa não exige rolagem só por ser uma conversa.”

**Escolhas e consequências:** perguntar pelas vozes revela que o sino vem debaixo das raízes; aceitar ajudar registra confiança; agradecer e sair encerra a conversa sem punir ou definir o caráter do personagem. Sair da conversa não impede inspecionar o altar ou seguir outra pista. A conversa atual já tem esses caminhos e grava flags; confiança só abre uma fala condicional posterior.

**Mecânicas ensinadas:** interação com NPC, escolha de diálogo, diferença entre falar e fazer um teste, consequências narrativas persistentes. Orientação ao tabuleiro e ao diário de objetivos.

**Texto curto de interface:** “Escolha o que perguntar. Você pode investigar de outra forma se preferir.”

### Cena 2 — O altar e o primeiro dado

**Local:** altar oculto no Bosque do Luar.

**Texto narrativo:** “Sob o musgo, a pedra tem marcas recentes e uma rachadura que aponta para baixo. Um som pequeno vibra nela — pequeno como um sino, inconveniente como uma dívida.”

**Orientação contextual, antes do teste:** “Para procurar sinais, a ficha usa Percepção. Atributos são capacidades amplas; perícias aplicam uma delas a uma tarefa. Seu modificador e eventual proficiência vêm da ficha. O jogo rola o d20 e compara o total à Classe de Dificuldade (CD). Você não precisa abrir a mesa de dados nem somar à mão.”

**Orientação após o resultado:** “A CD é o alvo deste teste. A rolagem mostrou o dado e os modificadores usados.” Em sucesso, marcar o altar como encontrado e permitir investigação/Arcanismo. Em falha, dizer o que ainda pode ser tentado: perguntar à Guia, tentar uma ação disponível novamente ou usar outra pista. Não ocultar toda continuação atrás de uma rolagem única.

**Escolhas e consequências:** examinar o altar pode revelar testemunho, apagamento ou ressonância conforme a ação. Conversar com a Guia também fornece pistas sobre identidade/localização. Uma conclusão errada pode alertar o Eco, mas não remove evidências; o diário continua consultável e a hipótese pode ser revista.

**Mecânicas ensinadas:** exploração, alvo e alcance, Percepção/Investigação/Arcanismo, atributo associado, bônus de proficiência, d20, modificador e CD; distinção de sucesso e falha sem bloqueio.

**Texto curto de interface:** “Falhar neste teste não encerra a investigação. Procure outra pista ou tente uma abordagem diferente.”

### Cena 3 — Ferro, silêncio e maneiras

**Local:** portão em ruínas e entrada da Cripta Afundada.

**Texto narrativo:** “O portão abre para dentro, segundo uma placa escrita por alguém que nunca precisou abri-lo. A pedra range. A Guia observa em silêncio; até o silêncio dela parece cobrar por hora.”

**Orientação:** “Você pode forçar o portão com um teste de Atletismo ligado à Força ou avançar pela conversa e investigação. A ficha mostra seus modificadores; compare o resultado à CD indicada. Uma rolagem favorável ajuda este método, mas a história também oferece outro.”

**Escolhas e consequências:** forçar o portão testa Força/Atletismo; falhar permite nova tentativa/alternativa. Na Cripta, perguntar quem mantém a vigília revela a memória incompleta do Guardião; perguntar sobre o silêncio revela o risco aos nomes. Se a Guia confiou no personagem, apelar à confiança abre passagem segura. Recusar ou não ter essa flag não impede conversar ou buscar evidências.

**Mecânicas ensinadas:** testes de atributo e perícia, abordagem social, escolhas com consequência e caminho alternativo. A flag condicional existente altera diálogo; não deve ser anunciada como vantagem de combate.

**Texto curto de interface:** “Força é uma opção. Conversar, observar e procurar sinais também pode abrir caminho.”

### Cena 4 — O nome raspado

**Local:** Cripta Afundada, perto do Guardião e do sarcófago.

**Texto narrativo:** “O Guardião não bloqueia a passagem. A mão translúcida aponta para as lápides, onde os nomes terminam em riscos fundos. ‘Não temo que os mortos despertem. Temo o que aprende a falar com a voz deles.’”

**Orientação:** “O diário organiza evidências por identidade, motivação e localização. Converse, examine objetos ou use uma perícia mostrada pela interface. Leia as fontes da pista antes de escolher uma hipótese; uma hipótese errada pode deixar o Eco alerta, mas não apaga o diário.”

**Escolhas e consequências:** investigar o sarcófago ou ouvir o Guardião pode mostrar o nome raspado; perguntar sobre o silêncio/usar Intuição revela o motivo de recuperar o nome; rastrear a ressonância aponta do altar ao sarcófago. Hipóteses abertas são: o Eco Sem Nome, recuperar o nome apagado, junto ao sarcófago selado. Alternativas erradas ficam visíveis se suas pistas as justificarem e são revisáveis.

**Mecânicas ensinadas:** diário, coleta de pista por fontes diferentes, requisitos das hipóteses, erro dedutivo recuperável, leitura de consequências.

**Texto curto de interface:** “Uma hipótese é uma conclusão provisória. Confira quais pistas a sustentam; você poderá revisar uma resposta incorreta.”

### Cena 5 — Uma pausa que conta

**Local:** limiar seguro da Cripta, antes de iniciar o combate.

**Texto narrativo:** “A passagem fica quieta por um instante. A quietude não promete segurança; só admite que até a assombração precisa respirar, se ainda lembra como.”

**Orientação pretendida:** “Confira seus PV e recursos. Se quiser, faça um descanso curto (1 hora) ou longo (8 horas). Cada classe recupera recursos conforme suas regras; PV e Dados de Vida também seguem as opções atuais. Descanso é opcional, não um pedágio para continuar.” O tabuleiro deve apresentar as ações de descanso usando o motor atual e manter a ficha/runtime em acordo.

**Escolhas e consequências:** iniciar o confronto sem descansar é válido; depois de integrada a ação ao tabuleiro, fazer descanso curto/longo consome o tempo e aplica as regras do motor. Não inventar recuperação igual para todas as classes. Não indicar a ficha como caminho de descanso durante a campanha: seus controles estão desativados para personagem em aventura.

**Mecânicas ensinadas:** ficha, PV, recursos de classe, Dados de Vida, descanso curto/longo e recuperação. O motor de descanso existe e a ficha indica as durações, mas não permite executar descanso durante uma aventura ativa; o tabuleiro ainda não tem essa ação. A integração contextual é nova.

**Texto curto de interface:** “Você está com X/Y PV. Descansar pode recuperar alguns recursos; veja o que sua ficha permite. Também pode continuar agora.” Os valores devem ser vinculados ao registro real, não fixos no texto.

### Cena 6 — A vigília do Skeleton

**Local:** Cripta Afundada, encontro com o Skeleton suportado.

**Texto narrativo:** “A tampa se move sem cair. Um esqueleto ergue um arco, como se estivesse atrasado para uma cerimônia que começou há séculos. Atrás dele, a vibração do sino já tem endereço.”

**Orientação antes da iniciativa:** “Combate divide a ação em turnos. A iniciativa, calculada com a regra atual, determina a ordem. No seu turno, consulte ação, ação bônus e deslocamento disponíveis. O tabuleiro mede distância em células de cinco pés e mostra o custo antes de confirmar o movimento.”

**Orientação durante o combate:** “Um ataque compara a rolagem ao valor defensivo do alvo. Um acerto reduz PV; um erro consome a opção usada, mas não apaga as pistas. PV representam a capacidade de continuar. Recursos de classe aparecem quando compatíveis com esta ficha.” Mostrar apenas escolhas legais no turno.

**Ramo de magia:** se a ficha tiver magia que o runtime da aventura executa e recursos suficientes, explicar ação/ação bônus e custo exibido (uso gratuito ou espaço). Exemplo: “Esta magia usa um espaço de 1º círculo.” Caso não haja magia executável, omitir o ramo; combate permanece completo com as ações disponíveis. O runtime atual cobre cinco magias específicas e Second Wind, não o catálogo inteiro.

**Escolhas e consequências:** aproximar-se, manter distância, mover-se, atacar, usar recurso, conjurar magia disponível ou fugir. Uma vitória encerra o encontro; dados e recursos gastos ficam na ficha/runtime. Fuga e derrota têm finais terminais no runtime atual. Para a experiência iniciante pretendida, é necessário permitir tentar o clímax novamente ou uma continuação narrativa recuperável sem perder pistas e sem reaplicar prêmios. Essa proteção ainda não existe e é uma dependência de implementação, não deve ser simulada por texto.

**Mecânicas ensinadas:** iniciativa, ordem e rodada, movimento e alcance, ação/ação bônus/reação, ataque, PV, características/recursos de classe, conjuração condicional e derrota/fuga.

**Texto curto de interface:** “Veja quem age agora e o que ainda está disponível neste turno. Você pode mover-se antes de escolher uma ação.”

### Cena 7 — O que o sino queria

**Local:** Cripta Afundada após dedução e clímax.

**Texto de sucesso:** “Quando o nome correto volta à pedra, o sino não toca: ele solta o ar que guardava. O Guardião retoma a vigília por escolha própria. A Guia apaga a lanterna azul. ‘Pronto. A próxima assombração que toque a campainha.’”

**Texto de falha atual:** “A vigília não se sustenta. O Eco continua preso, mas o diário registra o que foi descoberto e o que interrompeu a jornada. Até as derrotas merecem um relato melhor que ‘foi complicado’.” Este texto é o final técnico atualmente gravado quando o personagem cai ou foge; deve vir acompanhado de um caminho de continuação/retentativa antes de a experiência guiada ser considerada completa.

**Orientação:** “A recompensa foi registrada na ficha. Confira XP, moedas e equipamento no inventário. Você pode continuar a campanha depois; o progresso é salvo neste navegador e nesta conta local.” Não prometer sincronização nem backup do save.

**Mecânicas ensinadas:** condições de conclusão, XP/progressão, recompensa idempotente, equipamento/inventário, ficha e retomada de campanha.

**Condições:** o final de sucesso atual exige dedução correta e vitória no combate. O erro de dedução é recuperável. Recompensas existentes incluem XP, moeda e equipamento, com registros que evitam duplicação. A especificação preserva esses efeitos, sem novos valores. O final de derrota/fuga segue disponível como resultado, mas deve poder ser retomado sem softlock injustificado.

## Mecânicas no roteiro e viabilidade técnica

| Área | Já implementado na baseline observada | Ajuste necessário para a sessão | Ainda inexistente ou fora do suporte |
|---|---|---|---|
| Ficha/personagem | Criador de nove etapas, ficha, atributos, perícias, PV, equipamentos e recursos; personagem próprio pode iniciar a aventura. Perfil completo não é dependência mecânica. | Dar opção clara de começar com personagem próprio sem completar perfil; mostrar termos apenas quando necessários. | Ficha introdutória pronta e escolha entre ficha própria/pronta. |
| Atributos, perícias, modificadores, dados e CD | Motor d20 soma modificadores e proficiência, calcula CD e registra decomposição; ações de exploração e investigação usam testes reais. Mesa de dados livre existe. | Explicar o cálculo junto do teste e mostrar resultado em linguagem simples; a pessoa não deve rolar manualmente e depois repetir no motor. | Ajuda contextual consistente no criador e tabuleiro. |
| Exploração, cenário, diálogo e escolhas | Duas cenas estáticas, movimento, objetos interativos, testes, NPCs e conversas com flags. | Conduzir pela ordem do roteiro, dar rótulos/alternativas claros, sem exigir escolher cenas por conta própria. | Sequenciamento narrativo e dicas do tutorial. Aventuras personalizadas não executam suas mecânicas no runtime atual. |
| Pistas e falhas | Seis pistas com fontes distintas; falha em teste permite tentar de novo; dedução errada alerta o Eco e mantém pistas. | Colocar rotas alternativas e uma pista mínima por mais de uma abordagem; explicar a reversibilidade. | Recuperação após derrota/fuga de combate sem reset perigoso ou alteração silenciosa do save. |
| Iniciativa, movimento e combate | Ordem de iniciativa, turnos, deslocamento, ações, ataques, três perfis de criatura suportados e histórico. | Orientar antes do primeiro turno; fixar/preselecionar o Skeleton para este clímax (hoje a UI permite selecionar outras criaturas); manter o foco em ações legais. | Retentativa/soft-fail pós-derrota; não existe atualmente para campanha terminal. |
| PV, classe e magia | PV, recursos, ataques, Second Wind e cinco magias têm execução no recorte. A disponibilidade depende da ficha. | Usar instruções condicionais e explicar o recurso real antes de gastar; não obrigar magia. | Execução geral de magias e características além da allowlist atual. Não é requisito da sessão. |
| Descanso e recuperação | Motor de descanso curto/longo existe; ficha mostra duração e controles quando o personagem não está em aventura. | A ficha desativa ações para personagem `in-adventure`; o tabuleiro precisa oferecer descanso pelo motor existente e reconciliar recursos/PV com a ficha/save v1. | Ação contextual de descanso na campanha não existe. Não direcionar a pessoa à ficha para executar descanso enquanto os controles estiverem bloqueados. |
| Inventário e recompensa | Inventário de ficha e recompensas da aventura com XP, moeda e item; prêmios são idempotentes. | Apontar a seção de ficha que recebeu o prêmio. | Nada adicional requerido para esta aventura. |
| Salvamento/continuidade | Save v1 account-scoped, validação e retomada local por reload; ações aceitas atualizam checkpoint. | Informar salvamento local e a necessidade de entrar na mesma conta; explicar retorno por biblioteca/ficha. Dicas podem repetir sem efeito mecânico após reload. | Backup/transferência do save, sincronização e armazenamento independente do estado de dicas. |
| Entrada e acessibilidade | Conta local e rotas protegidas; fluxo atual de personagem e campanha funciona. | Entrada direta; dica dispensável, botões claros e texto sem dependência de perfil completo. | Fluxo unificado e ficha pronta. A experiência futura deve ser validada por teclado, mobile, foco e redução de movimento. |

### Dependências para execução integral

1. Um caminho de entrada que apresente personagem próprio ou ficha introdutória pronta, sem tornar o perfil um pré-requisito. A ficha pronta deve ser copiada como personagem da conta, usando a estrutura existente, sem compartilhar ID nem adicionar campos ao contrato.
2. Textos e dicas contextuais integrados à UI do tabuleiro, ficha e resultados de testes; opção de dispensar orientações. Os textos condicionais devem ser derivados da classe/recursos reais.
3. Retomada após derrota/fuga que mantenha pistas, checkpoint seguro, personagem e recompensas idempotentes. O contrato v1 não pode ser alterado na V03-02; qualquer persistência extra exige análise de compatibilidade antes de uma etapa de implementação.
4. Ação de descanso no tabuleiro, integrada ao motor existente, com sincronização de PV, Dados de Vida e recursos entre runtime de campanha e ficha; controles de ficha durante aventura estão desativados. Não alterar o contrato v1 nem a regra de descanso.
5. Aceitação por teclado e mobile, leitura por tecnologia assistiva e movimento reduzido quando qualquer UI/dica for implementada. Nenhuma alteração visual é aprovada por esta especificação.

## Backlog de implementação

| Ordem | Entrega | Estado/dependência | Critério de saída |
|---|---|---|---|
| 1 | V03-03 — entrada padrão/avançada | **Concluída localmente em 15/12/2026** para seleção e apresentação dos modos; implementação detalhada em [V03_03_EXPERIENCE_MODES.md](V03_03_EXPERIENCE_MODES.md). A escolha de ficha pronta e o fluxo introdutório permanecem fora desta etapa e não são apresentados como disponíveis. | Preferência por conta local, modo padrão sem bloqueio e alternância reversível cobertos; regras e pacotes permanecem iguais. |
| 2 | V03-04 — dicas contextuais e estado recuperável | **Concluída localmente em 15/12/2026**; ver [V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md](V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md). Orientações reutilizáveis cobrem fluxos existentes; sidecar do criador preserva etapa/escolhas parciais; campanha oficial reaproveita o checkpoint v1. Falha terminal permanece sem retentativa segura. | Dicas podem ser dispensadas/consultadas; reload e retorno preservam personagem/campanha; detecção de versão impede sobreposição silenciosa. |
| 3 | V03-05 — acessibilidade da jornada | Próxima tarefa oficial, após V03-04. | Conteúdo e controles funcionam por teclado/mobile, foco é previsível, semântica é anunciada e movimento pode ser reduzido. |
| 4 | V03-06 — validação com iniciantes | Após V03-02..05, com recrutamento/aceite conforme roadmap. | Pessoas iniciantes completam ou interrompem/retomam a sessão; obstáculos e mudanças são registrados sem telemetria remota. |

Não faz parte deste backlog editorial: execução de aventuras customizadas, editor de cenas, backup/importação de campanha, sincronização, mudança de contratos de personagem/campanha, ajuste de regras, novas opções mecânicas ou arte. Essas capacidades continuam sujeitas às suas tarefas/dependências próprias.

## Critérios de aceitação da V03-02

- Premissa, sinopse, NPCs, cenas, escolhas, consequências, textos contextuais, finais e aprendizado estão registrados neste documento.
- A narração serve personagens de qualquer espécie, classe, personalidade ou alinhamento e não depende de cânone autoral.
- Cada mecânica fundamental aparece em situação relevante, com explicação curta e alternativa quando aplicável.
- Falhas de teste, hipóteses erradas, personagens sem magia e ausência de descanso são tratados sem bloquear a sessão; o limite terminal de combate está declarado com dependência de implementação.
- Funcionalidades existentes, ajustes e ausências estão separados; a especificação não apresenta tutorial ou ficha pronta como disponível. A V03-04 adicionou dicas reutilizáveis aos fluxos existentes, não ao roteiro narrativo da primeira aventura.
- Nenhuma regra ou contrato de save foi alterado. A V0.2/SRD 5.2.1 permanece a referência mecânica; a V03-04 reaproveitou os saves v1 sem migração.
- Roadmap, registro V03 e estado do projeto apontam V03-05 como próxima tarefa oficial. A especificação da sessão introdutória continua sem implementação; os componentes de orientação poderão ser reutilizados nela.

## Aprovação e limites

As decisões criativas dadas pela Criadora foram registradas acima. A V03-03 implementou a apresentação reversível dos modos e a V03-04 adicionou orientação contextual aos fluxos existentes sem antecipar a aventura guiada ou a ficha pronta. Aprovação visual aplicável continua necessária antes de publicar alterações visuais. Não houve alteração de regras; saves v1 foram reaproveitados sem migração; não foram feitos commit, push ou publicação.
