# V03-01 — Fricções na jornada padrão

**Data:** 14/12/2026
**Estado:** auditoria concluída; diagnóstico e backlog, sem implementação.
**Baseline:** V0.2 preservada; contratos de personagem e campanha v1 e regras mecânicas não foram alterados.

## Resumo executivo

A jornada real chega a uma aventura oficial jogável, salva e recuperável após recarga. O fluxo representativo percorreu conta local, perfil, criação de personagem, aventura, exploração, combate, recompensa e retorno à sessão. As principais fricções são mensagens que contradizem o estado atual do produto, pouca orientação sobre por onde começar após o cadastro, perfil inicial com uma escolha astrológica obrigatória, vocabulário de D&D sem explicação contextual e ausência de exportação/restauração do save da campanha.

As áreas responsivas funcionaram sem overflow horizontal nos estados verificados. A ficha concentra conteúdo em painéis com rolagem própria no desktop/tablet; o mapa começa ampliado demais para a largura mobile; a navegação mobile reduz rótulos a ícones. São oportunidades de orientação e legibilidade, não falhas mecânicas observadas.

## Método e limites

- Aplicação local executada em Chromium real, com contextos de navegador temporários e contas fictícias. Foram simulados primeiro acesso e retorno: cadastro/login, recarga de sessão, mais de uma conta local, acesso direto a rotas protegidas, criação/edição de personagem, jogo, salvamento/retomada e autoria/importação/exportação de mapas e aventuras.
- Comparação responsiva nos estados representativos: desktop 1440 px, tablet 768 px e mobile 390 px; ficha também em 320, 1024 e 1920 px; fluxo de conta em 1024 e 390 px; miniaturas em 1024 e 390 px.
- Registro de passos de interface, mensagens, destinos ao voltar/sair, estados vazios, recuperação, erros de console, overflow e capturas. A criação de personagem apresentou nove etapas numeradas; o perfil novo começa visualmente na etapa 2 de 4; uma criação Mage representativa escolheu 16 magias distribuídas em quatro grupos. Não foi calculada uma contagem total de cliques ou duração, portanto nenhuma estimativa de tempo é apresentada como medida.
- Verificações automatizadas de acessibilidade nas telas cobertas não reportaram violações Axe. Fluxos de teclado e `prefers-reduced-motion` foram percorridos na jornada de aventura. Isto não substitui revisão manual completa com leitor de tela, alto contraste ou pessoas usuárias.
- A auditoria não contou com participantes iniciantes reais. “Novato” foi simulado pela leitura da interface sem pressupor conhecimento do domínio; aceitação com pessoas iniciantes continua prevista em V03-06.
- Complexidade indicativa para planejar, a confirmar após desenho técnico: **P** até 1 dia; **M** 2–5 dias; **G** acima de 5 dias ou envolvendo contratos/decisão editorial. Prioridade P1 indica barreira ou risco direto na primeira utilização; P2 indica fricção recorrente importante; P3 é melhoria de acabamento.

## Fluxos e medidas observadas

