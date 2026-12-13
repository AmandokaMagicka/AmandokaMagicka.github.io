# Auditoria técnica de desempenho

Data das medições: 13/12/2026. Alvo principal: `/personagens` (Meus personagens), com oito personagens salvos. Medições locais em build de produção servido em Chromium headless, usando janelas novas e viewport de 1440×900 ou emulação de 390×900. O teste de permanência usou a mesma página por aproximadamente 60 segundos. Os arquivos brutos ficam em `artifacts/perf-library-*.json` e são locais, ignorados pelo Git.

## Conclusões

As capturas originais do Firefox apontam uma concentração muito alta em `tick` e na cadeia Angular, mas não permitem, isoladamente, atribuir a causa a um ciclo da aplicação. Os exports JSON das capturas não estavam disponíveis neste workspace e o source map do bundle implantado `main-GCPNR5CR.js` retornou 404. Portanto, não foi possível simbolizar `FI` e `rm` da versão exata capturada. A inspeção do runtime Angular 22 local associa essa cadeia minificada ao caminho normal de `detectChangesInComponent` e `detectChangesInViewIfAttached`; isso descreve a execução da detecção, não identifica por si só quem a agenda.

O sintoma de JavaScript continuamente ocupado não se reproduziu no Chromium local em `/personagens`, nem antes nem depois das mudanças: nos períodos ociosos, o profiler registrou aproximadamente 2 ms de CPU JavaScript em 10 s e 12 ms em 60 s; não registrou RAFs pendentes nem long tasks. Assim, os dados locais não confirmam um loop de Change Detection. A causa completa das amostras do Firefox continua inconclusiva sem os perfis originais ou source map correspondente.

Foram reproduzidas, porém, duas fontes concretas de trabalho redundante na biblioteca:

1. O conteúdo de `<details>` permanecia montado quando o painel estava fechado. Com oito personagens, isso mantinha oito `MiniatureCompositionComponent`s invisíveis. Cada instância podia compor a miniatura, solicitar/carregar camadas e colorizar imagens; a conclusão assíncrona também pode notificar a vista. O browser tinha trabalho finito e redundante ao carregar/abrir a biblioteca, mas não uma animação contínua em repouso.
2. Ao navegar do criador para a biblioteca, `CharacterLibraryPage.refresh()` carregava e validava outra vez o catálogo estático completo, embora `CharacterService` já o tivesse carregado para validar/listar personagens. Em execução local sem cache HTTP, foram 17 recursos e 9.122.470 bytes nessa segunda carga. Os catálogos são imutáveis durante a versão da aplicação e podiam compartilhar a mesma promessa e os mesmos objetos validados.

Também havia quatro páginas secundárias incluídas no bundle inicial apesar de serem acessadas por rotas próprias. Foram convertidas para carregamento sob demanda. Não foi encontrado loop de RAF na biblioteca: o único RAF de aplicação observado por busca é uma medição pontual do tabuleiro, acompanhada por `ResizeObserver`, fora da rota auditada. O serviço de tempo da plataforma mantém um checkpoint de um segundo enquanto há sessão autenticada e a aba está visível; ele registra tempo/conquistas e respeita visibilidade, atividade, lease entre abas e descarte. Não foi a origem de ocupação contínua nas medições da biblioteca e foi mantido para preservar a funcionalidade.

## Correções implementadas

- A biblioteca mantém os painéis fechados sem instanciar seus detalhes pesados. Ao abrir um painel, a miniatura e o conteúdo são montados; ao fechar, são descartados. O estado de abertura é mantido por personagem e o teste cobre os dois estados.
- A reconciliação entre aparência e equipamento da miniatura é compartilhada no template do painel aberto, evitando chamadas repetidas no mesmo ciclo de renderização.
- `CatalogDataService` agora compartilha a promessa do bundle validado e uma promessa por idioma. Chamadas concorrentes ou posteriores reutilizam os mesmos mapas e objetos. Uma carga rejeitada é removida do cache para permitir nova tentativa.
- `/sobre`, `/legado`, `/perfil` e `/dados` passaram a carregar seus componentes sob demanda. Guardas e rotas de personagens foram preservadas.
- Um predicado de tipo impossível em `character-sheet-overview.ts` foi ajustado de `armor` para o valor do union `armor-training`; o erro TS2367 impedia compilar os testes locais existentes.

