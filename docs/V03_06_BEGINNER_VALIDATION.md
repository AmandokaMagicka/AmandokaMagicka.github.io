# V03-06 — Validar a primeira aventura com pessoas iniciantes

**Estado:** preparação técnica e documental concluída em 15/12/2026; **homologação humana pendente**. Não houve recrutamento, sessão com participantes, coleta de impressões ou reformulação da experiência. Nenhum resultado humano está registrado neste documento.

## Viabilidade verificada no código

O runtime atual executa a aventura oficial fixa **O Eco Sem Nome**. **O Eco Sem Nome — A Vigília sob a Lua** é o título e o roteiro editorial especificados na V03-02; esse novo fluxo de tutorial, seus textos e a opção de ficha pronta não foram implementados. A campanha fixa existente é jogável com personagem concluído e preserva o conteúdo e os contratos já aprovados.

| Etapa/capacidade | Estado atual | Limite a comunicar durante a avaliação |
|---|---|---|
| Primeiro acesso e modo | Cadastro local, painel inicial e seletor de experiência padrão/avançado estão implementados. A escolha de modo é reversível e por conta local. | Não há serviço de conta remota nem sincronização. |
| Criação de personagem | O criador existente produz personagens jogáveis e pode retomar um rascunho. | Não existe ficha inicial pronta; a criação completa continua sendo necessária para iniciar a aventura. |
| Ficha e orientação | A ficha, a mesa de rolagens e as orientações contextuais existentes podem ser usadas. | A orientação de campanha é contextual; o tutorial narrativo completo da V03-02 não existe. |
| Bosque do Luar | Cena executável: deslocamento, Guia da Clareira, Altar Lunar, conversas, pistas, testes e exploração. Há também um encontro opcional no recorte existente. | Pistas podem vir de mais de um caminho; não presumir que uma tentativa isolada seja a única solução. |
| Cripta Afundada | Cena executável: Guardião, sarcófago, investigação, diário e deduções. Hipótese incorreta aumenta o alerta e preserva as pistas para revisão. | Os dois capítulos finais usam a mesma cena estática da Cripta. |
| Combate | Ciclo de combate executável contra perfis suportados, incluindo o Skeleton do clímax. Iniciativa, ações, movimento, recursos, PV e checkpoints são integrados. | A allowlist é limitada. Na aventura, as magias suportadas são Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark; Second Wind é a característica de classe suportada. Não inferir execução de outras magias, criaturas ou características do SRD. |
| Deduções, objetivo e recompensa | A solução correta e a vitória encerram a campanha com sucesso. XP, moedas e equipamento usam IDs idempotentes. Vitória antes da dedução também pode ser concluída depois. | A campanha não exige um perfil completo nem cenário autoral. |
| Descanso durante a aventura | O motor de descanso existe, mas o tabuleiro não oferece uma ação contextual de descanso; os controles de descanso da ficha ficam bloqueados com o personagem em aventura. | Recurso insuficiente pode limitar a continuação; não orientar a pessoa a descansar na ficha. |
| Falha/fuga | Derrota e fuga encerram em falha, preservando pistas, personagem e estado para consulta. | Não há retentativa segura após esse fim. Uma sessão de demonstração usa perfil descartável; não prometer que a campanha pode ser reiniciada. |
| Interrupção e retomada | A campanha grava checkpoint local por conta/personagem/aventura; reload ou retorno à biblioteca permite retomar/rever o estado validado. | O progresso depende do mesmo dispositivo e da mesma conta local. Não há backup, exportação de save ou sincronização. |
| Aventuras personalizadas | Podem ser editadas, salvas e exportadas. | O runtime não executa suas mecânicas; somente O Eco Sem Nome tem compatibilidade de execução nesta versão. |

Fontes de implementação e contrato: `src/engine/adventure/adventure-content.ts`, `adventure-validation.ts`, `ADVENTURE.md`, `ROADMAP.md`, `V03_02_GUIDED_FIRST_SESSION.md` e `V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md`.

## Ambiente local isolado

O comando `npm run demo:v03-06` abre a aplicação local em Chromium gerenciado pelo Playwright, usando uma pasta de perfil nova com prefixo `amandoka-v03-06-demo-` dentro da pasta temporária do sistema. O perfil não reutiliza o navegador pessoal. A conta, o personagem e a campanha criados nessa janela ficam nesse perfil temporário; o mesmo perfil é reaberto se a janela for fechada para simular interrupção. Ao digitar `q` no terminal, a demonstração encerra e remove somente essa pasta temporária. Ctrl+C também encerra a demonstração.