| Jornada | Evidência observada | Resultado |
|---|---|---|
| Primeiro acesso e conta | Cadastro local com apelido, senha e confirmação; login/logout, recarga e isolamento entre duas contas simulados. A tela informa que o acesso é local de teste, em texto secundário. | Funciona no mesmo navegador/dispositivo. Não há autenticação remota nem sincronização entre dispositivos. |
| Perfil | Cadastro encaminha para `/perfil?mode=create`; a tela apresenta progresso 2–4 de 4. No perfil inicial, signo é obrigatório para finalizar e símbolo arcano é opcional. “Voltar” na etapa 2 retorna à home. | O perfil pode ser deixado incompleto para usar outras rotas, mas o destino inicial induz a ideia de etapa necessária. |
| Personagem | Biblioteca vazia orienta e oferece criar/importar JSON. Criador apresenta nove etapas e cobre atributos, habilidades, equipamento e magias. Edição, exportação e reimportação JSON foram percorridas. | Percurso funciona; terminologia de domínio e volume de seleção criam carga de leitura. |
| Magias | Seleção Mage percorreu quatro grupos e 16 entradas. Foram observados nomes/textos em inglês ao lado de conteúdo em português e avisos de incompatibilidade de fonte em opções indisponíveis. | A filtragem evita seleção inválida, mas aumenta ruído para quem ainda não conhece listas e fontes. |
| Miniatura | Edição de camadas, variações, exportação PNG com/sem moldura e ida-e-volta JSON. Em “Olhos” há duas opções disponíveis na captura. | Fluxo e exportações funcionaram. A inspeção corrigiu uma suspeita inicial: a categoria não está vazia. Não foi registrado defeito funcional nesta área. |
| Ficha e dados | Ficha com 10 painéis; em 1440 px foram observados seis painéis com rolagem interna e em 768 px sete; em 320/390 px a página não apresentou rolagem interna nesses painéis. Mesa de dados oferece D4–D100, quantidade, modificador e vantagem/desvantagem; rolagem e histórico funcionaram. | Ficha é densa em telas grandes; notação e termos dos dados não têm explicação contextual evidente. |
| Mapas e aventuras | Bibliotecas vazias e editores foram abertos; mapas/aventuras customizados foram criados, duplicados, recarregados e exportados/importados. A grade inicial do editor de mapa ocupa mais que a viewport mobile, embora “Ajustar” e zoom estejam disponíveis. | Autoria local funciona. A aventura oficial aparece pronta para jogar; aventuras próprias permanecem rascunhos porque o runtime atual não executa suas mecânicas personalizadas. |
| Campanha e recuperação | A aventura oficial `O Eco Sem Nome` foi iniciada, explorada, combatida, salva, recarregada e retomada, incluindo recompensa. | Save local de campanha recupera por recarga. Não foi encontrado fluxo de exportação/importação do save de campanha. |
| Resoluções e acessibilidade | Jornada executada em 1440/768/390 px; ficha em 320–1920 px; verificações Axe sem violações nas telas cobertas e sem overflow horizontal nos estados medidos. | Não é uma certificação WCAG nem teste em dispositivos físicos. Densidade interna e navegação por ícones permanecem pontos de experiência. |

## Backlog priorizado

| ID | Prioridade | Problema | Complexidade | Dependências principais |
|---|---|---|---|---|
| F01 | P1 | Estado de disponibilidade contraditório entre home, apresentação do legado e histórico do perfil | P | Fonte única de estado/cópias para páginas de entrada e perfil |
| F02 | P1 | Depois do cadastro/perfil, não há ação principal inequívoca para começar; navegação mobile é iconográfica | P–M | Hierarquia de navegação e destino inicial pós-cadastro |
| F03 | P1 | Perfil inicial parece obrigatório, começa na etapa 2/4 e exige signo sem relação com iniciar D&D | P–M | Fluxo de cadastro/perfil; definição de campos opcionais e retorno |
| F04 | P1 | Criador de nove etapas usa termos de regras sem ajuda contextual suficiente | M | Conteúdo de ajuda localizado e revisão de linguagem; coordenação com V03-02/03 |
| F05 | P2 | Magias misturam idiomas e exibem opções incompatíveis no mesmo contexto | M | Localização SRD disponível, metadados de fonte e filtros de catálogo |
| F06 | P2 | “Voltar” do perfil novo encerra o fluxo e leva à home sem deixar isso claro | P | Navegação/estado do onboarding |
| F07 | P2 | Visitante que abre rota protegida perde o destino pretendido ao entrar | P–M | Redirecionamento seguro e rota de autenticação local |
| F08 | P2 | Save da campanha não tem exportação/restauração para backup | G | Desenho de transferência do save v1; validação, recuperação e UX local |
| F09 | P2 | Grade do mapa começa cortada em mobile | P | Estado inicial de zoom/ajuste do canvas |
| F10 | P2 | Painéis da ficha usam rolagem interna em desktop/tablet sem indicação consistente | M | Layout responsivo e affordance de rolagem acessível |
| F11 | P2 | Aventura personalizada pode ser criada, mas não executada pelo runtime atual | P | Status/capacidades do runtime já conhecidos; texto antes de iniciar autoria |
| F12 | P3 | Notação e termos da mesa de dados carecem de exemplos rápidos | P | Conteúdo contextual sem alterar motor de dados |
| F13 | P3 | Limite de conta local aparece em texto secundário no cadastro | P | Microcopy da autenticação; sem adicionar serviço remoto |