Não foi acrescentado `OnPush` manual ou outro mecanismo global: a aplicação usa Signals e Angular 22 sem `zone.js`, e as medições não justificaram uma alteração transversal de Change Detection.

Arquivos da correção de desempenho: `src/app/features/characters/character-library-page.ts`, `src/app/features/characters/character-library-page.spec.ts`, `src/app/core/services/catalog-data.service.ts`, `src/app/core/services/catalog-data.service.spec.ts` e `src/app/app.routes.ts`. Em `src/app/features/characters/character-sheet-overview.ts`, a auditoria alterou somente o discriminante impossível mencionado acima; esse arquivo também contém outras mudanças locais que não são atribuídas à auditoria. Este relatório foi adicionado em `docs/PERFORMANCE_AUDIT.md`.

## Métricas antes e depois

| Cenário | Antes | Depois | Leitura |
| --- | ---: | ---: | --- |
| Componentes de miniatura montados com 8 painéis fechados | 8 | 0 | O trabalho e as imagens das miniaturas fechadas deixam de ser instanciados. |
| Navegação do criador à biblioteca, recursos de catálogo | 17 / 9.122.470 B | 0 / 0 B | O bundle já estava carregado pela sessão antes da navegação; a primeira carga de catálogo continua necessária. |
| JavaScript amostrado durante a entrada na biblioteca, desktop | 5,819 ms | 2,053 ms | Menos trabalho de inicialização do componente nesta sessão. |
| Tempo até a biblioteca estar pronta, desktop | 1.453 ms | 1.509 ms | Sem melhora de tempo total observável; a diferença é pequena e o cache de catálogos não reduziu esse marco nesta execução. |
| Tempo até a biblioteca estar pronta, viewport móvel emulado | 1.446 ms | 1.381 ms | Variação pequena; sem conclusão de melhora geral. |
| JavaScript durante 10 s ociosos, desktop | 1,951 ms | 2,252 ms | Sem redução demonstrável; ambos próximos do ruído/fundo do navegador. |
| JavaScript durante 10 s ociosos, viewport móvel emulado | 1,985 ms | 2,322 ms | Sem redução demonstrável. |
| Heap após GC, desktop, 8 personagens | 19,15 MiB | 16,91 MiB | Menos 2,24 MiB nesta sessão controlada. |
| Heap após GC, móvel emulado, 8 personagens | 19,18 MiB | 16,94 MiB | Menos 2,24 MiB nesta sessão controlada. |
| JavaScript durante 60 s ociosos, desktop | 11,788 ms | 12,327 ms | Praticamente equivalente; o código não estava ocupado continuamente. |
| Heap após GC ao fim de 60 s | 19,20 MiB | 16,89 MiB | Sem crescimento detectável no período; redução compatível com as instâncias ocultas removidas. |
| RAFs agendados / long tasks durante 10 s ociosos | 0 / 0 | 0 / 0 | Nenhum loop de renderização ocioso detectado. |
| Bundle inicial, build anterior à divisão de rotas | 648,22 kB / 150,86 kB estimados de transferência | 512,85 kB / 123,36 kB em snapshot controlado após a divisão | Redução de 135,37 kB brutos; build final deste workspace ficou em 519,69 kB / 125,29 kB após alterações adicionais locais de interface. |

`TaskDuration` do Chrome ficou aproximadamente entre 71–98 ms nos intervalos ociosos de 10 s e 105–175 ms nos de 60 s; variou para cima depois das alterações e inclui tarefas de navegador/renderer além da execução JavaScript. Não é evidência de regressão por si só. Os valores de FPS físico e GPU não são inferíveis do headless e não foram inventados. A janela móvel é emulação de viewport, não um aparelho físico.

