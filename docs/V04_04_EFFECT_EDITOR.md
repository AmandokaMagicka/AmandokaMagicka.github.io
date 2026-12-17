# V04-04 — Editor visual de efeitos reutilizáveis

**Estado:** implementação integrada localmente em 16/12/2026. O worktree original `D:\Dev\amanda\AmandokaMagicka-v04-04` foi preservado; sem commit, push ou publicação.

## Resultado

O editor de pacotes agora permite criar, editar, duplicar, remover e reutilizar declarações `amandoka-magicka.effect-dsl` v1 em registros personalizados, por formulários tipados e seletores. A declaração é salva em `record.mechanics.homebrewEffects`; `record.effects` e o campo legado `behavior` permanecem preservados. O pacote e a exportação mantêm a forma DSL sem tradução intermediária.

O modo padrão recolhe duração, custos e acumulação para favorecer a configuração guiada. O modo avançado expõe esses detalhes e o caminho técnico dos diagnósticos. A interface mostra resumo em português, validade estrutural, origem, versão e referências qualificadas. A indisponibilidade de execução mecânica é informada separadamente.

O editor verifica a DSL com `validateContentPackEffectDsl` e apresenta diagnósticos contextuais em português. Pacotes com uma declaração inválida não podem ser validados, salvos ou exportados pela página. As opções de referência se limitam ao pacote atual e às versões exatas de dependências declaradas.

Ao atualizar um registro, o editor incrementa sua revisão e atualiza os pins internos afetados, incluindo referências entre efeitos, para que permaneçam consistentes com a versão editada. Efeitos copiados para outro registro recebem um identificador local único.

## Arquivos da V04-04

- `src/app/features/content/effect-editor.component.ts`, `.html` e `.css` — formulário DSL, validação, resumo, CRUD/reuso e manutenção de referências internas.
- `src/app/features/content/content-pack-library-page.ts` e `.html` — integração ao rascunho do pacote, diagnóstico contextual e bloqueio de salvar/exportar quando a DSL é inválida.
- `src/app/features/content/effect-editor.component.spec.ts`, `effect-editor.integration.spec.ts` e `content-pack-library-effect-editor.spec.ts` — testes unitários, integração e round-trip.
- `tools/v04-04-effect-editor-e2e.cjs` — fluxo Chromium com validação visual, acessibilidade, responsividade, teclado e round-trip.
- `docs/V04_04_EFFECT_EDITOR.md` — implementação, evidências e limites.

Na entrega isolada da V04-04, o runtime e a DSL compartilhada permaneceram sem alterações. Na integração, a V04-05 acrescentou o dispatcher mecânico fechado e a V04-06 integrou a prévia segura descrita em [V04_06_EFFECT_SIMULATOR.md](V04_06_EFFECT_SIMULATOR.md). O editor continua criando apenas dados DSL; salvar ou exportar não ativa pacotes.

## Validações e evidências

- Testes focados: **29 passaram em 3 arquivos**.
- Validação isolada da V04-04: **972 testes em 111 arquivos**. Após integrar V04-04 e V04-05, a suíte passou em **992 testes/113 arquivos**; com V04-06 e a correção de troca de alvo do modificador, a suíte atual passou em **1.004 testes/115 arquivos**. A baseline compartilhada de 943 testes foi preservada.
- Build isolado: `npm.cmd run build:pages -- --output-path dist/v04-04-pages` concluiu com sucesso.
- UTF-8 estrito aprovado nos 10 arquivos de implementação, teste, harness e documentação; `git diff --check` terminou com código zero e sem erros de whitespace. Git emitiu avisos LF/CRLF sobre arquivos já alterados no worktree.
- E2E Chromium: criação, duplicação/reuso, salvamento, exportação, reabertura e comparação exata da DSL exportada passaram. Edição, remoção e validação contextual também têm cobertura unitária; nenhum erro de navegador foi observado. A execução integrada final também passou com o simulador presente.
- Responsividade: formulário e lista verificados em 1440, 768, 390 e 320 px, sem overflow horizontal.
- Axe: editor e página completa sem violações nos cinco estados auditados; a varredura completa também inclui o editor de registros V04-02.
- Teclado: foco visível com contorno de 3 px. Movimento reduzido: duração de transição calculada como `0s`.
- Capturas reais do navegador: `artifacts/v04-04/effect-form-desktop.png`, `effect-form-mobile-reduced-motion.png`, `effect-editor-desktop.png` e `effect-editor-mobile-reduced-motion.png`.
- Relatório E2E e pacote exportado: `artifacts/v04-04/report.json` e `artifacts/v04-04/round-trip.am-content-pack.json`.

## Limites conhecidos

Validade estrutural significa que os dados respeitam a DSL v1; não garante execução. A V04-05 só executa as combinações documentadas em [V04_05_EFFECT_RUNTIME.md](V04_05_EFFECT_RUNTIME.md), com release ativa e origem exata autorizada. Os demais efeitos permanecem válidos como dados, mas bloqueados no runtime. O campo legado `behavior` e a lista V02 `record.effects` são preservados; as novas declarações ficam em `mechanics.homebrewEffects`.

A integração corrigiu os três alvos pequenos `target-size` encontrados no editor V04-02, elevando os botões de ações de registro para 44 px e aumentando o espaçamento. O E2E integrado final não registrou violações Axe, incluindo a página completa.