### F01 — Mensagens de disponibilidade desatualizadas

- **Página e fluxo:** home `/`, página `/legado` e aba de histórico do perfil.
- **Evidência observada:** home mostra “Campanhas e personagens ainda não estão disponíveis” apesar de a navegação autenticada oferecer personagens, mapas e aventuras; `/legado` apresenta aventura/personagens/ferramentas disponíveis e também diz que dados aguardam sistemas futuros; histórico afirma que campanhas aparecerão quando o sistema de aventuras estiver disponível, embora a aventura oficial seja jogável.
- **Impacto:** a pessoa pode concluir que o produto está incompleto e abandonar antes de descobrir a jornada funcional. As mensagens também reduzem confiança no estado dos próprios dados.
- **Gravidade:** alta; prioridade P1.
- **Solução recomendada:** consolidar a descrição do estado atual e atualizar cada entrada com links diretos para os fluxos realmente disponíveis. Diferenciar explicitamente o runtime fixo da aventura oficial das aventuras personalizadas ainda não executáveis.
- **Complexidade estimada:** P.
- **Dependências técnicas:** revisar templates e mensagens de home, legado e perfil; idealmente compartilhar a definição editorial de disponibilidade, sem alterar runtime ou saves.
- **Critérios de aceitação:** (1) nenhum texto afirma que personagens/campanhas não existem quando a rota correspondente está disponível; (2) toda limitação de aventura customizada nomeia o que funciona e o que não funciona; (3) links de entrada levam ao fluxo correspondente em sessão visitante e autenticada; (4) mensagens de histórico refletem os estados atuais.

### F02 — Próximo passo pós-cadastro pouco evidente

- **Página e fluxo:** home/perfil após primeiro cadastro; navegação global, em especial 390 px.
- **Evidência observada:** após completar/abandonar perfil, a tela de perfil não apresenta CTA dominante para criar personagem ou iniciar a aventura oficial. Em mobile, navegação usa ícones sem rótulos visíveis; “Criar personagem” está no menu de usuário.
- **Impacto:** quem não conhece o produto precisa explorar ícones e menus antes de começar, apesar de criação de personagem ser o passo para jogar.
- **Gravidade:** alta; prioridade P1.
- **Solução recomendada:** oferecer uma próxima ação clara no estado de conta nova e rótulos/nomes visíveis ou dica consistente para destinos da navegação compacta. Manter caminhos avançados acessíveis sem torná-los o foco inicial.
- **Complexidade estimada:** P–M.
- **Dependências técnicas:** estados de conta nova/vazia e destino após cadastro; componente de navegação responsiva. Não depende de alteração de personagem ou regras.
- **Critérios de aceitação:** (1) após cadastro, “Criar personagem” ou equivalente fica visível sem abrir menu; (2) todos os destinos primários mobile têm rótulo visível ou dica textual acessível; (3) CTA continua navegável por teclado e leitor de tela; (4) usuários recorrentes continuam podendo acessar ficha, dados, mapas e perfil sem fluxo adicional obrigatório.

### F03 — Configuração de perfil antecede o primeiro jogo