## Validação executada

- Reprodução da biblioteca com oito personagens em 1440×900 e 390×900; medidas pré/pós em condições equivalentes, incluindo perfil CDP e coleta de heap após GC.
- Permanência ociosa por cerca de 60 s em desktop antes/depois: nenhum RAF agendado no intervalo, nenhuma long task no intervalo, heap estável após GC.
- Interações de abrir/fechar detalhes, abrir editor visual, trocar cor de pele e salvar: `PERF_LIBRARY_INTERACTIONS_PASS` nas duas viewports.
- No build final, as rotas públicas `/`, `/sobre`, `/dados`, `/legado` e `/perfil` responderam HTTP 200 em Chromium; não houve erros de execução. As rotas carregaram seus chunks sob demanda. `/personagens` e o fluxo protegido foram validados com sessão autenticada em outro fluxo de navegador.
- Fluxo móvel final do criador/editor em 390 px: seleção das opções do Mago, abertura/fechamento do painel de ficha, edição e salvamento de cor de pele concluídos sem erros (`PERF_LIBRARY_INTERACTIONS_PASS`). O assistente selecionou as 13 magias da fonte de classe, mas manteve duas escolhas de outros tipos pendentes no rascunho, então isso não é registrado como criação completa. A rodada anterior `F05J_UI_REVIEW_PASS` também verificou opções de aparência, importação/exportação e dois PNGs.
- Os testes direcionados finais de `character-library-page.spec.ts` e `catalog-data.service.spec.ts` passaram (10 testes). `tsc --noEmit -p tsconfig.app.json` passou. `npm.cmd run build:pages` passou no estado final: bundle inicial 519,69 kB bruto / 125,29 kB estimados de transferência. `git diff --check` não reportou erros; apenas avisos de conversão LF/CRLF.
- Na atualização deste relatório, a suíte completa executou 81 arquivos: 752 testes passaram e 0 falharam. As duas falhas previamente observadas foram reavaliadas: o teste do painel pessoal agora espera a conclusão da atualização de conta verificando o ID do personagem e continua afirmando contador `1` e URL do personagem; o teste do catálogo foi alinhado a 42 caminhos existentes, incluindo 15 máscaras referenciadas, todas presentes no diretório público. A checagem de tipos e o build também passaram; detalhes nesta atualização.

## Limitações e pendências

- Para localizar a origem precisa de `FI`/`rm` e explicar o perfil Firefox original, ainda são necessários os exports JSON das duas capturas ou o source map da versão exata do bundle implantado.
- CPU ociosa, heap e RAFs foram comparados em Chromium headless; os resultados não equivalem a FPS/GPU em dispositivo físico nem a uma medição do Firefox.
- A frequência de ciclos de Change Detection não foi contada diretamente: o build de produção não expõe o profiler Angular (`window.ng` estava ausente). Foram usados perfil de CPU CDP, tempo JavaScript, tarefas longas e instrumentação de RAF como medidas observáveis. Isso não substitui o export das amostras do Firefox.
- O smoke test frio inicial da rota `/` identificou 12,84 MB de imagens PNG. A atualização ao fim deste relatório converteu as imagens que participavam desse volume para WebP com revisão visual e carregamento tardio; consulte a comparação abaixo. Os PNGs originais foram preservados.
- O custo de carregar o catálogo continua existindo uma vez por sessão fria, pois a validação e listagem de personagens dependem desses dados. O cache elimina a repetição e retenção de cópias, não a necessidade funcional de carregá-los.
- Na atualização deste relatório, a suíte completa passou (752/752), a verificação de tipos passou e o build de produção passou com o aviso de orçamento CSS analisado abaixo.


## Atualização: otimização de imagens e estabilização (13/12/2026)