Por padrão, o comando inicia `ng serve` em `127.0.0.1:4306`. Se essa porta estiver ocupada no PowerShell, execute `$env:V03_06_DEMO_PORT='4307'` antes do comando. Opcionalmente, `V03_06_DEMO_BASE_URL` aponta para um servidor HTTP local já em execução. O launcher rejeita hosts que não sejam `localhost`/`127.0.0.1` e exige terminal interativo para uma sessão humana. O modo `npm run demo:v03-06 -- --smoke-check` inicia headless, confirma o perfil inicialmente vazio, testa persistência após reabertura e encerra sem dados de participante. O launcher não prepara uma conta/personagem no perfil real nem exporta os dados da sessão.

Para avaliar primeiro acesso e criação, a janela abre sem conta e sem dados semeados: a pessoa percorre o produto real e decide suas escolhas. Não pedir nome real, contato ou senha reutilizada; não gravar tela/áudio. Interromper a sessão fecha apenas a janela, mantendo o perfil temporário enquanto o launcher aguarda o retorno. Encerrar com `q` descarta o perfil e seus dados locais.

Para repetição automatizada da preparação de personagens/cenários e da exploração, estão disponíveis os harnesses existentes:

- `node tools/v03-04-guidance-recovery-e2e.cjs` cria contas fictícias em um contexto Chromium novo e percorre retomada de rascunho e da campanha oficial.
- Dentro desse fluxo, `tools/f00-responsive-e2e.cjs` cria personagem de teste e exercita Bosque, Cripta, dedução, combate, recompensa e retomada usando controles de navegador e determinismo de teste.
- `npm run test:e2e:v03-05` simula modos, acessibilidade, isolamento por conta e retomada de rascunho em Chromium.

Essas automações gravam somente nos contextos/perfis de teste que criam. Seus resultados são evidência técnica automatizada e não contam como observação de iniciante.

## Protocolo de sessão moderada

Usar este protocolo somente após a Criadora decidir se haverá recrutamento, como ocorrerá e quais alterações de experiência poderão ser propostas. Não há número de participantes nem critério quantitativo de aprovação predeterminado neste documento; definir isso antes de convidar pessoas. A participação deve ser voluntária, e a sessão pode ser encerrada a qualquer momento.

### Preparação de cada sessão

1. Abrir um perfil descartável com `npm run demo:v03-06`; confirmar que o endereço exibido é local.
2. Preparar observação manual no formulário abaixo, sem nome, contato, áudio ou vídeo. Usar somente um código de sessão não identificável.
3. Explicar que se avalia a interface, não o conhecimento ou desempenho da pessoa; pedir que narre o que espera e o que tenta fazer, sem ensinar as respostas.
4. Deixar a pessoa usar mouse, teclado e zoom conforme preferir. Não resolver tarefas por ela. Se houver pausa, perguntar se deseja uma dica neutra, continuar ou encerrar.
5. Não induzir derrota/fuga. Se ocorrer fim terminal de falha, registrar o limite observado, não sugerir reinício e encerrar ou fazer debriefing; o perfil é descartável.

### Tarefas e perguntas neutras

| Fase | Tarefa para a pessoa | Observar/perguntar sem conduzir |
|---|---|---|
| Primeiro acesso | Começar do estado inicial e identificar o que pode fazer. | “O que você acha que este produto permite fazer?” “O que tentaria primeiro?” |
| Modo de experiência | Escolher ou manter um modo e explicar a escolha. | “O que você espera que mude com esta opção?” |
| Criar personagem | Criar um personagem que gostaria de levar à aventura. | Onde hesita, volta ou pede ajuda; “O que esta etapa está pedindo?” |
| Compreender a ficha | Localizar PV e uma ação/recurso disponível; explicar o que entende. | “O que você usaria para saber se ainda pode agir?” “O que este valor significa para você?” |
| Orientação contextual | Consultar, recolher ou dispensar a orientação como preferir. | “Esta explicação ajuda a decidir o próximo passo?” “Que palavra ficou sem sentido?” |
| Rolagem | Fazer uma rolagem livre e depois uma ação que peça teste na aventura. | “O que você espera que cada rolagem resolva?” “Como interpreta o resultado?” |
| Exploração | Investigar a clareira, conversar, examinar sinais e consultar o diário. | Quais pistas chamam atenção; se entende como voltar a uma escolha/hipótese. |
| Consequência | Escolher uma hipótese com base nas pistas e observar a resposta. Se desejar, revisar uma hipótese incorreta. | “O que mudou por causa da sua escolha?” “O que você acha que ainda pode fazer?” |
| Combate | Entrar no encontro quando o fluxo oferecer e escolher as ações por conta própria. | Se identifica turno, alvo, custo, resultado e o estado de PV/recursos. Não indicar a ação “correta”. |
| Interrupção/retomada | Após um checkpoint salvo, sair para a biblioteca ou recarregar e voltar à campanha. | Antes de sair: “O que espera encontrar ao voltar?” Depois: “O que parece ter sido preservado?” |
| Dificuldade/abandono | Em qualquer etapa, convidar a pessoa a dizer se continuaria, pediria ajuda ou pararia. | Registrar a etapa e o motivo somente se a própria pessoa quiser explicar; não insistir para continuar. |