- **Página e fluxo:** cadastro local → `/perfil?mode=create` → primeiro uso.
- **Evidência observada:** perfil novo abre com etapas numeradas 2–4 de 4, pois a etapa de identidade já é preenchida pelo apelido da conta. Signo é obrigatório para concluir; não há opção visível de pular. A escolha não é necessária para criar personagem ou jogar a aventura oficial. O acesso ao restante ainda é possível via navegação.
- **Impacto:** o contador sugere etapa ausente e a pergunta astrológica parece requisito de jogo; pode atrasar ou interromper a primeira sessão. É uma diferença de expectativa para alguém que busca começar D&D.
- **Gravidade:** alta; prioridade P1.
- **Solução recomendada:** deixar claro que perfil é personalização opcional e permitir chegar ao jogo primeiro; apresentar os passos visíveis como sequência consistente. Não remover nem alterar significado de campos já existentes sem revisar a identidade do perfil.
- **Complexidade estimada:** P–M.
- **Dependências técnicas:** fluxo de cadastro/perfil e política de preenchimento da ficha de perfil; preservar sessão/rascunho local atual.
- **Critérios de aceitação:** (1) conta recém-criada pode iniciar criação de personagem sem escolher signo ou símbolo; (2) opção de pular informa onde editar perfil depois; (3) o indicador de progresso não inicia numa etapa aparentemente ausente; (4) valores preenchidos continuam isolados por conta e persistem como antes.

### F04 — Etapas do criador usam vocabulário sem explicação próxima

- **Página e fluxo:** criador de personagem, especialmente antecedente, proficiências, atributos, equipamento e magia.
- **Evidência observada:** o criador apresenta nove etapas numeradas. Percurso Mage escolheu 16 magias em quatro grupos; cartões e escolhas usam termos como antecedente, proficiência, truque, círculo/espaço, grimório, atributo de conjuração e CD sem explicação introdutória consistente junto à decisão.
- **Impacto:** uma pessoa sem experiência pode não saber a consequência mecânica/social de uma escolha ou se precisa conhecê-la antes de avançar; listas extensas aumentam leitura e risco de seleção por tentativa.
- **Gravidade:** alta; prioridade P1.
- **Solução recomendada:** adicionar ajuda contextual curta, exemplos e glossário sob demanda; distinguir escolha exigida de conteúdo opcional e revelar detalhes progressivamente. O roteiro/tutorial de primeira sessão pertence à definição editorial V03-02; não inventar cânone nem mudar regras.
- **Complexidade estimada:** M.
- **Dependências técnicas:** identificação de campos obrigatórios e fontes localizadas; coordenação editorial com V03-02 e apresentação gradual de V03-03/04. Contrato de personagem permanece inalterado.
- **Critérios de aceitação:** (1) cada termo técnico necessário para avançar tem explicação em linguagem simples e exemplo; (2) explicações acessíveis por teclado e mobile; (3) nenhum texto instrui comportamento que contradiga as regras selecionáveis; (4) criar, salvar, reabrir e editar mantém valores e contratos atuais.

### F05 — Catálogo de magias mistura idioma e contexto de fonte

- **Página e fluxo:** etapa de seleção de magias do criador.
- **Evidência observada:** na mesma seleção aparecem nomes e descrições em inglês (por exemplo, “Alarm” e “Command”) ao lado de cartões em português; avisos como “Esta magia não pertence à lista desta fonte” aparecem entre opções que não podem ser escolhidas.
- **Impacto:** a pessoa precisa traduzir conteúdo e entender “fonte/lista” para separar magia disponível de informação de catálogo. O aviso repetido compete com a leitura das opções válidas.
- **Gravidade:** média; prioridade P2.
- **Solução recomendada:** usar localização consistente quando já disponível; por padrão mostrar opções selecionáveis para classe/nível atuais e deixar as demais atrás de filtro de catálogo, explicando o motivo quando forem consultadas.
- **Complexidade estimada:** M.
- **Dependências técnicas:** inventário de localizações dos catálogos SRD, filtros e bindings da classe/personagem; não traduzir ou editar conteúdo oficial sem base aprovada.
- **Critérios de aceitação:** (1) idiomas não variam sem indicação dentro da lista padrão; (2) lista inicial contém só opções válidas para o contexto escolhido; (3) consulta de opção incompatível explica classe/nível/fonte de incompatibilidade; (4) exportação JSON preserva IDs existentes.

### F06 — “Voltar” do perfil encerra o fluxo sem avisar

