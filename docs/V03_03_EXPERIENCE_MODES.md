# V03-03 — Escolha dos modos padrão e avançado

**Estado:** concluída localmente em 15/12/2026. Sem commit, push ou publicação.

## Experiência entregue

- A preferência é uma opção de apresentação por conta local. Sem preferência salva, o modo padrão já está ativo.
- No primeiro acesso de contas novas e existentes, um seletor não bloqueante recomenda o modo padrão e compara as duas opções. A pessoa pode continuar sem interagir com ele.
- O seletor compartilhado também fica em **Conta → Configurações**, acessível pelo menu da conta. Essa rota abre as preferências mesmo quando a pessoa ainda não criou um perfil.
- A seleção usa controles de rádio nativos; teclado, foco e leitores de tela recebem a semântica do grupo e da opção marcada.

## Diferenças implementadas no criador

| Área | Padrão — recomendado | Avançado |
|---|---|---|
| Orientações | Exibe explicações curtas em linguagem direta e recomenda a Matriz padrão de atributos sem selecioná-la automaticamente. | Oculta os textos introdutórios. |
| Resumo do personagem | Recolhido inicialmente em desktop; pode ser aberto a qualquer momento. Em telas estreitas segue o recolhimento responsivo existente. | Aberto inicialmente em desktop; os controles responsivos existentes continuam disponíveis em telas estreitas. |
| Espécie, classe e antecedente | Descrições e características adicionais recolhidas em elementos expansíveis. | Descrições e características abertas inicialmente. |
| Atributos | Valores derivados aparecem recolhidos e podem ser consultados. | Valores derivados aparecem abertos. |
| Equipamento e magias | Catálogo completo de equipamento e filtros secundários de magias recolhidos, cada qual expansível. | Catálogo de equipamento e filtros secundários de magias abertos inicialmente. |
| Pendências do rascunho | Permanecem acessíveis por expansão. | Resumo aberto inicialmente. |

As mesmas etapas, componentes, opções, validações e motores são usados nos dois modos. O modo padrão não remove escolhas; opções secundárias continuam disponíveis por expansão. Nenhuma regra, resultado de rolagem, valor mecânico, pacote selecionado ou contrato de personagem/campanha depende do modo. O campo de preferência não é gravado nos registros de personagem ou de campanha.

## Persistência e compatibilidade

`experienceMode` é um campo opcional no registro da conta mantido por `LocalAccountService`. A opção é guardada no catálogo local da conta ativa: contas distintas não compartilham a preferência, ela acompanha logout/login e desaparece quando a conta é excluída. Contas existentes sem o campo continuam válidas e usam o modo padrão até uma escolha explícita; não há migração de dados. Uma falha ao salvar conserva a preferência e os dados anteriores.

Alternar a apresentação não escreve na loja de personagens. O teste Chromium compara os valores serializados da loja de rascunhos imediatamente antes e depois de cada alternância; os mesmos rascunhos e valores continuam disponíveis ao retornar ao criador.

## Identidade e acessibilidade

O seletor reutiliza cores roxas e douradas, tipografia e superfícies funcionais existentes. Não adiciona ornamentos, assets ou animações. Foi conferido por teclado e com `prefers-reduced-motion: reduce`; o layout foi conferido em desktop, tablet e mobile sem rolagem horizontal nos viewports medidos.

## Capturas reais do Chromium

As evidências locais são ignoradas pelo Git e ficam em `artifacts/v03-03-experience-modes/`:

- [Escolha inicial — desktop 1440 px](../artifacts/v03-03-experience-modes/mode-choice-desktop-1440.png)
- [Modo padrão — desktop 1440 px](../artifacts/v03-03-experience-modes/mode-standard-desktop-1440.png)
- [Modo avançado — desktop 1440 px](../artifacts/v03-03-experience-modes/mode-advanced-desktop-1440.png)
- [Configurações — modo avançado — desktop 1440 px](../artifacts/v03-03-experience-modes/mode-settings-advanced-desktop-1440.png)
- [Modo padrão — mobile 390 px](../artifacts/v03-03-experience-modes/mode-standard-mobile-390.png)
- [Modo avançado — tablet 768 px](../artifacts/v03-03-experience-modes/mode-advanced-tablet-768.png)
- [Modo avançado — mobile 390 px](../artifacts/v03-03-experience-modes/mode-advanced-mobile-390.png)

## Validação

- `node tools/v03-03-experience-modes-e2e.cjs`: passou. Chromium confirmou a escolha não bloqueante, gravação e restauração após reload, alternância com teclado, resumo recolhido/expandido conforme modo e preservação byte a byte da loja de rascunhos antes/depois das duas trocas.
- Axe não encontrou violações nos quatro estados analisados: escolha inicial, criador padrão, configurações avançado e criador avançado. Sem erros de console; `prefers-reduced-motion: reduce` foi emulado.
- Viewports 390, 768 e 1440 px sem overflow horizontal. Capturas de escolha e criador em ambos os modos foram geradas em desktop, tablet e mobile.
- `npm.cmd test -- --watch=false`: **98 arquivos, 895 testes passaram**. `npm.cmd run build:pages`: passou; saída `dist/amandoka-magicka`.
- UTF-8 estrito passou nos 22 arquivos de implementação/documentação consultados nesta entrega; `git diff --check` passou sem erros de whitespace (Git emitiu somente avisos de normalização LF/CRLF em arquivos locais). A automação de navegador está em [`tools/v03-03-experience-modes-e2e.cjs`](../tools/v03-03-experience-modes-e2e.cjs).

## Limites e próxima tarefa

Esta etapa não implementou a aventura introdutória, ficha pronta, orientação contextual, retomada após derrota/fuga ou execução mecânica de Homebrew. A orientação dos fluxos existentes foi entregue na V03-04; desfecho terminal de falha continua sem retentativa segura nesta versão.

V03-04 foi concluída localmente em 15/12/2026; arquitetura, fluxos, testes, capturas e limites estão em [V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md](V03_04_CONTEXTUAL_GUIDANCE_RECOVERY.md). Próxima tarefa oficial: **V03-05 — acessibilidade da jornada inicial**, dependente desta entrega.
