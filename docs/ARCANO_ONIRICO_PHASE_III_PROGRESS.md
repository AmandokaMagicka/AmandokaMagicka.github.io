# Arcano Onírico — progresso da Fase III

Retomada em 14/12/2026 após interrupção de contexto. A integração artística definitiva está autorizada; preservar funcionalidades, artes, estrutura e alterações locais existentes. As três propostas do Véu-lume permanecem disponíveis até escolha da Criadora.

## Etapas

| Etapa | Estado | Registro |
|---|---|---|
| 0. Recuperar instruções, identidade artística, catálogo, referências e estado do Git | Concluída | Skill `dev-orchestrator` e documentos solicitados lidos. Branch `main`, HEAD `2820af6`. A árvore já continha muitas alterações locais e arquivos novos; foram preservados. |
| 1. Auditar a cobertura real por rota e componente | Concluída | A matriz do catálogo confere com as rotas e os seletores de componentes/estilos existentes: início (público e painel), sobre, legado, perfil, dados, biblioteca/criação/ficha/tabuleiro de personagens, bibliotecas/editores de aventuras e mapas, estúdio interno e catálogo artístico. |
| 2. Integrar lacunas aprovadas encontradas na auditoria | Concluída | A integração da Fase III já estava presente no estado local em componentes compartilhados e estilos globais/por página. As rotas mapeadas têm ornamentos, molduras, selos, relíquias, iconografia ou detalhes coerentes com seu nível. Não foi necessário duplicar artes nem inserir decoração genérica. As três propostas do Véu-lume e as manifestações atuais continuam preservadas no catálogo. |
| 3. Investigar avisos de orçamento CSS sem alterar limites | Concluída | `npm.cmd run build:pages` passou sem avisos de orçamento CSS. As folhas de estilo do criador e da visão geral da ficha estão divididas em arquivos menores; cada folha fica abaixo dos 20 kB configurados. Nenhum limite foi aumentado. Bundle inicial: 559,60 kB, abaixo do aviso de 650 kB. |
| 4. Validar visualmente desktop, tablet e mobile, foco e movimento reduzido | Concluída | Chromium capturou 60 vistas (20 estados/rotas × desktop 1440, tablet 768 e mobile 390 CSS px). As verificações passaram sem overflow, imagens quebradas, erros de página/console/rede. Em `prefers-reduced-motion`, a roda tem animação desativada; navegação por teclado mantém contorno de foco de pelo menos 2 px. Capturas representativas foram inspecionadas visualmente. |
| 5. Executar testes, build de Pages e `git diff --check` | Concluída | `npm.cmd test -- --watch=false`: 93 arquivos e 841 testes aprovados. `npm.cmd run build:pages`: compilação concluída, sem aviso CSS. `git diff --check`: sem erros; Git apenas avisou sobre normalização LF/CRLF em arquivos preexistentes. |

## Arquivos da integração Fase III preservados

- Marca, rotas e estilo compartilhado: `angular.json`, `src/app/app.css`, `src/app/app.html`, `src/app/app.routes.ts`, `src/app/shared/styles/arcano-onirico.css`.
- Biblioteca e componentes: `src/app/features/design/arcano-catalog-page.ts` e teste; `src/app/shared/components/arcano-icon/`; `src/app/shared/components/personal-arcane-seal/`; `src/app/shared/components/tarot-card/tarot-card.ts` e `tarot-card-motion.css`.
- Páginas: `src/app/features/home/` (início e painel pessoal); `src/app/features/profile/`; `src/app/features/dice/`; `src/app/features/characters/` (biblioteca, criação, ficha e estúdio de assets); `src/app/features/adventure/` (tabuleiro, aventuras e mapas).
- Assets: `public/assets/artistic/**/*` (ícones, ornamentos, molduras, selos, relíquias, surrealismo e os três pares de propostas do Véu-lume); `public/assets/brand/amandoka-lettering.png`.
- Direção/documentação: `AGENTS.md`, `docs/ARTISTIC_IDENTITY_ARCANO_ONIRICO.md`, `docs/ARTISTIC_ASSETS_CATALOG.md`, `docs/artistic-references/README.md`.

Esses arquivos e diretórios já tinham alterações locais quando a retomada começou. Foram conferidos e preservados; regras de RPG, dados e navegação não foram reescritos nesta retomada.

## Arquivos modificados nesta retomada

- `docs/ARCANO_ONIRICO_PHASE_III_PROGRESS.md` — criado e atualizado com etapas e inventário de arquivos.
- `tools/capture-arcano-phase3.cjs` — corrigido o seletor da verificação de movimento reduzido e adicionada verificação de foco de teclado.
- `artifacts/arcano-onirico/phase-iii/capture-index.md` e `artifacts/arcano-onirico/phase-iii/*.png` — índice e 60 capturas reais de navegador para a matriz da Fase III (diretório ignorado pelo Git).

As demais alterações observadas no Git são preexistentes a esta retomada e foram preservadas.

## Etapas pendentes

Nenhuma etapa de integração ou validação desta retomada. Aprovação visual da Criadora continua necessária antes de qualquer publicação, conforme as instruções permanentes do projeto.