- **Página e fluxo:** configuração de perfil nova, etapa 2/4.
- **Evidência observada:** clicar “Voltar” navega para `/` em vez de reabrir cadastro ou voltar a uma etapa anterior. A mudança de rota não indica que a configuração será deixada incompleta.
- **Impacto:** quebra a expectativa de fluxo sequencial e pode parecer perda do progresso ou erro de navegação.
- **Gravidade:** média; prioridade P2.
- **Solução recomendada:** fazer “Voltar” retornar a uma etapa válida ou renomeá-lo para uma ação de sair, com destino explícito e progresso preservado.
- **Complexidade estimada:** P.
- **Dependências técnicas:** máquina de estados/navegação do perfil e persistência já existente.
- **Critérios de aceitação:** (1) a ação voltar não troca para home de forma inesperada; (2) sair tem nome/destino explícitos; (3) valores preenchidos são recuperados após voltar, sair e retornar; (4) teclado e botão voltar do navegador têm resultado coerente.

### F07 — Rota protegida não é retomada após autenticação

- **Página e fluxo:** visitante → link direto para personagem/ficha/tabuleiro/criador → cadastro/login.
- **Evidência observada:** tentativas de abrir `/personagens`, ficha de personagem, `/tabuleiro` e `/criar` como visitante redirecionam para `/`; após autenticação, o usuário vai para o perfil e precisa localizar novamente o destino.
- **Impacto:** links compartilhados internamente, favoritos e retomada por URL se perdem; cria navegação redundante.
- **Gravidade:** média; prioridade P2.
- **Solução recomendada:** preservar o destino relativo solicitado durante a autenticação local e retomá-lo após login. Validar allowlist para evitar redirecionamento externo.
- **Complexidade estimada:** P–M.
- **Dependências técnicas:** guardas de rota e retorno do fluxo de conta local; validação de URL interna.
- **Critérios de aceitação:** (1) destino interno permitido é retomado após login; (2) destinos malformados/externos não são aceitos; (3) visitante sem destino continua seguindo o comportamento padrão atual; (4) sessão e dados de outras contas não se misturam.

### F08 — Save de campanha sem backup/transferência

- **Página e fluxo:** aventura em andamento → recarga, recuperação ou troca de dispositivo.
- **Evidência observada:** save local da campanha oficial sobrevive a recarga e retomada; não foi encontrado exportar/importar para o save de campanha. Personagens têm JSON, e autores de mapa/aventura têm transferências próprias, o que pode elevar a expectativa de que a campanha também seja portável. A limitação é coerente com o estado documentado da V0.2.
- **Impacto:** limpeza do armazenamento, falha do perfil do navegador ou troca de dispositivo pode tornar progresso local indisponível. Não há recuperação por conta remota.
- **Gravidade:** média-alta pelo risco de progresso; prioridade P2.
- **Solução recomendada:** primeiro declarar claramente que saves de campanha são locais e não sincronizados; avaliar como tarefa separada backup/restauração versionada e validada do save v1. Não migrar formato nem sobrescrever save inválido/futuro silenciosamente.
- **Complexidade estimada:** G.
- **Dependências técnicas:** contrato/serialização do save v1, validação, conflito com save existente, estratégia de recuperação e revisão de privacidade. A implementação exige planejamento próprio e não faz parte desta auditoria.
- **Critérios de aceitação:** (1) interface de campanha informa escopo local antes de depender do save; (2) se exportação/importação for aprovada e implementada, arquivo é validado antes de qualquer escrita; (3) round-trip conserva cena, flags, recursos, inventário e progresso sem duplicar recompensas; (4) contrato v1 continua legível e dado inválido/futuro não é substituído.

### F09 — Grade do mapa não se ajusta inicialmente ao mobile

- **Página e fluxo:** editor de mapas em viewport 390 px.
- **Evidência observada:** mapa inicial de 10×9 células com 52 px por célula aparece parcialmente fora da área visível. Existem controle de zoom e botão “Ajustar”, mas exigem ação antes de visualizar o tabuleiro inteiro.
- **Impacto:** a pessoa pode interpretar a grade como cortada ou não encontrar células periféricas; em tela tátil, o primeiro enquadramento reduz contexto.
- **Gravidade:** média; prioridade P2.
- **Solução recomendada:** calcular enquadramento inicial que mostre o mapa inteiro em mobile, mantendo legibilidade, e oferecer ajuste manual persistente.
- **Complexidade estimada:** P.
- **Dependências técnicas:** escala inicial/viewport do editor e geometria do canvas; sem mudar dimensões ou conteúdo do mapa salvo.
- **Critérios de aceitação:** (1) ao abrir mapa em 390 px, grade inicial inteira está acessível sem gesto de zoom; (2) “Ajustar” permanece disponível; (3) células continuam selecionáveis por toque/teclado; (4) salvar/reabrir preserva o conteúdo e não grava zoom como dado mecânico.