Esta seção atualiza as medições da página inicial e o estado dos testes acima. As imagens foram comparadas em Chromium headless, em contexto novo, sem limitação de rede, servidor local com `Cache-Control: no-store`, em 1440×960 e 390×900 (emulação móvel, DPR 1). A página foi aguardada por 3 s antes das medidas; o heap foi coletado após GC. A medição anterior foi executada nas mesmas condições. Os screenshots antes/depois continuam em `artifacts/home-images-before-desktop.png`, `artifacts/home-images-before-mobile.png`, `artifacts/home-images-after2-desktop.png` e `artifacts/home-images-after2-mobile.png`. O JSON com métricas posteriores está em `artifacts/home-images-after2-metrics.json`; o JSON bruto anterior não está mais presente no workspace, por isso as medidas anteriores abaixo são transcritas do resultado registrado durante a execução original.

### Imagens responsáveis pelo tráfego inicial

A rota inicial carregava a marca, a arte do hero, cinco cartas do leque de tarô, a ilustração de dados e o exemplo de Escorpião. Esses nove URLs somavam 12.841.242 bytes de PNG, aproximadamente os 12,84 MB reportados. A tabela mostra os arquivos originais preservados e os novos derivados WebP:

| Imagem | PNG original (B) | WebP (B) | Redução |
| --- | ---: | ---: | ---: |
| `brand/arcane-emblem` | 1.674.913 | 253.520 | 84,9% |
| `scenes/astral-citadel-hero` | 2.474.210 | 235.118 | 90,5% |
| `mystic/arcana-sun-sample` | 1.103.746 | 189.028 | 82,9% |
| `mystic/arcana-star-sample` | 1.027.055 | 169.836 | 83,5% |
| `mystic/arcana-high-priestess-sample` | 1.027.543 | 167.924 | 83,7% |
| `mystic/arcana-empress-sample` | 1.063.296 | 190.016 | 82,1% |
| `mystic/arcana-moon-sample` | 1.056.584 | 173.976 | 83,5% |
| `scenes/amethyst-dice-card` | 2.630.764 | 148.926 | 94,3% |
| `mystic/zodiac-scorpio-sample` | 783.131 | 119.712 | 84,7% |
| **Total dos arquivos** | **12.841.242** | **1.648.056** | **87,2%** |

A marca foi reduzida de 1254×1254 para 768×768, suficiente para o maior uso observado de 340×340 a DPR 1 e para retina 2×. A cena do hero mantém 1536×1024, necessária para cobrir o hero desktop de 1326×641 sem perder detalhe; o arquivo já fica em 235 kB em WebP. A arte de dados foi reduzida de 1536×1024 para 1024×683 para um quadro de 430×160. As cartas mantêm cerca de 500×716, adequadas ao tamanho desktop máximo do leque; a arte quadrada de Escorpião mantém 626×626 para o recorte de 430×160. A conversão WebP foi feita em alta qualidade (0,90; marca 0,92). Revisão lado a lado dos screenshots desktop e móvel não mostrou mudança perceptível de composição ou identidade visual. A marca continua com canal alpha: os PNG e WebP renderizados pelo Chromium tiveram, respectivamente, 63,99% e 64,60% de pixels totalmente transparentes, com alpha mínimo 0 e máximo 255. Essa comparação foi visual e de transparência; não foi calculado SSIM.

Os caminhos WebP são usados preferencialmente e o PNG original permanece como fallback em erro. Hero e marca usam carregamento imediato; o hero recebe prioridade alta. As imagens em cards e o leque usam `IntersectionObserver` com margem vertical de 120 px e só recebem `src` perto da área visível. Na captura inicial móvel, cinco imagens foram requisitadas; os cards de dados e Escorpião foram requisitados ao rolar até eles. A captura desktop manteve nove URLs de imagem porque o leque e os cards estavam na área inicial. Também foram preparados derivados WebP de `scenes/astral-profile-card` e `legacy/character-heroes` para cards do painel autenticado; esse painel só carrega quando sua tela é aberta. Nenhum PNG de origem ou máscara do compositor de personagens foi substituído ou removido.

### Comparação de navegador

