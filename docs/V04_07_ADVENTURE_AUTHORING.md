# V04-07 — CRUD de aventuras simples

## Escopo implementado

A autoria de aventuras simples acontece no navegador e é isolada pela conta local ativa. A biblioteca permite criar, reabrir, duplicar, editar, excluir após confirmação, exportar e importar uma aventura JSON. Mapas autorais podem ser associados aos capítulos e são incluídos na exportação da aventura. O armazenamento local não é sincronizado com servidor.

Os formulários guiados permitem editar título, descrição, introdução, capítulos/cenas, mapas associados, diálogos e objetivos. Mapas reutilizam o editor e o contrato de tabuleiro existentes, com terrenos, obstáculos, entidades, objetos, ações, entradas, saídas e áreas que o runtime atual conhece. Diálogos podem selecionar um NPC presente no mapa da cena; objetivos podem apontar para um capítulo ou valer para a aventura inteira.

O schema `amandoka-adventure`/`amandoka-map`, versão 1, é fechado e validado antes de salvar, importar, exportar ou abrir a sessão de teste. A validação confere campos permitidos, limites, IDs únicos, timestamps, estrutura do tabuleiro, referências de mapas/capítulos/NPCs e compatibilidade dos dados de tabuleiro com `inspectAdventureBoardScene`. Exportações usam envelopes versionados; a importação valida o arquivo todo antes de persistir e reidentifica aventura, mapas, entidades e referências locais para criar uma cópia independente.

## Sessão local de teste

Uma aventura que passa a validação abre em `/aventuras/:id/testar`. A tela percorre os capítulos e apresenta a introdução, o mapa estático, objetos/ações descritivas, diálogos e objetivos. A projeção `resolveAdventureTestContent` reúne referências resolvidas sem criar save de campanha ou alterar personagens. É uma prévia narrativa e de tabuleiro para conteúdo simples; não é o runtime jogável oficial.

## Limites e decisões pendentes

- Não há programação, JavaScript, HTML executável, templates, URLs de código, expressões ou interpretação de texto como regra.
- Esta entrega não acrescenta ramificações, escolhas, gatilhos, flags, combate de aventura, magia, testes de perícia, recompensas, finais executáveis nem regras novas. Os dados antigos dessas seções que possam existir em cópias locais são preservados no schema compatível, mas não são expostos como editores desta entrega.
- A sessão de teste não grava progresso, não modifica fichas e não pode ser retomada como campanha.
- Publicação, hospedagem, catálogo remoto, sincronização e compartilhamento continuam fora do escopo. A política e o modelo remoto dependem de decisão expressa da Criadora.
- Qualquer ampliação de capacidades mecânicas, narrativa ramificada ou editores avançados permanece para tarefas futuras, incluindo os escopos planejados da V0.6.

## Implementação

- Schema e projeção de teste: `src/engine/adventure/authoring-content.ts` e `src/engine/adventure/adventure-test-session.ts`.
- Persistência, duplicação, exportação e importação com referências remapeadas: `src/app/core/adventure/adventure-authoring.service.ts`.
- Biblioteca, formulários e sessão local: `src/app/features/adventure/` e rota `/aventuras/:id/testar`.
- Testes unitários, de serviço e E2E ficam junto dos módulos e em `tools/authoring-workspace-e2e.cjs`.

## Validação local

- E2E Chromium percorreu cadastro local, criação/duplicação/edição e exclusão confirmada, associação de mapa, persistência/reabertura, exportação/importação como cópia e abertura da cópia importada na sessão local.
- Axe Core não encontrou violações nas bibliotecas de aventuras/mapas, nos editores, na sessão de teste e na sessão importada. O E2E também verificou teclado para mudar de cena, `prefers-reduced-motion`, ausência de overflow horizontal e larguras de 390, 768 e 1440 CSS px; o navegador não registrou erros.
- Capturas reais estão em `artifacts/v04-07/`: bibliotecas e editores em desktop/móvel e sessão de teste em desktop/móvel.
- Suíte completa: `npm.cmd test -- --watch=false` passou com 922 testes em 103 arquivos. Build Pages: `npm.cmd run build:pages` passou; bundle inicial 568,54 kB bruto (133,82 kB estimados de transferência), sem falhas de compilação.
- `git diff --check` terminou com código 0. Git emitiu apenas avisos de normalização LF/CRLF nos arquivos já alterados do worktree.