### F10 — Ficha combina densidade e rolagens internas

- **Página e fluxo:** ficha de personagem em desktop/tablet.
- **Evidência observada:** ficha divide informações em 10 painéis. Nas capturas verificadas, seis painéis têm rolagem interna a 1440 px e sete a 768 px; em 320/390 px a ficha usa a rolagem principal da página, sem esses contêineres internos.
- **Impacto:** o usuário pode não perceber conteúdo além do recorte de um painel ou ter de escolher entre rolar painel e página. O custo é maior ao consultar ficha no tablet.
- **Gravidade:** média; prioridade P2.
- **Solução recomendada:** reduzir rolagem aninhada em painéis de consulta frequente ou indicar claramente quando uma seção tem mais conteúdo. Preservar hierarquia visual aprovada e rolagem geral no mobile.
- **Complexidade estimada:** M.
- **Dependências técnicas:** layout responsivo dos painéis, alturas disponíveis e revisão de foco/teclado; não alterar cálculos mecânicos.
- **Critérios de aceitação:** (1) toda informação abaixo do recorte tem affordance visível e acessível; (2) teclado pode alcançar o fim de cada painel sem prender o foco; (3) testar 320, 390, 768, 1024, 1440 e 1920 px sem overflow horizontal; (4) valores e cálculos da ficha permanecem idênticos.

### F11 — Autoria de aventura não implica execução

- **Página e fluxo:** biblioteca e editor de aventuras personalizadas.
- **Evidência observada:** aventura oficial é marcada “Pronta para jogar”; conteúdo customizado aparece como rascunho com runtime de mecânicas personalizadas ainda não suportado. O limite aparece no cartão/editor, mas uma pessoa pode investir tempo antes de compreender que não poderá executar seu conteúdo próprio.
- **Impacto:** cria expectativa de que “criar aventura” inclui jogar a aventura criada; reduz confiança e pode resultar em trabalho sem uso imediato.
- **Gravidade:** média; prioridade P2. É uma limitação atual, não falha da aventura oficial.
- **Solução recomendada:** exibir a limitação antes de iniciar autoria e durante o fluxo, distinguindo com linguagem simples “editar/exportar rascunho” de “jogar aventura oficial”.
- **Complexidade estimada:** P.
- **Dependências técnicas:** estado de suporte do runtime já exposto na biblioteca/editor; documentação de capacidades e texto consistente.
- **Critérios de aceitação:** (1) antes de criar/duplicar aventura, pessoa sabe se pode executá-la; (2) aventura customizada não recebe estado “pronta para jogar” sem suporte real; (3) aventura oficial segue iniciável em um passo identificável; (4) rascunho atual continua editável e exportável.

### F12 — Notação da mesa de dados sem explicação rápida

- **Página e fluxo:** `/dados`, configuração de quantidade/modificador/vantagem/desvantagem.
- **Evidência observada:** interface oferece D4, D6, D8, D10, D12, D20 e D100, configuração e expressão como `1d20`; não há explicação próxima evidente para a notação ou para vantagem/desvantagem.
- **Impacto:** visitante sem experiência pode não saber que dado selecionar nem como ler o total; funcionalidade fica menos útil sem conhecimento externo.
- **Gravidade:** baixa-média; prioridade P3.
- **Solução recomendada:** incluir exemplo curto sob demanda (“1d20 = um dado de vinte lados”) e explicação concisa da vantagem/desvantagem conforme regra atual.
- **Complexidade estimada:** P.
- **Dependências técnicas:** somente microcopy localizado junto da interface; preservar motor, RNG e resultados atuais.
- **Critérios de aceitação:** (1) notação e modificador têm exemplo acessível; (2) vantagem/desvantagem explicam efeito segundo implementação existente; (3) ajuda funciona em mobile/teclado; (4) resultados e histórico não mudam.