Valores transferidos incluem o tamanho de transferência reportado pela Resource Timing para cada URL único de imagem e para os recursos totais. LCP foi medido por `PerformanceObserver`; CLS soma layout shifts sem entrada recente. São execuções únicas em ambiente local, não percentis de usuários reais.

| Medida | Desktop antes → depois | Móvel emulado antes → depois |
| --- | ---: | ---: |
| Transferência total | 13.458.149 → 2.267.107 B (−83,2%) | 11.297.219 → 1.634.265 B (−85,5%) |
| Transferência de imagens únicas | 12.843.942 → 1.650.756 B (−87,2%) | 10.683.012 → 1.017.914 B (−90,5%) |
| Recursos totais | 14 → 14 | 12 → 10 |
| URLs de imagens requisitados | 9 → 9 | 7 → 5 |
| LCP | 276 → 228 ms | 204 → 156 ms |
| CLS | 0,0074 → 0,0074 | 0,0065 → 0,0065 |
| DOMContentLoaded | 64 → 56 ms | 53 → 50 ms |
| `load` | 264 → 182 ms | 170 → 168 ms |
| Heap JS usado após GC | 2.720.528 → 2.699.272 B (−0,8%) | 2.720.448 → 2.699.468 B (−0,8%) |

A contagem inicial de imagens caiu no móvel porque imagens abaixo ou fora da área visível não iniciaram requisição. O tempo de `load` móvel variou apenas 2 ms; isso não sustenta uma alegação de melhora geral de carregamento naquele viewport. A queda de heap medida é pequena e não demonstra por si só estabilidade de memória prolongada. FPS físico e GPU não foram medidos; viewport móvel é emulação e não aparelho real.

### Testes, CSS e limites remanescentes

- `npm.cmd test -- --watch=false`: **81 arquivos e 752 testes passaram**. As duas falhas antigas foram reavaliadas sem afrouxar as asserções de produto: o teste do painel sincroniza com a chegada do registro da conta nova e ainda confere contador e ID/URL; o teste do catálogo agora espera os 42 caminhos da versão atual. O JSON do catálogo contém 15 caminhos de máscara e todos os 15 arquivos existem sob `public/assets/miniatures/components/masks/`.
- `npm.cmd exec -- tsc --noEmit -p tsconfig.app.json`: passou.
- `npm.cmd run build:pages`: passou. Chunk inicial: 522,48 kB bruto / 125,85 kB de transferência estimada. O orçamento não foi aumentado.
- O build ainda avisa que `character-creator-page.css` excede o alerta de estilo por 2 kB (22 kB ante limite de alerta de 20 kB; erro em 30 kB). A análise do CSS de 24.444 bytes encontrou seletores em escopos distintos que atendem estados/layouts distintos; as poucas declarações literalmente repetidas não removem 2 kB com segurança. Não foi identificado corte conservador suficiente que preserve esses estados visuais, então o aviso permanece registrado em vez de deslocar a regra ou aumentar o limite.
- O consumo contínuo de JavaScript apontado pelo Firefox não foi revalidado nesta tarefa de imagens e não é declarado resolvido. O material ainda não contém exports das duas capturas nem source map da versão exata para simbolizar `FI` e `rm`. A captura de home desta atualização cobre apenas a inicialização e 3 s; ela não conta ciclos de Change Detection nem mede permanência ociosa prolongada. As observações de `/personagens` registradas na auditoria anterior permanecem limitadas ao Chromium local e não explicam, por si, as amostras Firefox.

Arquivos desta atualização: `src/app/shared/directives/lazy-image.directive.ts` e seu teste; referências de imagem em `src/app/app.ts`, `src/app/app.html`, `src/app/features/home/home-page.ts`, `src/app/features/home/personal-home-dashboard.ts` e `src/app/shared/components/tarot-card/tarot-card.ts`; nove derivados WebP da rota inicial, mais `assets/scenes/astral-profile-card.webp` e `assets/legacy/character-heroes.webp`. O documento atualiza os resultados de validação e o status das duas falhas anteriores.