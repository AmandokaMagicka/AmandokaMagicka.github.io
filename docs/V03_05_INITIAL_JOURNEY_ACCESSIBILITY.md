# V03-05 — Acessibilidade da jornada inicial (2026-12-15)

**Estado:** concluída localmente. Sem commit, push ou publicação.

## Escopo entregue

### Primeiro acesso e ações disponíveis

- Cadastro e acesso local levam ao painel pessoal (ou ao destino interno solicitado antes do acesso), em vez de exigir a criação do perfil. O destino de retorno é validado antes da navegação.
- O painel explica que o perfil é opcional e apresenta a criação do primeiro personagem como próximo passo. O personagem pode ser criado sem preencher o perfil completo.
- Perfil, biblioteca vazia e prateleira do criador explicam o que pode ser feito, com ações navegáveis para continuar. Falhas ao carregar o painel oferecem nova tentativa e acesso alternativo à biblioteca/criação.
- Textos da página inicial e da página legada foram alinhados ao que está disponível: a aventura oficial existente pode ser iniciada com personagem concluído; exemplos de façanhas não são apresentados como funcionalidades executáveis.
- A criação opcional do perfil pode ser pulada sem descartar o rascunho da conta. Os modos padrão e avançado continuam usando o mesmo seletor e componente de orientação da V03-04: o padrão recomenda e expande progressivamente; o avançado inicia recolhido e mantém a consulta manual.

### Acessibilidade visual e funcional

- Adicionados link para pular ao conteúdo, região principal identificável, foco visível consistente, texto auxiliar oculto de forma acessível e rolagem com espaço para foco após navegação.
- Ajustados contraste de texto secundário, tamanho/legibilidade dos textos, foco e áreas mínimas dos controles de toque. Botões e avisos mantêm rótulos/estados textuais para comunicar seleção, conclusão e indisponibilidade sem depender somente de cor.
- Revisados nomes acessíveis, relação entre rótulos e controles, grupos de opções, anúncios de progresso/status, ordem de foco, modais de perfil e editor de símbolos. Diálogos abrangidos aceitam teclado, confinam o foco enquanto abertos e o devolvem ao controle de origem ao fechar.
- Respeitado `prefers-reduced-motion` para animações não essenciais; a identidade Arcano Onírico, seus assets, símbolos, tipografia e paleta foram preservados.
- A rotina de acessibilidade automatizada usa axe-core com tags WCAG 2.0, 2.1 e 2.2 A/AA. O padrão de referência é [WCAG 2.2](https://www.w3.org/TR/WCAG22/), incluindo [contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [redimensionamento de texto](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), [refluxo](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [espaçamento de texto](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html), [tamanho mínimo de alvo](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) e [mensagens de estado](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

### Retomada e integridade

- A criação de personagem continua usando os registros e a persistência local existentes. A navegação direta após cadastro não introduz migração ou contrato de dados.
- A V03-05 exercita a retomada do nome/etapa do rascunho após recarga e confirma que modo, orientações e rascunhos permanecem separados por conta local.
- A validação de campanha herdada da V03-04 foi atualizada para a nova jornada sem perfil obrigatório. A aventura oficial existente salvou e retomou checkpoints após recarga e retorno à biblioteca em Chromium. Isso verifica a infraestrutura existente; não implementa a futura aventura guiada.
- Nenhuma regra mecânica de D&D, conteúdo executável de Homebrew, contrato de personagem/campanha ou migração foi alterado por esta etapa.

## Evidências e validação

- `npm.cmd test -- --watch=false`: **101 arquivos e 908 testes aprovados**. A baseline solicitada era 895 testes.
- Testes direcionados da jornada/app, perfil, biblioteca e criador: **5 arquivos e 61 testes aprovados**.
- `npm.cmd run test:e2e:v03-05`: aprovado em Chromium. **14 estados axe sem violações** nos escopos WCAG 2.0/2.1/2.2 A/AA. Teclado, foco de diálogo, dispensa/consulta de orientação, modos, retomada de rascunho, isolamento por conta, movimento reduzido, texto a 200% e espaçamento de texto foram exercitados.
- O fluxo V03-04 `node tools/v03-04-guidance-recovery-e2e.cjs` passou após alinhar seu percurso de cadastro ao painel novo. Confirmou isolamento de conta, retomada do rascunho e da campanha oficial, Axe sem violações nos estados verificados e zero erros de navegador.
- A jornada de acessibilidade foi capturada em **40 combinações de estado e viewport**, sem rolagem horizontal em 1440 px (desktop), 768 px (tablet), 390 px (mobile) e 320 px (mobile estreito). As capturas também incluem ampliação de texto a 200% e espaçamento de texto.
- `npm.cmd run build:pages`: aprovado. `git diff --check`: executado no fechamento. Os arquivos textuais alterados e acrescentados foram verificados com decodificação UTF-8 estrita.

As capturas Chromium estão em `artifacts/v03-05-accessibility/` e são artefatos locais ignorados pelo Git. Exemplos: `guest-home-desktop-1440.png`, `personal-dashboard-empty-mobile-390.png`, `character-library-empty-standard-tablet-768.png`, `character-creator-standard-resumed-mobile-narrow-320.png`, `experience-settings-advanced-desktop-1440.png`, `profile-text-resize-200-percent.png` e `profile-text-spacing-adjustment.png`.

## Limites conhecidos

- axe-core cobre estados renderizados e critérios automatizáveis; não certifica conformidade WCAG integral nem substitui revisão humana de toda a plataforma.
- Teclado e estados de foco foram percorridos em Chromium. Não houve sessão com leitor de tela/tecnologia assistiva real (NVDA, VoiceOver ou TalkBack), teste com pessoas usuárias ou avaliação de todo o catálogo de telas.
- Ampliação foi simulada com texto a 200% e regra de espaçamento; os viewports estreitos cobrem o requisito de refluxo nos fluxos exercitados, mas não constituem verificação manual de zoom do navegador a 400% em cada tela.
- As imagens de evidência permanecem no diretório local `artifacts/` e não fazem parte dos documentos versionáveis.
- V03-06 — validar a primeira aventura com pessoas iniciantes — continua dependendo de decisão da Criadora sobre recrutamento e aprovação de alterações de experiência.