O facilitador pode oferecer uma única dica neutra depois de observar a tentativa, por exemplo: “O que você gostaria de entender melhor nesta tela?”. Registrar que houve ajuda e qual texto/controle a antecedeu. Não transformar a sessão em instrução de D&D.

## Formulário simples de impressões

**Modelo em branco. Não preencher nem coletar respostas antes da autorização da Criadora.** Usar uma cópia local por sessão após autorização. Não registrar nome, e-mail, telefone, voz, imagem, data de nascimento, localização ou qualquer outro identificador pessoal.

- Código aleatório da sessão: `__________`
- Data (se autorizada): `__________`
- Navegador/dispositivo e tamanho aproximado de tela: `__________`
- Consentimento voluntário confirmado: `sim / não` — se “não”, não iniciar.

Escala para as perguntas fechadas: **1 = nada claro/fácil; 2 = pouco; 3 = razoável; 4 = claro/fácil; 5 = muito claro/fácil; N/A = não observado**.

| Tema | Nota | Impressão nas palavras da pessoa, sem identificadores |
|---|---:|---|
| Entendeu por onde começar no primeiro acesso | ___ / 5 / N/A | ______________________________ |
| Entendeu a diferença entre os modos | ___ / 5 / N/A | ______________________________ |
| Conseguiu avançar na criação do personagem | ___ / 5 / N/A | ______________________________ |
| Entendeu os valores importantes da ficha | ___ / 5 / N/A | ______________________________ |
| Entendeu as orientações quando apareceram | ___ / 5 / N/A | ______________________________ |
| Entendeu o resultado da rolagem | ___ / 5 / N/A | ______________________________ |
| Encontrou algo para investigar/explorar | ___ / 5 / N/A | ______________________________ |
| Entendeu a consequência da escolha | ___ / 5 / N/A | ______________________________ |
| Entendeu como interromper e voltar | ___ / 5 / N/A | ______________________________ |
| Sentiu que poderia parar ou pedir ajuda | ___ / 5 / N/A | ______________________________ |

| Etapa | Resultado (sem ajuda / dica neutra / ajuda direta / não concluiu / parou / não observado) | Dúvida, bloqueio ou ponto de abandono observado |
|---|---|---|
| Primeiro acesso e modo | __________ | ______________________________ |
| Criação/ficha | __________ | ______________________________ |
| Orientações/rolagens | __________ | ______________________________ |
| Exploração/dedução | __________ | ______________________________ |
| Combate | __________ | ______________________________ |
| Interrupção/retomada | __________ | ______________________________ |

- O que foi mais difícil? `________________________________________________`
- Houve algo que você esperava que acontecesse e não aconteceu? `________________`
- Em que ponto você teria parado sem acompanhamento? `________________________`
- O que mais ajudaria a seguir por conta própria? `______________________________`
- Comentários adicionais opcionais: `__________________________________________`

## Modelo de relatório de resultados

**Deixar em branco até existir uma sessão autorizada. Não substituir campos vazios por resultados automatizados.**

### Identificação e método

- Estado: `não realizado / em andamento / revisado pela Criadora`
- Período: `__________`
- Código(s) de sessão, sem identificação: `__________`
- Participantes observados: `__________` (preencher somente após sessões reais autorizadas)
- Versão/estado local da aplicação e navegador: `__________`
- Protocolo e tarefas realmente percorridas: `__________`
- Aprovação prévia para recrutamento/coleta e escopo: `__________`
- Gravação de áudio/vídeo: `não` (qualquer exceção exigiria autorização específica)