### F13 — Limite de conta local aparece como nota secundária

- **Página e fluxo:** cadastro/login.
- **Evidência observada:** tela informa “Acesso local de teste. Ele não autentica em um servidor.” em texto secundário de menor destaque que os campos de cadastro.
- **Impacto:** uma pessoa pode esperar sincronização, recuperação por e-mail ou uso em outro dispositivo e descobrir o limite só depois de criar dados.
- **Gravidade:** baixa-média; prioridade P3, relacionada ao risco de backup F08.
- **Solução recomendada:** declarar o escopo local antes de criar conta e apontar como os dados atuais são guardados/recuperados sem sugerir backend inexistente.
- **Complexidade estimada:** P.
- **Dependências técnicas:** microcopy do fluxo local de autenticação; alinhar com F08 e documentação da V0.2. Nenhuma conta remota deve ser inferida.
- **Critérios de aceitação:** (1) escopo local é legível antes do envio do formulário em desktop e mobile; (2) não promete sincronização/recuperação remota; (3) cadastro e login atuais continuam funcionando.

## Áreas verificadas sem fricção prioritária

- Bibliotecas vazias de personagens e mapas explicam o estado e expõem ação para começar/importar. Biblioteca de aventura apresenta aventura oficial pronta para jogar. Não recomendo acrescentar avisos genéricos nesses estados.
- Fluxos de JSON de personagem, mapa e aventura e PNG de miniatura foram percorridos com ida-e-volta; falhas de importação recuperáveis e incompatibilidade de versão são cobertas pela baseline V0.2. A categoria “Olhos” tinha duas opções na captura; não registrar como estado vazio.
- Sessão local, isolamento de contas, rascunho/reload do criador e retomada da aventura oficial após recarga funcionaram nos percursos observados.
- Não foi observado overflow horizontal nos tamanhos medidos, nem erro de console/assertion na jornada principal. Isto não exclui problemas em dispositivos, navegadores ou tecnologias assistivas não avaliados.

## Capturas reais e comparação responsiva

Capturas PNG e artefatos JSON foram gravados sob `artifacts/` e estão ignorados pelo Git conforme configuração local do projeto; permanecem no diretório de trabalho e não foram incorporados ao repositório. Links abaixo são relativos a este documento.