### Observações humanas

| Tarefa | Concluiu sem ajuda / com dica / com ajuda / não concluiu / interrompeu | Dúvida ou comportamento observado | Frequência observada (n/N, se autorizada) | Evidência não identificável |
|---|---|---|---|---|
| Primeiro acesso e modo | __________ | __________ | __________ | __________ |
| Criação e ficha | __________ | __________ | __________ | __________ |
| Orientação e rolagens | __________ | __________ | __________ | __________ |
| Exploração, dedução e consequência | __________ | __________ | __________ | __________ |
| Combate | __________ | __________ | __________ | __________ |
| Interrupção e retomada | __________ | __________ | __________ | __________ |

### Síntese e decisão

- Dificuldades recorrentes observadas: `__________`
- Dúvidas ou palavras sem compreensão: `__________`
- Etapas de pausa/abandono e explicações voluntárias: `__________`
- Aspectos que funcionaram para as pessoas observadas: `__________`
- Limitações técnicas encontradas (separadas de problemas de compreensão): `__________`
- Mudanças de experiência propostas, cada uma sujeita à aprovação: `__________`
- Itens que exigem nova validação humana: `__________`
- Decisão da Criadora sobre homologação e pendências: `__________`

## Verificações técnicas automatizadas desta preparação

Registrar aqui somente execuções feitas no fechamento da tarefa:

| Verificação | Resultado |
|---|---|
| Suíte completa — preservar baseline 101 arquivos/908 testes | **Passou:** 101 arquivos, 908 testes. |
| Build Pages | **Passou:** `npm run build:pages`; saída em `dist/amandoka-magicka`. |
| Launcher isolado — `node --check tools/v03-06-demo-launcher.cjs` e `npm run demo:v03-06 -- --smoke-check` | **Passou:** sintaxe válida; perfil recém-criado sem conta/personagem, gravação persistiu após fechar/reabrir o Chromium; perfil temporário removido ao final. |
| E2E de escolha/alternância de modo — `node tools/v03-03-experience-modes-e2e.cjs` | **Passou funcionalmente:** escolha inicial, teclado, persistência após reload, alternância reversível sem alterar personagem, três viewports e zero erros de navegador. Axe reportou **uma violação moderada `heading-order`** no estado inicial, no título `h3` de `#contextual-guidance-0-heading`; os outros três estados avaliados não tiveram violações. O harness foi atualizado para os seletores atuais de orientação contextual. Não houve mudança na interface. |
| E2E de recuperação/contexto e campanha — `node tools/v03-04-guidance-recovery-e2e.cjs` | **Passou:** personagem e campanha oficial por Chromium; Bosque, Cripta, pistas/dedução, combate, recompensa e retomada por reload/retorno à biblioteca; conta isolada, 390/768/1440 px, cinco estados Axe sem violações, movimento reduzido e zero erros de navegador. |
| E2E de acessibilidade/primeira jornada — `npm run test:e2e:v03-05` | **Passou:** 14 estados Axe sem violações; 40 estados/capturas responsivos em 320/390/768/1440 px, teclado/diálogo, modos, isolamento, retomada, texto 200%, espaçamento e movimento reduzido; zero erros de navegador. |
| Integridade de whitespace — `git diff --check` | **Passou**, sem erros de whitespace. Git apenas emitiu avisos de normalização LF/CRLF em arquivos locais preexistentes. |
| Validação UTF-8 estrito dos documentos, package e harnesses tocados | **Passou:** 6 arquivos decodificados sem erro. |

Resultados dessas verificações continuam sendo técnicos. A homologação V03-06 só será concluída após sessões humanas autorizadas e aceite da Criadora com pendências nomeadas. Nenhuma reformulação de experiência faz parte desta preparação.

## Decisões humanas pendentes e trabalho independente

V03-06 depende formalmente da decisão da Criadora sobre recrutamento/realização das sessões e sobre aprovação de eventuais mudanças de experiência. Este trabalho não recrutou ninguém nem coletou dados; portanto, a linha permanece **pendente de homologação humana**.

O próximo trabalho que pode começar sem esperar essa homologação é **V04-01 — definir o editor comum de pacotes**, pois depende de V02-10, já concluída localmente, e não de V03-06. Após V04-01, V04-02, V04-03 e a parte local de V04-07 podem seguir conforme suas dependências e decisões específicas no roadmap. As demais tarefas posteriores continuam sujeitas às dependências próprias; esta observação não as inicia nem as aprova.