| Comparação/fluxo | Desktop | Tablet | Mobile |
|---|---|---|---|
| Home visitante | [1440 px](../artifacts/v03-01-entry/home-guest-1440.png) | [768 px](../artifacts/v03-01-entry/home-guest-768.png) | [390 px](../artifacts/v03-01-entry/home-guest-390.png) |
| Perfil | [1440 px](../artifacts/v03-01-entry/profile-1440.png) | [768 px](../artifacts/v03-01-entry/profile-768.png) | [390 px](../artifacts/v03-01-entry/profile-390.png) |
| Ficha, painéis e rolagem | [1440 px](../artifacts/v03-01-p2-sheet-1440.png) | [768 px](../artifacts/v03-01-p2-sheet-768.png) | [390 px](../artifacts/v03-01-p2-sheet-390.png); [320 px](../artifacts/v03-01-p2-sheet-320.png); [1920 px](../artifacts/v03-01-p2-sheet-1920.png) |
| Seleção de magias | [1440 px](../artifacts/v03-01-f00-e2e-spells-1440.png) | [768 px](../artifacts/v03-01-f00-e2e-spells-768.png) | [390 px](../artifacts/v03-01-f00-e2e-spells-390.png) |
| Jornada de campanha | [combate 1440 px](../artifacts/v03-01-f00-e2e-combat-active-1440.png) | [combate 768 px](../artifacts/v03-01-f00-e2e-combat-active-768.png) | [combate 390 px](../artifacts/v03-01-f00-e2e-combat-active-390.png) |
| Cadastro | [1440 px](../artifacts/v03-01-entry/account-register-desktop.png) | — | [390 px](../artifacts/v03-01-entry/account-register-mobile-390.png) |
| Perfil novo / primeiro passo do criador | — | — | [Perfil 390 px](../artifacts/v03-01-entry/profile-setup-mobile-390.png); [Criador 390 px](../artifacts/v03-01-entry/creator-step-1-mobile-390.png) |
| Dados | [1440 px](../artifacts/v03-01-entry/dice-1440.png) | [768 px](../artifacts/v03-01-entry/dice-768.png) | [390 px](../artifacts/v03-01-entry/dice-390.png); [resultado 390 px](../artifacts/v03-01-entry/dice-rolled-390.png) |
| Bibliotecas vazias | [Personagem](../artifacts/v03-01-entry/character-library-empty-1440.png), [mapa](../artifacts/v03-01-entry/map-library-empty-1440.png) | [Personagem](../artifacts/v03-01-entry/character-library-empty-768.png), [mapa](../artifacts/v03-01-entry/map-library-empty-768.png) | [Personagem](../artifacts/v03-01-entry/character-library-empty-390.png), [mapa](../artifacts/v03-01-entry/map-library-empty-390.png) |
| Autoria de aventura e mapa | [Aventura](../artifacts/v03-01-authoring/adventure-editor-desktop.png), [mapa](../artifacts/v03-01-authoring/map-editor-desktop.png) | Overflow verificado em 768 px | [Aventura](../artifacts/v03-01-authoring/adventure-editor-mobile-390.png), [mapa](../artifacts/v03-01-authoring/map-editor-mobile-390.png) |
| Miniatura | [Camadas/variações 1024 px](../artifacts/v03-01-f05j-editor-1024.png), [PNG sem moldura 1024 px](../artifacts/v03-01-f05j-miniature-no-frame-1024.png) | — | [Olhos 390 px](../artifacts/v03-01-f05j-layer-olhos-390.png), [PNG com moldura 390 px](../artifacts/v03-01-f05j-miniature-framed-390.png) |
| Página de legado | [1440 px](../artifacts/v03-01-entry/legacy-1440.png) | [768 px](../artifacts/v03-01-entry/legacy-768.png) | [390 px](../artifacts/v03-01-entry/legacy-390.png) |

## Validações executadas

- Matriz de conta em 1024/390 px: cadastro, login/logout, sessão após recarga, isolamento entre duas contas, rotas protegidas e armazenamento malformado/futuro preservado.
- Criador: percurso representativo de nove etapas, seleção Mage, save/reload de rascunho, edição e round-trip de JSON.
- Jornada de jogo nova e recorrente em 1440/768/390 px: cadastro, personagem, aventura oficial, movimento/investigação/combate por teclado, salvar/recarregar/retomar, recompensa e progressão.
- Ficha em 320/390/768/1024/1440/1920 px; autoria de mapa/aventura, importação/exportação e recarga em 1440/768/390 px; editor/exportação de miniatura em 1024/390 px; mesa de dados em 1440/768/390 px.
- Axe não reportou violações nos estados automatizados cobertos. Sem overflow horizontal nos estados responsivos verificados. Os percursos principais não reportaram erros de browser/console.
- Não foram executadas novas suítes unitárias ou build nesta auditoria; as validações registradas são as jornadas reais de browser pertinentes à tarefa. Não houve alteração de código, contratos, regras, baseline, commit, push ou publicação.

## Próxima tarefa oficial

**No fechamento desta auditoria, a próxima tarefa era V03-02 — Definir primeira sessão guiada.** Ela foi concluída localmente como especificação em 15/12/2026, depois das decisões criativas da Criadora. O roteiro, as lacunas técnicas e a sequência de implementação estão em [`V03_02_GUIDED_FIRST_SESSION.md`](V03_02_GUIDED_FIRST_SESSION.md); a próxima tarefa oficial atual é V03-03. Histórico atualizado em [`POST_MVP_ROADMAP.md`](POST_MVP_ROADMAP.md), seção 19.
