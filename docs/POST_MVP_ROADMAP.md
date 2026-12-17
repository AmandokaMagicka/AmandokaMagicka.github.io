# Roadmap de consolidação pós-MVP

**Auditoria:** 13/12/2026

**Base observada:** `main`, commit `2820af6` (`origin/main` no mesmo commit).
**Escopo da auditoria-base:** fotografia do estado observado em 13/12/2026. Atualizações de fase registram implementação, validação e limites; não concedem aprovação artística nem autorização de publicação.

## Como interpretar o estado

- **Concluída e validada:** integração demonstrada dentro do escopo declarado por testes automatizados e/ou percurso de navegador registrado.
- **Implementada, mas não validada:** existe fluxo conectado, mas falta evidência suficiente do caminho real relevante.
- **Parcialmente implementada:** uma parte executa; há limites de cobertura, opções ou integração que impedem considerar a funcionalidade completa.
- **Não implementada:** não há fluxo executável no app/engine, mesmo que exista planejamento ou material visual.
- **Bloqueada por dependência externa:** exige um serviço, arquivo ou decisão externa indispensável indisponível.

Não foi identificado bloqueio técnico por serviço externo. Aprovação artística, definição de cânone e decisões da Criadora são dependências editoriais e aparecem como tais; não foram tratadas como falhas técnicas nem aprovadas por inferência.

## 1. Estado real do repositório

No início da auditoria, `git status --short --branch` estava limpo em `main...origin/main`; `HEAD` e `origin/main` eram `2820af6`. Não havia alterações locais rastreadas ou não rastreadas a preservar. Os testes e capturas desta auditoria usaram caminhos de saída próprios sob `dist/post-mvp-audit` e `artifacts/post-mvp-audit-*`; capturas preexistentes não foram substituídas. Não houve commit, push ou publicação.

O MVP `v0.1.0-mvp` e suas fases F00–F22 continuam concluídos no recorte historicamente aprovado. Isso não significa que todo o SRD, uma plataforma Homebrew, um editor de campanhas ou um motor genérico de RPG Solo estejam implementados. `docs/ROADMAP.md` preserva o registro das fases anteriores e também contém o planejamento modular futuro; este documento organiza a consolidação pedida a partir do código observado em 13/12/2026.

A aplicação é Angular/TypeScript client-side. Os módulos puros em `src/engine` fornecem domínios reutilizados por páginas e serviços Angular. Dados SRD e assets são empacotados localmente. Conta, personagem, perfil, histórico de dados e campanha persistem no navegador; não há autenticação de servidor, sincronização remota ou recuperação em nuvem.

## 2. Funcionalidades e classificação

### Criador — nove etapas

As nove etapas existem em `CharacterCreatorPage`; a spec verifica as nove abas, navegação, retomada e rascunho incompleto. O E2E atualizado percorre as nove etapas com controles reais e conclui um Mago. A classificação abaixo separa essa jornada representativa dos limites de regras e da matriz de combinações ainda pendente.

| Etapa | Estado | O que funciona e o que falta comprovar |
|---|---|---|
| 1. Identidade e história | **Concluída e validada no percurso representativo** | Campos de identidade e narrativa foram preenchidos; rascunho incompleto foi salvo, retomado após reload e usado para completar a jornada. |
| 2. Espécie e classe | **Parcialmente implementada** | O E2E representativo conclui humano/Mago; opções dos 9 registros de espécie e 12 classes entram no criador. Validações e efeitos são recortes tipados, não execução geral de todos os traços e características. |
| 3. Antecedente, talentos e idiomas | **Parcialmente implementada** | O E2E percorre escolhas representativas e compara antecedente, talentos e idiomas no round-trip. Os 4 antecedentes fornecem escolhas estruturadas; nem todo efeito textual tem consumidor mecânico. |
| 4. Distribuição de atributos | **Concluída e validada no percurso representativo** | Atributos do personagem foram configurados pelos controles atuais e comparados no round-trip JSON. As opções e combinações não foram exaustivamente percorridas. |
| 5. Perícias e proficiências | **Parcialmente implementada** | Escolhas representativas foram comparadas no round-trip; concessões rastreadas alimentam testes e ficha, mas concessões e efeitos de todas as características de classe/espécie não são genéricos. |
| 6. Equipamentos iniciais | **Concluída e validada no percurso representativo** | Pacotes foram escolhidos e confirmados pelos controles reais; o inventário de 10 itens e o equipamento sobreviveram à edição, exportação e importação. As combinações não foram exaustivamente percorridas. |
| 7. Seleção de magias | **Parcialmente implementada** | O percurso Mago selecionou e round-tripped 16 escolhas; origem, círculo, quantidades, espaços e reconciliação ficam no registro. Selecionar uma magia não significa que ela execute na aventura; só 5 magias têm consumidor de combate auditado. |
| 8. Aparência | **Parcialmente implementada** | Editor integrado, catálogo, compositor, recoloração e persistência funcionam para os componentes registrados. A variedade é limitada e nenhuma combinação foi aprovada artisticamente nesta auditoria. |
| 9. Ficha de revisão | **Concluída e validada no percurso representativo** | Revisão foi alcançada pela navegação da interface e personagem válido foi concluído; avisos de rascunho incompleto não bloquearam o salvamento inicial. |

**Criador completo:** **Parcialmente implementado; jornada P1-CREATOR-01 validada no caso representativo.** O E2E criou um Mago válido do início ao fim pelas nove etapas, salvou e retomou rascunho após reload, editou e salvou o personagem, exportou JSON, importou-o pela biblioteca e comparou os dados essenciais. A jornada existente de Guerreiro também passou nos cinco viewports responsivos. A validação não cobre todas as 12 classes nem todas as combinações de regras.

### Ficha, personagens e persistência

| Funcionalidade | Estado | Evidência e limite |
|---|---|---|
| Ficha de revisão do criador | **Parcialmente implementada** | Reutiliza projeções e links para as etapas. Ainda depende do fechamento do wizard e de validação integrada com personagem completo. |
| Ficha de jogo `/personagens/:id/ficha` | **Consolidada e validada no recorte P2-SHEET-01** | Exibe nove painéis, oferece rolagens e alterações persistíveis e preserva a composição da miniatura. Ações em aventura continuam centralizadas no tabuleiro; acerto/alvo/dano em criatura não são resolvidos pela ficha; efeitos sem contrato continuam identificados como indisponíveis. |
| Biblioteca e edição | **Parcialmente implementada** | Lista registros locais, retoma rascunhos, permite editar e abrir ficha/tabuleiro. O E2E atual comprovou retomada, edição e salvamento de personagem completo; a cobertura não é exaustiva entre classes. |
| Persistência local de personagens | **Concluída e validada** | `CharacterService` cria, valida, salva, lista, edita e conclui registros por conta; lojas v1 permanecem compatíveis e lojas legadas exigem migração explícita com journal, sem escrita durante leitura. Saves de campanha seguem v1. |
| Conta, sessão e isolamento local | **Concluída e validada** | Cadastro/login local usa PBKDF2 com salt e Web Crypto; rotas são protegidas e dados separados por conta. A matriz executada passou em 1024 e 390 px, incluindo reload, troca de contas, rotas diretas, payload inválido/futuro e armazenamento indisponível. Isso não autentica identidade fora deste navegador e os dados locais podem ser manipulados pelo titular do dispositivo. |
| Importação/exportação JSON de personagem | **Concluída e validada no percurso representativo** | O E2E exportou o personagem pela biblioteca, importou o arquivo pelo seletor real, confirmou novo ID e comparou identidade, espécie, progressão, atributos, escolhas, equipamento, inventário, magias, recursos e estado. Motor e serviço também têm testes; outros formatos/payloads continuam cobertos pelas respectivas validações automatizadas. |
| Importação/exportação de campanhas e pacotes | **Não implementada** | Não há fluxo genérico de intercâmbio de campanha/pacote; o save atual é específico da aventura fixa. |

### Miniaturas e estúdio de assets

| Funcionalidade | Estado | Evidência e limite |
|---|---|---|
| Editor e composição integrados ao personagem | **Consolidados tecnicamente em P3-MINIATURE-01** | Criador, ficha, biblioteca, editor, Estúdio e tokens usam `MiniatureCompositionComponent`; a exportação PNG compartilha a mesma geometria, ordem, rotação, opacidade, recoloração e máscaras. Cada contexto mantém sua moldura, fundo e dimensões. O editor mostra apenas arte disponível e compatível; referências salvas indisponíveis ou incompatíveis permanecem exportáveis e geram avisos recuperáveis. |
| Catálogo visual | **Estrutura orientada por dados; variedade artística pendente** | Inventário P3: 22 componentes, 9 disponíveis e 13 pendentes; os 42 caminhos do manifesto existem. A pasta contém 49 PNGs, dos quais 7 não têm referência atual e permanecem fora do catálogo. As três bases disponíveis são genéricas para as nove espécies; há uma perspectiva ¾ e poucas variantes. |
| Máscaras e recoloração | **Consolidadas tecnicamente em P3-MINIATURE-01** | Mantidas as 15 máscaras registradas, cores por slot, máscaras alfa de recoloração/oclusão e camadas ancoradas. A ordem visual e a exportação raster usam o mesmo modelo de composição do DOM. Não foram criadas máscaras ou artes para componentes pendentes. |
| Estúdio `/dev/estudio-assets` | **Consolidado tecnicamente; continua ferramenta de desenvolvimento** | A rota usa `isDevMode`. Importação de fonte limitada a 16 MB e 4096 × 4096/16 MP; camadas e máscaras exigem alfa/transparência e canvas 1024 × 1024. Compatibilidade, âncoras e problemas da composição aparecem na bancada. A ferramenta exporta rascunhos; os PNGs e registros finais entram no catálogo estático após revisão, sem mudança manual no compositor. |
| Protótipos faciais F5C | **Implementados e validados como protótipo** | Comparação PNG/SVG, máscaras e exportação têm evidência Chromium. Não estão no catálogo público, não persistem no personagem e a documentação registra rejeição artística do SVG. |
| Homologação artística F05-J / arte F5D | **Parcialmente implementada** | A variedade artística continua pendente. A F5D documenta arquivos de produção ainda ausentes; a F5C não substitui arte aprovada. A transferência de F05-J ao pós-MVP não aprova bases ou composições. |

### Regras D&D e catálogos

O manifesto atual carrega 15 catálogos locais e 872 registros: 9 espécies, 12 classes, 12 subclasses, 4 antecedentes, 17 talentos, 18 perícias, 19 idiomas, 38 armas, 12 armaduras, 1 escudo, 39 ferramentas, 104 itens de equipamento, 339 magias, 235 monstros e 13 tipos de dano. `CatalogDataService` valida formato, caminho, contagem, IDs duplicados e relações. A suíte atual aprovou as specs desses contratos. Isso valida estrutura e referências, não a transcrição mecânica linha a linha do SRD.

Todos os 872 registros têm marcador genérico `execution: pending`. Adaptadores explícitos executam recortes sem alterar esse indicador global; não se deve inferir cobertura só pela presença de um registro ou pelo marcador.

| Domínio | Estado | Cobertura real |
|---|---|---|
| Carregamento estrutural dos 15 catálogos | **Concluído e validado** | Contagens e referências são verificadas em runtime e em specs. |
| Espécies e classes | **Parcialmente implementadas** | Selecionáveis no criador; traços e efeitos não são interpretados genericamente. |
| Antecedentes e equipamento inicial | **Concluídos e validados no recorte atual** | Os 4 antecedentes e os pacotes das 12 classes têm specs de concessão/referência; loja, inventário e economia também estão conectados à ficha. |
| Talentos, subclasses e características de classe | **Parcialmente implementados** | `class-features.ts` classifica 53 características dos níveis 1–2; recursos podem ser persistidos sem efeito executável. Action Surge e Cunning Action têm consumidores limitados; várias características permanecem indisponíveis. |
| Perícias e testes | **Concluídos e validados no motor coberto** | As 18 perícias mapeiam para o engine; há testes de atributo/perícia/salvaguarda com proficiência e condições suportadas. |
| Idiomas | **Parcialmente implementados** | Registros e escolhas persistem; não há consumidor geral em diálogos/interações. |
| Magias | **Parcialmente implementadas** | Seleção e espaços são integrados; combate executa 5 de 339 magias: Fire Bolt, Sacred Flame, Cure Wounds, Healing Word e Hunter’s Mark. |
| Armas, armaduras, ferramentas e equipamento | **Parcialmente implementados** | Pacotes, inventário, compra, moeda, peso e projeção de CA funcionam em recortes; efeitos genéricos, crafting e munição individual não. |
| Criaturas | **Parcialmente implementadas** | Combate tem perfis para Goblin Minion, Skeleton e Zombie: 3 de 235. Os outros 232 registros não são executáveis no combate atual. |
| Motor D&D como sistema completo | **Parcialmente implementado** | Existem motores puros testados de rolagem, atributos, testes, proficiências, condições, PV/CA, descanso, combate e progressão; cada um tem limites documentados. A cobertura não equivale ao SRD completo. |
| Rolagem livre e histórico de dados | **Concluídos e validados no escopo declarado** | Expressões, sete dados, modalidades livres, histórico local e mesa 3D são integrados. A mesa não transforma resultados naturais de testes comuns em sucesso/falha automaticamente. |

### Aventura, campanhas, Homebrew, RPG Solo e universo

| Funcionalidade | Estado | Evidência e limite |
|---|---|---|
| Aventura jogável “O Eco Sem Nome” | **Concluída e validada no recorte F16-A** | Uma aventura fixa tem três capítulos, sete objetivos e duas cenas estáticas; movimento, exploração, diálogos, investigação, combate, recompensas e finais estão conectados. Playthroughs e specs anteriores cobriram vitória/derrota. |
| Tabuleiro, runtime e combate | **Parcialmente implementados como plataforma** | Os motores estão integrados ao tabuleiro para a aventura fixa. Grade, movimento, objetos, NPCs, combate e eventos não são editores/regras genéricos. |
| Save/resume da campanha fixa | **Concluído e validado no recorte F18-A** | Save v1 por conta/personagem guarda runtimes/exploração por cena, hipóteses, combate e ledgers; reload e isolamento foram exercitados. Schema exige `HOLLOW_BELL_ADVENTURE`, cenas estáticas e criatura permitida. |
| Criar/editar campanhas e mapas arbitrários | **Não implementado** | Não há editor de campanhas, mapas ou narrativas. Conteúdo de cenas/diálogos é estático em TypeScript. |
| Homebrew e efeitos declarativos | **Não implementados** | Não há editor geral de pacotes/registros nem DSL/interpretador Homebrew. O Estúdio de Assets trata imagens e não é um editor Homebrew. |
| Motor genérico de RPG Solo/oráculos/mestre virtual | **Não implementado** | Uma aventura narrativa single-player existe, mas não há oráculo local configurável, tabelas de incerteza, mestre virtual, relógios genéricos ou assistente de regras. Não há IA externa. |
| Identidade visual/narrativa Amandoka Magicka | **Parcialmente implementada** | Marca, apresentação e conteúdo autoral de “O Eco Sem Nome” existem. Não há ruleset/pacote mecânico próprio, cânone estruturado ou integração ampla de espécies/classes/regras autorais. Decisões de cânone continuam reservadas à Criadora. |

## 3. Interface, tradução, responsividade e codificação

- **Responsividade:** P2-SHEET-01 percorreu a ficha completa do Mago em 320, 390, 768, 1024 e 1440 px; o E2E de Guerreiro passou em 1440 px. Não foi observada rolagem horizontal, sobreposição entre os nove painéis ou controles, nem falhas Axe WCAG 2/2.1 A/AA nos cinco viewports. Isso não cobre cada classe em cada largura.
- **Acessibilidade:** Axe passou sem violações nos estados incluídos da home, conta, criador, revisão e biblioteca; as suítes E2E relevantes concluíram. Isso não é certificação WCAG integral nem auditoria de cada estado/foco.
- **E2E do criador:** o helper usa `aria-current="step"` para identificar a etapa ativa; `test:e2e:creator` comprovou nove etapas, rascunho/retomada, conclusão, edição e round-trip JSON pela interface. Os seletores de equipamento e magia também foram alinhados aos controles atuais.
- **Localização:** os catálogos aceitam `pt-BR` e `en-US` e o criador/ficha localizam registros. Não há seletor global nem localização integral da interface; o produto é predominantemente pt-BR, e textos fonte SRD continuam em inglês quando não há tradução aprovada.
- **Texto de produto desatualizado:** `/legado` afirma que campanhas e tabuleiro ainda não estão disponíveis e chama personagens/campanhas de futuros, embora exista criador e uma campanha/tabuleiro jogável. É uma vitrine de produto cuja disponibilidade precisa corresponder ao recorte real.
- **Codificação:** a varredura estrita encontrou zero arquivos de texto inválidos em UTF-8. Encontrou caracteres de substituição/mojibake em 8 arquivos rastreados: `MEMORY.md`, `docs/DESIGN.md`, `docs/PROFILE.md`, `src/app/features/profile/profile-page.css`, `src/app/features/adventure/adventure-board-page.ts`, `src/engine/adventure/runtime.ts`, `tools/capture-f5a-current-catalog.cjs` e `tools/f00-responsive-e2e.cjs`. As ocorrências afetam documentação/CSS e mensagens de erro visíveis (`invÃ¡lido`, `interaÃ§Ã£o`), além de texto de diagnóstico. Este roadmap não as corrige.

## 4. Débitos e discrepâncias documentais

1. **Resolvido em V02-01 (14/12/2026):** `docs/SRD_CATALOGS.md` foi alinhado a 104 itens de equipamento e 872 registros; a baseline canônica está em [`V02_COMPATIBILITY_BASELINE.md`](V02_COMPATIBILITY_BASELINE.md).
2. `docs/MINIATURE_ART_DIAGNOSIS.md` reporta 27 caminhos e 34 PNGs como estado atual; o catálogo presente lista 42 caminhos existentes e a pasta contém 49 PNGs. A diferença corresponde aos novos arquivos de máscaras e requer atualização do diagnóstico, mantendo claro quais artes continuam pendentes.
3. O `execution: pending` presente em todos os registros não descreve as allowlists específicas que executam classes, magias ou criaturas. A matriz de conformidade deve continuar por efeito/consumidor.
4. IDs de catálogo não têm namespace de pacote, e personagem guarda somente `catalogSnapshot` global. Não há resolvedor de pacotes ou pinning reproduzível.
5. Save de campanha está acoplado à aventura/cenas atuais. Não há migração transacional multi-agregado/journal.
6. **Resolvido em P1-CREATOR-01:** o helper Playwright identifica a etapa por `aria-current="step"`; a jornada representativa completa e o round-trip pela biblioteca passaram.
7. Build Pages excede em 2 kB o orçamento CSS configurado para `character-creator-page.css` (22 kB vs 20 kB). Não há script `lint` no `package.json`; o build e os testes fornecem as verificações automáticas existentes.
8. Métricas antigas de carregamento da home existem após otimização de imagens, mas não há medição atual de FPS/GPU, rede móvel real, uso prolongado de memória ou desempenho do compositor durante aventura.

## 5. Dependências e ordem recomendada

A sequência atende à prioridade definida pela Criadora. A fundação de pacotes é inserida antes de Homebrew porque editores seguros e conteúdo versionado dependem dela; isso não desloca a consolidação inicial de personagem, ficha e miniaturas.

| Fase | Ordem | Dependências | Objetivo |
|---|---:|---|---|
| P1 — Consolidar o criador | 1 | Catálogos atuais, `CharacterService`, conta local | Confirmar jornada completa, conclusão, retorno, edição e transferência no fluxo real. |
| P2 — Consolidar a ficha | 2 | P1; projeções atuais do engine | Tratar a ficha como vista canônica dos dados derivados/ações disponíveis e assegurar persistência/reload. |
| P3 — Consolidar miniaturas | 3 | P1/P2; catálogo, compositor e imagens aprovadas quando houver | Fechar contratos técnicos, fallbacks e revisão de assets sem considerar protótipo como aprovação. |
| P4 — Fundação de conteúdo/pacotes | 4 | P1–P3; inventário de IDs e consumidores | Versionar identidade, compatibilidade, validação, dependências e pinning mantendo paridade SRD/legado. |
| P5 — Homebrew | 5 | P4; capabilities do engine explicitadas | Editar dados e efeitos por schema/DSL fechada; integrar somente operações suportadas. |
| P6 — Campanhas autoráveis | 6 | P4/P5 e runtime/save existentes | Criar mapas, cenas, objetivos, diálogos e encontros sem quebrar save da aventura fixa. |
| P7 — Motor de RPG Solo | 7 | P6; decisão da Criadora sobre oráculo/incerteza | Acrescentar oráculos locais determinísticos, relógios e ferramentas com controle explícito do jogador. |
| P8 — Universo Amandoka Magicka | 8 | P4–P7; decisões de cânone/regras/conteúdo da Criadora | Integrar pacote e aventura autorais aprovados sem fundir o ruleset ao SRD. |
| P9 — Consolidação de release | 9 | P1–P8 conforme escopo aceito | Compatibilidade, migrações, acessibilidade, documentação, build e aprovação de publicação. |

### Critérios objetivos de conclusão por fase

#### P1 — Criador

- Chromium cria um personagem usando os controles visíveis e catálogos carregados nas nove etapas, sem fixture, chamada direta de serviço ou manipulação do storage.
- Validações de campos/escolhas obrigatórias apontam a etapa correta; conclusão válida produz estado `complete`, uma única concessão de equipamento e ficha acessível.
- Salvar, recarregar, retomar e editar preservam escolhas, recursos, inventário e JSON; dois perfis locais permanecem isolados.
- Exportar e importar pela biblioteca geram round-trip comparável do registro, com ID/horários conforme contrato.
- Matriz cobre personagens conjuradores e não conjuradores, as 12 classes do catálogo e viewports 320, 390, 768, 1024 e 1440 px; sem overflow/erros, e Axe sem violações nos estados incluídos.
- E2E usa estado semântico estável (`aria-current`, títulos ou contratos explícitos), não texto incidental do resumo visual.

#### P2 — Ficha

- Derivados de ficha vêm somente de `character-sheet.ts` e engines existentes; fórmulas não são duplicadas no Angular.
- Testes e E2E com personagem P1 cobrem ações expostas (teste, PV/dano/cura, equipamento/economia e recursos suportados), persistência/reload e bloqueio de ações indisponíveis.
- Pendências de regras exibem motivo e destino de edição; personagem de outra conta/rascunho não ganha acesso indevido.
- Desktop e mobile não têm overflow, controles são nomeados/usáveis por teclado e Axe não acusa violações nos estados verificados.

#### P3 — Miniaturas

- Catálogo valida IDs, compatibilidade, caminhos e máscaras; todos os caminhos marcados disponíveis existem e assets pendentes não são apresentados como prontos.
- Aparência grava/reabre/importa/exporta e renderiza igual em criador, ficha, biblioteca e token; ausência de imagem não quebra a mecânica.
- Testes de composição, âncoras, transparência, máscaras e cores cobrem cada base/asset efetivamente suportado.
- Aprovação/rejeição artística da Criadora é registrada separadamente da validação técnica; somente arte aprovada é tratada como aceita/publicável.

#### P4 — Pacotes

- Schema documenta `id`, `version`, `schemaVersion`, origem/licença, compatibilidade, arquivos, dependências e conflitos, sem código executável.
- Validador rejeita caminhos inseguros, limites, IDs/referências duplicados, ciclos e incompatibilidade sem alterar o conjunto anterior.
- O pacote SRD local reproduz as 15 categorias, 872 registros atuais e paridade de seleção/resultados nos fluxos P1/P2 e na aventura salva.
- Saves novos registram pins; dados legados abrem sem regravação em massa e incompatíveis permanecem exportáveis/inspecionáveis.
- Migrações testam falhas/quota/interrupção e preservam bytes sem duplicar eventos ou recompensas.

#### P5 — Homebrew

- CRUD local de pacote/registros tem validação tipada e round-trip de importação/exportação; pacote SRD base não é editado pelo usuário.
- DSL é fechada, limitada e não aceita JavaScript, `eval`, chamadas, loops ou I/O.
- Efeito válido altera resultado real através de motor existente, registra fonte e persiste/recarrega uma vez; capacidade sem consumidor é rejeitada.
- Fixtures maliciosas, limites, determinismo e prévia sem gravação no personagem têm cobertura automatizada.

#### P6 — Campanhas

- Editor gera conteúdo de mapa/cena/objetos/diálogos/objetivos referenciado por IDs estáveis e schema validado.
- Prévia executa caminhos alcançáveis; movimento, referências, encontros e finais são aceitos pelo runtime atual.
- Aventura atual é migrada/compatível; save antigo abre ou é preservado com mensagem recuperável.
- Campanha criada localmente pode ser salva, retomada após reload e exportada/importada sem duplicar recompensas.

#### P7 — RPG Solo

- Política de oráculo e incerteza é aprovada antes de conteúdo editorial definitivo.
- RNG é injetável; entrada/seed reproduz resultado e histórico fica local.
- Relógios, pressão e sugestões não alteram campanha sem comando confirmado.
- Checkpoint/reload, substituição manual do resultado, interrupção/erro e ausência de softlock são cobertos por testes e percurso de campanha longa.

#### P8 — Universo autoral

- Cânone, termos, regras e licença são registrados pela Criadora antes de marcar conteúdo definitivo.
- Ruleset/pacote autoral é independente do SRD e carrega sem sobrescrever IDs/efeitos SRD.
- Opções de personagem e uma aventura autoral percorrem criação, regra, campanha, save/resume e final.
- Conteúdo/arte sujeito à aprovação recebe aceite explícito; protótipos antigos não são promovidos por inferência.

#### P9 — Release

- Matriz de compatibilidade de app/engine/schema/pacote está documentada; suíte, build Pages e E2E das jornadas aprovadas passam.
- Auditoria final confirma isolamento, recuperação, importação/exportação, acessibilidade, limites publicados e dados legados.
- Publicação só ocorre após validação final e aprovação exigida para as mudanças visuais/editoriais.

## 6. Estado registrado ao concluir V02-09

**Registro histórico:** V02-01 a V02-09 — baseline, schema, IDs/aliases, validação, resolução, pacote/adaptador SRD, conjunto ativo, vínculos e recuperação — foram concluídas localmente em 14/12/2026. Veja [`V02_COMPATIBILITY_BASELINE.md`](V02_COMPATIBILITY_BASELINE.md), [`V02_PACKAGE_SCHEMA.md`](V02_PACKAGE_SCHEMA.md), [`V02_ID_MIGRATION.md`](V02_ID_MIGRATION.md), [`V02_PACKAGE_VALIDATION.md`](V02_PACKAGE_VALIDATION.md), [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md), [`V02_SRD_PACKAGE.md`](V02_SRD_PACKAGE.md), [`V02_ACTIVE_CONTENT_SET.md`](V02_ACTIVE_CONTENT_SET.md), [`V02_CONTENT_BINDINGS.md`](V02_CONTENT_BINDINGS.md) e [`V02_MIGRATIONS_RECOVERY.md`](V02_MIGRATIONS_RECOVERY.md). O mapa qualificado dos 872 registros SRD está em [`V02_LEGACY_ID_MAP.json`](V02_LEGACY_ID_MAP.json). A tarefa seguinte naquele momento era V02-10, concluída na seção 17.

**Cobertura posterior de P1:** ampliar a matriz para as 12 classes e para combinações representativas de conjuradores/não conjuradores nas larguras previstas (320, 390, 768, 1024 e 1440 px). O fluxo representativo de Mago e Guerreiro passou; essa matriz ampliada continua pendente e não invalida os fluxos P1/P2 já demonstrados.

As lacunas de regras encontradas na ficha permanecem tarefas futuras do motor: Arcane Recovery ainda não tem contrato que selecione espaços e controle seu uso diário; outras magias e efeitos dependentes de alvo permanecem no escopo do tabuleiro e das capacidades existentes.

## 17. Atualização V02-10 — Homologação e preparação da release (14/12/2026)

**V02-10 concluída localmente.** O pacote padrão e a aplicação passaram pelos critérios de compatibilidade, pela suíte completa, pela compilação Pages e pelos fluxos browser cobertos nesta rodada. A versão npm `0.2.0` (`v0.2.0`) está preparada para revisão e autorização final. Nenhum commit, tag, push ou publicação foi feito.

### Resultado individual da homologação

| Critério | Resultado |
|---|---|
| Catálogos SRD 5.2.1 | **Aprovado estruturalmente:** 15 categorias e 872 registros, contagens, IDs únicos, relações fechadas, estado genérico `pending` e fingerprints SHA-256 canônicos por categoria conferidos pela baseline. A projeção nativa preserva conteúdo, IDs e 12 relações. Isso não equivale a uma auditoria normativa linha a linha contra o SRD. |
| Integridade, aliases e dependências | **Aprovado:** schema/validador verificam envelope e limites; mapa cobre 872 aliases e 12 relações; resolução de versões exatas cobre dependências transitivas, ciclos, conflitos, duplicatas e referências. |
| Seleção e ativação | **Aprovado:** SRD `1.0.0` obrigatório e padrão; resolução inválida não é persistida parcialmente; seleção account-scoped sobrevive a reload e tem recuperação preservadora. |
| Vínculos de personagem/campanha | **Aprovado:** sidecars versionados guardam pacote/regra/referência exatos; exportação complementar mantém JSON legado; vínculos ausentes ou incompatíveis preservam pins e recebem diagnóstico. |
| Personagens e saves v1 | **Aprovado:** `CharacterRecord`, `catalogSnapshot`, transferência JSON e `AdventureCampaignSaveV1` permanecem v1; pins de legado são projetados em memória sem escrita durante leitura. |
| Migrações, recuperação e isolamento | **Aprovado nos fluxos implementados:** cobertura inclui prévia, validação anterior à escrita, journal multi-chave, interrupção, retomada, rollback e conflito concorrente/account-scoped. Migração legada de personagem é opt-in; operação multi-contexto exige Web Locks. |
| Homebrew mecânico | **Bloqueado conforme escopo:** registros declarativos não têm intérprete ativo; pacote/vínculos reportam `mechanicallyExecutable: false`, e a projeção SRD usa `effects: []`. Nenhuma execução Homebrew foi antecipada. |

### Suíte, build e validação no navegador

- `npm.cmd test -- --watch=false`: **98 arquivos / 889 testes aprovados**, igual à baseline inicial solicitada.
- `npm.cmd run build:pages`: **aprovado**, compilação de produção Pages concluída; chunks iniciais de 436,19 kB JS e 114,77 kB CSS, sem avisos de compilação.
- `npm.cmd run test:e2e:creator`: **aprovado**; fluxos de conta/criação/revisão/biblioteca, teclado, acessibilidade Axe e round-trip JSON.
- `npm.cmd run test:e2e:sheet`: **aprovado**; viewport 320/390/768/1024/1440/1920, 10 painéis, overflow, teclado/foco, persistência, descanso/recursos/equipamento/inventário e importação/exportação JSON.
- `npm.cmd run test:e2e:f00` (matriz habilitada para 1024 e 390 px): **aprovado após estabilizar o combate determinístico do harness**; criação/edição/reabertura, exploração, investigação, combate por teclado, save/reload, recompensa, acessibilidade Axe e `prefers-reduced-motion`; editor F05-J em 1024/390, round-trip JSON e exportação PNG com/sem moldura. As capturas ficam em `artifacts/` ignorado pelo Git.
- Sem erros de execução nos estados percorridos; Axe encontrou zero violações nos pontos auditados e as verificações de viewport não encontraram overflow nos fluxos cobertos. Não é uma auditoria manual integral de todas as rotas e combinações visuais.

O ensaio encontrou e corrigiu duas regressões dentro do escopo: laço de detecção de mudanças no quadro devido a identidade transitória de aparência de miniatura, e falta de nome acessível no contêiner da marca da home. Nenhuma arte ou asset oficial foi modificado. A sequência de combate E2E passou a fixar rolagens do jogador/adversário por etapa para remover flakiness sem mudar as regras de produção.

### Release, limitações e continuidade

O changelog e as [notas de lançamento v0.2.0](RELEASE_NOTES_v0.2.0.md) foram preparados; a versão do projeto foi atualizada para `0.2.0`; o build Pages local gerou os artefatos em `dist/`. A homologação confirma fingerprints contra a baseline e paridade do pacote com os catálogos atuais, mas não certifica editorialmente cada um dos 872 registros contra o texto oficial. Também continuam fora da V0.2: instalação/importação persistente ou UI de pacotes pessoais, execução mecânica Homebrew, migração automática de personagem, alteração do save de campanha v1 e sincronização remota.

**Resultado naquele fechamento:** V0.2 estava tecnicamente apta para publicação quando recebesse a autorização final aplicável; nenhuma publicação foi realizada. Naquele momento, a próxima tarefa oficial era **V03-01 — Levantar fricções na jornada padrão**, ainda não iniciada. A conclusão posterior está registrada na seção 18.

## 7. Validações executadas nesta auditoria

| Verificação | Resultado |
|---|---|
| `git status --short --branch` antes da auditoria | Limpo; `main` igual a `origin/main`, `2820af6`. |
| `npm.cmd test -- --watch=false` | **Passou:** 82 arquivos, 756 testes. |
| `npm.cmd run build:pages -- --output-path=dist/post-mvp-audit` | **Passou:** build Pages concluído; warning CSS 22 kB / orçamento 20 kB em `character-creator-page.css`. A saída foi isolada em `dist/post-mvp-audit`. |
| `npm.cmd run test:e2e:f00` | **Falhou no harness a 320 px:** ver diagnóstico de seletor/resumo na seção 3; não validou a jornada completa. |
| `node tools/f00-responsive-e2e.cjs --edit-matrix` | **Falhou no mesmo helper desatualizado** antes de concluir edição. |
| `node tools/f00-responsive-e2e.cjs --account-matrix` | **Passou** em 1024 e 390 px: guarda, sessão, troca de conta, recuperação e storage indisponível. |
| `creator-workspace-validation.cjs` | **Passou** navegação visual pelas nove etapas em cinco viewports; sem overflow nem erro de página. As novas capturas foram para pasta isolada de auditoria. |
| `creator-flow-validation.cjs` | **Passou no recorte:** gravação/retomada de rascunho, identidade, equipamento (10 itens), seleção de magia e estúdio de normalização; zero erros de página. Não concluiu personagem válido nem round-trip JSON da biblioteca. |
| `node --check` | **Passou** para `f00-responsive-e2e.cjs`, `creator-flow-validation.cjs`, `creator-workspace-validation.cjs` e `capture-f5c-prototypes.cjs`. |
| UTF-8 estrito dos arquivos de texto rastreados | Zero arquivos inválidos; ocorrências de U+FFFD/mojibake listadas na seção 3. |
| `git diff --check` | **Passou nos arquivos rastreados.** O novo documento também foi verificado quanto a espaços finais; nenhum encontrado. |

### Atualização P1-CREATOR-01 — 13/12/2026

| Verificação | Resultado |
|---|---|
| `npm.cmd test -- --watch=false` | **Passou:** 82 arquivos, 756 testes. |
| `npm.cmd run test:e2e:creator` | **Passou:** jornada Mago nas nove etapas; rascunho com avisos salvo, retomado após reload, concluído, editado, exportado e importado pela biblioteca. Dados essenciais comparados; novo ID, status completo, espécie humana, 10 itens e 16 seleções mágicas preservados. Axe sem violações nos estados incluídos. |
| `npm.cmd run test:e2e:f00` | **Passou:** fluxos existentes nas larguras 320, 390, 768, 1024 e 1440 px, além da edição de aparência nos viewports cobertos. |
| `npm.cmd run build` e `npm.cmd run build:pages` | **Passaram.** Mantém-se o warning CSS conhecido: `character-creator-page.css` 22,05 kB ante orçamento de 20 kB. |
| `node --check tools/f00-responsive-e2e.cjs` | **Passou.** |
| `git diff --check` | **Passou** nos arquivos rastreados e no roadmap atualizado; sem erros de whitespace. |

### Atualização P2-SHEET-01 — 13/12/2026

**Resultado:** a ficha foi consolidada como interface de consulta e uso do personagem nos limites dos engines atuais. Os nove painéis estabelecidos foram preservados. Projeções de atributos, proficiências, CA, PV, ataques, recursos, magias e equipamentos vêm de `character-sheet.ts` e serviços/motores existentes, sem fórmulas mecânicas duplicadas no componente.

**Funcionalidades e ações comprovadas no navegador:**

- O Mago criado na P1 abriu ficha completa; um rascunho foi reaberto pelo fluxo de edição, sem receber estado de jogo fictício.
- Testes de atributo, perícia, resistência, iniciativa, ataque e dano foram disparados pela interface; o motor aplicou os modificadores e efeitos de condição suportados.
- Aplicar dano, cura e PV temporários; consumir espaço de magia e recurso; registrar tempo de jogo; realizar descanso longo; comprar/registrar item, equipar/desequipar, consumir inventário e creditar/debitar moedas persistiram após recarregar a página.
- Exportação e reimportação pela biblioteca preservaram PV, progresso de descanso, recursos, inventário, equipamento e moedas. O fluxo de Guerreiro também consumiu Second Wind no combate; a ficha reaberta manteve o uso e Action Surge após alcançar o nível 2.
- Descrições de magia e características são consultadas nos catálogos existentes. Miniatura usa o compositor compartilhado e fundos disponíveis; artes faciais não foram exigidas.
- Uma correção explícita no estado fechado de `<details>` impediu controles de inventário/magias ocultos de ocuparem espaço ou se sobreporem em telas estreitas. CSS interativo foi separado da folha principal do overview para manter o componente dentro do orçamento configurado.

**Limites registrados, sem simulação:** durante uma aventura ativa, ações de personagem continuam no tabuleiro, que mantém a fonte de verdade do runtime. A ficha informa que testes de ataque não resolvem acerto, alvo, alcance nem aplicam dano a uma criatura; efeitos dependentes desses dados devem ser concluídos no tabuleiro. Aplicar condições também permanece no tabuleiro. Arcane Recovery é exibida como indisponível porque falta o contrato mecânico de escolha de espaços e limite diário; outras magias/características só são executáveis quando há consumidor existente. Textos de catálogo sem fonte localizada permanecem no idioma de origem.

**Capturas Chromium:**

- [`artifacts/p2-sheet-p2-sheet-draft.png`](../artifacts/p2-sheet-p2-sheet-draft.png) — ficha de rascunho e retorno à edição.
- [`artifacts/p2-sheet-p2-sheet-320.png`](../artifacts/p2-sheet-p2-sheet-320.png), [`artifacts/p2-sheet-p2-sheet-390.png`](../artifacts/p2-sheet-p2-sheet-390.png), [`artifacts/p2-sheet-p2-sheet-768.png`](../artifacts/p2-sheet-p2-sheet-768.png), [`artifacts/p2-sheet-p2-sheet-1024.png`](../artifacts/p2-sheet-p2-sheet-1024.png), [`artifacts/p2-sheet-p2-sheet-1440.png`](../artifacts/p2-sheet-p2-sheet-1440.png).
- Todas as larguras tiveram largura do documento/body igual à viewport, nove painéis, nenhuma sobreposição de painel ou controles e zero violações Axe WCAG 2/2.1 A/AA. O E2E encerrou sem erros de página, console ou requisições.

| Verificação | Resultado |
|---|---|
| `npm.cmd test -- --watch=false` | **Passou:** 82 arquivos, 764 testes. |
| `npm.cmd run test:e2e:sheet` | **Passou:** jornada real P1 do Mago, rascunho, 5 larguras, ações, persistência por reload e round-trip JSON pela biblioteca. |
| E2E de combate `combat-fighter` (`node tools/f00-responsive-e2e.cjs --combat-matrix`) | **Passou:** Guerreiro, uso de Second Wind, save/resume do combate e conferência de Second Wind e Action Surge na ficha reaberta. |
| `npm.cmd run build` e `npm.cmd run build:pages` | **Passaram.** Persiste o warning conhecido de `character-creator-page.css` (22,05 kB / limite 20 kB); a folha de overview da ficha não gera mais warning de orçamento. Nenhuma publicação foi feita. |
| Capturas, Axe e diagnóstico de navegador | **Passaram** nas cinco larguras acima; zero overflow, sobreposições ou erros reportados. |

### Atualização P3-MINIATURE-01 — 13/12/2026

**Resultado:** consolidação técnica concluída sem alterar bases corporais ou introduzir arte nova. O catálogo continua sendo a fonte de compatibilidade e composição; não há ramificações por asset no compositor.

**Funcionalidades consolidadas e problemas corrigidos:**

- O editor agora lista somente componentes com arte disponível, compatíveis com espécie/base e com encaixe ou âncora real. Categorias sem alternativas exibem estado vazio com o motivo; não mostram opções desabilitadas que não poderiam produzir resultado.
- Referências salvas ausentes, antigas, pendentes, incompatíveis ou com slots de cor não suportados não são removidas silenciosamente. Permanecem no JSON/personagem e aparecem como avisos de composição para recuperação quando o catálogo voltar a suportá-las.
- A troca de base preserva camadas incompatíveis como referências recuperáveis; somente uma escolha explícita de substituição troca a base. Compatibilidade considera disponibilidade, espécie, tipo de corpo, dependências, conflitos, âncoras e ajustes do Estúdio.
- A exportação PNG foi ligada ao compositor comum: mesma ordem de camadas, escala, centro de rotação, opacidade, cores e máscaras alfa. O PNG usa tela transparente 1024 × 1024 com opção de moldura decorativa, sem mudar a apresentação DOM de ficha, biblioteca, editor, criador, Estúdio ou token.
- O Estúdio limita a fonte importada a 16 MB/4096 × 4096/16 MP, exige transparência real no PNG exportado, valida máscaras 1024 × 1024 e apresenta os problemas de compatibilidade/ancoragem da composição. O cache de imagens recoloridas foi limitado a 32 entradas; imports e recolorações continuam compartilhando o processador de imagem.

**Estado real das artes:** 22 registros de componente, 9 disponíveis e 13 pendentes; 42 caminhos declarados no manifesto e 42 existentes. A pasta tem 49 PNGs, com 7 arquivos antigos sem referência no catálogo; eles não são opções disponíveis. As três bases disponíveis continuam genéricas para as nove espécies. Nenhuma base foi alterada e nenhuma arte nova foi criada, aprovada ou promovida. F05-J e F5D continuam aguardando decisão/produção artística; estudos F5C rejeitados seguem fora do catálogo.

**Procedimento reproduzível para adicionar uma arte aprovada:**

1. Preparar a arte final em PNG RGBA 1024 × 1024, com fundo transparente, sem deformar a arte para caber em uma base. Para as categorias faciais suportadas, importar a fonte no normalizador do Estúdio, recortar/remover fundo e registrar dois pontos de origem alinhados a âncoras existentes do corpo.
2. Ajustar escala/posição/rotação por âncoras no Estúdio e revisar a camada isolada e a composição completa em cada base declarada. Criar máscaras alfa apenas quando a arte aprovada precisar de recoloração/oclusão; exportar o PNG e as máscaras como rascunhos.
3. Copiar o arquivo aprovado para `public/assets/miniatures/components/...` e registrar no catálogo versionado um ID estável, categoria, ordem, dimensões, caminho, alfa, slots/mascaras, âncoras, `headFits` se necessário, compatibilidade e estado. Incluir cada caminho disponível em `availableImagePaths`. O Estúdio não grava diretamente em `public/`; registros estáticos passam por revisão e não exigem mudança no compositor.
4. Validar o catálogo, arquivos/pixels, compatibilidade por base, composição e round-trip; rodar testes/builds e revisar capturas antes de marcar o registro `available`. Não mudar para disponível antes do aceite artístico aplicável.

**Capturas reais no Chromium:**

- Tokens no tabuleiro com compositor compartilhado: [390 px](../artifacts/p3-miniature-p3-board-token-390.png) e [1024 px](../artifacts/p3-miniature-p3-board-token-1024.png). O E2E confirmou quatro tokens, composição presente, categorias de tamanho válidas, dimensões renderizadas, zero overflow, Axe sem violações e zero erros de navegador.

| Viewport | Editor | Salvamento/reload | Importação do personagem | PNG transparente sem moldura | PNG transparente com moldura |
|---:|---|---|---|---|---|
| 320 px | [editor](../artifacts/p3-miniature-f05j-editor-320.png) | [após reload](../artifacts/p3-miniature-p3-miniature-persisted-320.png) | [round-trip](../artifacts/p3-miniature-p3-miniature-character-import-320.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-no-frame-320.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-framed-320.png) |
| 390 px | [editor](../artifacts/p3-miniature-f05j-editor-390.png) | [após reload](../artifacts/p3-miniature-p3-miniature-persisted-390.png) | [round-trip](../artifacts/p3-miniature-p3-miniature-character-import-390.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-no-frame-390.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-framed-390.png) |
| 768 px | [editor](../artifacts/p3-miniature-f05j-editor-768.png) | [após reload](../artifacts/p3-miniature-p3-miniature-persisted-768.png) | [round-trip](../artifacts/p3-miniature-p3-miniature-character-import-768.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-no-frame-768.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-framed-768.png) |
| 1024 px | [editor](../artifacts/p3-miniature-f05j-editor-1024.png) | [após reload](../artifacts/p3-miniature-p3-miniature-persisted-1024.png) | [round-trip](../artifacts/p3-miniature-p3-miniature-character-import-1024.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-no-frame-1024.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-framed-1024.png) |
| 1440 px | [editor](../artifacts/p3-miniature-f05j-editor-1440.png) | [após reload](../artifacts/p3-miniature-p3-miniature-persisted-1440.png) | [round-trip](../artifacts/p3-miniature-p3-miniature-character-import-1440.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-no-frame-1440.png) | [PNG](../artifacts/p3-miniature-f05j-miniature-framed-1440.png) |

Nos cinco viewports, o E2E confirmou edição/salvamento/reabertura da aparência, comparação JSON exata, exportação/importação JSON do personagem completo, PNG 1024 × 1024 com pixels transparentes e saída distinta quando a moldura está ligada. Não houve overflow horizontal nem violações Axe nos estados inspecionados. A captura usa Chromium com viewports emulados, não dispositivos físicos.

**Pendências:** artísticas — produzir/receber e aprovar as artes faciais F5D e demais componentes pendentes, e registrar aceite das composições F05-J; nenhuma delas bloqueia esta infraestrutura. Técnicas — a importação visual guiada do Estúdio cobre olhos/sobrancelhas/nariz/boca; outras categorias seguem o registro estático descrito acima. Não foi feito perfilamento prolongado de heap/GPU ou em celulares físicos; o cache é limitado, mas uso sustentado de memória e FPS continuam sem medição de campo.

| Verificação | Resultado |
|---|---|
| `npm.cmd test -- --watch=false` | **Passou:** 83 arquivos, 766 testes unitários e de integração. |
| `F00_E2E_P3_PERSIST=true node tools/f00-responsive-e2e.cjs f05j <largura>` | **Passou em 320/390/768/1024/1440 px:** aparência salva e reaberta após reload; JSON da aparência preservado; JSON completo exportado, importado e reaberto; PNGs com/sem moldura. Axe sem violações e sem overflow. |
| Fluxo de token no tabuleiro (`journey`, modo `F00_E2E_P3_BOARD_ONLY`) | **Passou em 390 e 1024 px:** quatro tokens usam `app-miniature-composition`, mantêm categoria mecânica e dimensões válidas; sem overflow, violações Axe ou erros JavaScript/console. |
| `npm.cmd run test:e2e:creator` e `npm.cmd run test:e2e:sheet` | **Passaram:** edição/reload/round-trip do personagem; a ficha passou nos cinco viewports, com Axe e checagens de sobreposição. |
| Jornada ampla da campanha (`journey 390`) | Chegou ao tabuleiro, exploração e vitória; falhou depois, na asserção de progressão que espera `Action Surge` executável na ficha reaberta. Esse roteiro de combate/progressão excede P3 e requer investigação própria; o fluxo isolado do token passou. |
| `npm.cmd run build` e `npm.cmd run build:pages` | **Passaram.** O aviso conhecido de orçamento CSS do `character-creator-page.css` permanece; a folha do editor de miniaturas foi mantida abaixo do limite após reaproveitar o estilo de aviso existente. |
| Erros de navegador no fluxo P3 | **Zero** erros JavaScript/console após a verificação Playwright final. Avisos Angular de tracking foram observados no fluxo amplo do criador; não foram tratados como erros nem atribuídos ao compositor de miniaturas. |
| `node --check tools/f00-responsive-e2e.cjs` e `git diff --check` | **Passaram**; sem erros de sintaxe ou whitespace. |

Nenhum commit, push ou publicação foi realizado. Alterações locais preexistentes foram preservadas.

## 8. Atualização V02-01 — 14/12/2026

- Inventariados os 15 catálogos atuais (872 registros), os contratos de regras e dados, os consumidores de criação/jogo, o isolamento e as formas de persistência/transferência. As categorias estão classificadas conforme leitura, seleção, persistência e execução mecânica atual.
- Criado [`docs/V02_COMPATIBILITY_BASELINE.md`](V02_COMPATIBILITY_BASELINE.md) com matriz Homebrew, dependências por ID/constante, limites do que é meramente descritivo, arquitetura proposta, recuperação de conteúdo referenciado, critérios de aceite e ordem V02-01..10.
- Criado `src/engine/catalog/official-compatibility-baseline.spec.ts`. Sua execução isolada passou (**1 arquivo, 4 testes**) e a suíte completa passou (**84 arquivos, 770 testes**). `npm.cmd run build:pages` também passou; registrou avisos CSS em `character-creator-page.css` (22,05 kB/20 kB) e `character-sheet-overview.css` (27,20 kB/20 kB), ambos já alterados localmente antes desta tarefa e não tocados por V02-01. O teste congela contrato/fingerprints dos registros, mapeamentos/allowlists e versões v1 usadas pelos motores; não substitui as suítes comportamentais existentes nem uma auditoria SRD linha a linha.
- Corrigida a contagem atual de `docs/SRD_CATALOGS.md` (99→104 itens de equipamento; 867→872 registros), mantendo a evidência antiga identificada como histórica.
- Sem alterações de runtime, contratos de personagem/save, engines existentes ou storage. Na conclusão da V02-01, a próxima tarefa era **V02-02 — Especificar schema de pacote**; esta tarefa foi concluída abaixo.

## 9. Atualização V02-02 — 14/12/2026

- Definido o contrato `amandoka-magicka.content-pack` v1 para pacotes `content`, `ruleset` e `universe`, com UUID estável, SemVer do pacote, revisão de registros, regras exatas/API de engine, dependências exatas, conflitos, registros dos 15 catálogos mais categorias descritivas locais `npcs`/`conditions`, referências qualificadas, proveniência/licença, metadados e manifesto opcional de mídia raster.
- Implementados tipos TypeScript inferidos, JSON Schema 2020-12 e validador estrutural a partir de uma única definição em `src/engine/catalog/content-pack-schema.ts`. O artefato `docs/schemas/content-pack-v1.schema.json` é regenerável por `node tools/export-content-pack-schema.cjs` e tem teste de paridade.
- Efeitos têm operações declarativas limitadas para modificadores, proficiências, testes/resistências, dano/cura, recursos/recuperação, condições, requisitos, escolhas, progressão e ações. A versão 1 não declara conteúdo de pacote como executável: não há consumidor genérico nem ativação; operações só produzem dados inertes até implementação futura. Código, scripts, campos desconhecidos e efeitos desconhecidos são recusados.
- Fixtures técnicas válidas/inválidas cobrem pacote mínimo, espécie, antecedente, item, magia, classe/progressão/recurso, dependência, derivação, referências/dependências ausentes, IDs duplicados, operação desconhecida e incompatibilidade de engine/regras. Não entram nos catálogos oficiais.
- `npm.cmd test -- --watch=false --include=src/engine/catalog/content-pack-schema.spec.ts`: **passou, 1 arquivo/8 testes**. `npm.cmd test -- --watch=false --include=src/engine/catalog/**/*.spec.ts`: **passou, 5 arquivos/24 testes**; inclui schema, fixtures, catálogos e baseline oficial. Validação externa AJV 2020: **todas as fixtures válidas passaram**.
- Suíte completa e Build Pages foram tentados e **não compilaram nesta árvore local**: alterações locais de autoria de aventuras/mapas estão em andamento e incluem rota para `map-editor-page` ausente, templates/styles de editores ausentes ou inválidos, erros TypeScript em `authoring-content.ts`, `adventure-authoring.service.ts` e `map-editor-page.ts`, e template inválido em `map-library-page.html`. A suíte também encontra fixtures locais de miniaturas sem a categoria nova `makeup`. Esses arquivos estão fora da V02-02 e foram preservados; não são regressões do schema.
- Sem alterações nos 872 registros, baseline de 15 catálogos, contratos de personagem/save ou serviços de persistência. Sem migração, resolvedor, importação/exportação ou interface.
- Registro do planejamento anterior à V02-03: a próxima tarefa técnica era definir a migração de IDs legados e aliases sem regravar registros. A política de namespace foi concluída na V02-03 e está descrita na seção 10 e em [`V02_ID_MIGRATION.md`](V02_ID_MIGRATION.md).

## 10. Atualização V02-03 — 14/12/2026

- Adotadas as convenções conceituais `srd`, `amandoka` e `homebrew`. `srd` foi registrado com o packageId estável `urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465`; `amandoka` permanece reservado à aplicação sem pacote/ID autoral atribuído. Como o schema V02-02 não tem campo de namespace, todo ID de pacote não cadastrado é pessoal/Homebrew; nome, autoria declarada, tradução e nome de conta não determinam identidade.
- Mapeados os 872 IDs oficiais e 12 relações entre subclasses/classes no arquivo gerado [`V02_LEGACY_ID_MAP.json`](V02_LEGACY_ID_MAP.json). IDs legados não foram reescritos. Quatro pares compartilham sufixo após o prefixo de categoria; por isso o `recordId` qualificado preserva o slug global completo e mantém a unicidade exigida pelo schema v1.
- Implementados resolução exata/contextual de aliases, proteção contra packageId/alias oficial pessoal, resultados explícitos para desconhecido/ambíguo/categoria/pacote incompatível e ciclos. Nomes visíveis não são consultados. A prévia para referências tipadas em personagens e saves é pura e determinística; os valores desconhecidos permanecem disponíveis no plano sem substituição.
- O adaptador de perícias passou a mapear `skills.*` por tabela estável ID→enum/atributo. Nome em inglês ou tradução não seleciona mais o identificador do engine. Classes, allowlists de magias/criaturas, contratos de personagem/save v1 e fingerprints oficiais permanecem os mesmos.
- Especificação completa, mapa de consumidores e política de migração estão em [`V02_ID_MIGRATION.md`](V02_ID_MIGRATION.md). Nenhuma migração foi persistida; catálogo, personagens, saves e alterações locais independentes foram preservados.
- `node tools/export-legacy-id-map.cjs`: **passou**, 872 aliases/12 relações. Specs de catálogo: **passaram**, 6 arquivos/32 testes. Suíte completa: **passou**, 88 arquivos/800 testes. Build Pages, repetido isoladamente: **passou**, com avisos CSS conhecidos em `character-sheet-overview.css` (26,43 kB/20 kB) e `character-creator-page.css` (22,05 kB/20 kB). Uma tentativa paralela teve ENOENT transitório ao copiar `character-stage.webp`; o arquivo existe e a repetição isolada concluiu.
- Ao concluir a V02-03, a próxima tarefa era **V02-04 — Validar pacotes e caminhos locais**; ela foi concluída localmente na seção 11. A próxima tarefa da sequência é V02-05. Não iniciar editores V04 nem os editores de campanha/mapa em andamento.

## 10. Antecipação das ferramentas de autoria — 14/12/2026

Por decisão da Criadora, as interfaces de criação de aventuras e mapas foram antecipadas em paralelo à sequência V02. Esta entrega não altera o contrato `amandoka-magicka.content-pack` v1 nem adiciona tipos de pacote Homebrew incompatíveis.

**Disponível para contas autenticadas neste dispositivo:**

- Navegação compacta para Aventuras e Mapas, rotas protegidas por sessão e links atualizados na página Legado.
- Biblioteca de aventuras com pesquisa, filtro, criação, edição, duplicação, exclusão confirmada, importação e exportação versionadas. O Eco Sem Nome permanece oficial e somente leitura; sua cópia conserva as três cenas, que podem ser editadas como rascunho.
- Editor de aventuras com informações gerais/capa, introdução, cenas reordenáveis, mapas associados, elenco, diálogos, objetivos, pistas, eventos, encontros, transições e condições finais. Alterações válidas são salvas automaticamente e podem ser retomadas.
- Biblioteca de mapas independentes, com pesquisa, duplicação, exclusão confirmada, importação/exportação e indicação de aventuras que usam cada mapa. Mapas referenciados não podem ser apagados.
- Editor visual apoiado no contrato de cena do engine: dimensões de 4 a 50 colunas/linhas, grade até o limite validado de 2.500 células, pintura de terreno/parede/obstáculos, seleção/borracha, entidades, objetos e interações compatíveis, entradas/saídas, áreas descritivas, propriedades, histórico, zoom, deslocamento, imagem de fundo e pré-visualização. A miniatura reutiliza o compositor existente quando há personagem selecionado.
- Registros com IDs estáveis e armazenamento local versionado, segregado pelo nickname normalizado e data de criação da conta. Importar um pacote de aventura também importa cópias dos mapas referenciados e remapeia os IDs e vínculos.

**Limites de execução:** a persistência atual é local ao navegador/dispositivo; ainda não há sincronização remota de contas. Mapas personalizados são reutilizáveis e têm pré-visualização, mas não são conectados como cenas de campanha jogável. Aventuras personalizadas permanecem descritivas e não podem iniciar no runtime/save atuais, que seguem vinculados a O Eco Sem Nome. A interface somente indica jogabilidade para conteúdo validado e compatível com esses motores. Eventos, gatilhos, diálogos ramificados, condições finais e recompensas personalizados não executam regras. A cópia de O Eco também é rascunho; não herda executabilidade.

**Capturas reais do Chromium** (1440 px; versões móveis também foram registradas em 390 px):

- [Biblioteca de aventuras](../artifacts/adventure-map-authoring-20261214/adventure-library-desktop.png)
- [Editor de aventuras](../artifacts/adventure-map-authoring-20261214/adventure-editor-desktop.png)
- [Biblioteca de mapas](../artifacts/adventure-map-authoring-20261214/map-library-desktop.png)
- [Editor visual de mapas](../artifacts/adventure-map-authoring-20261214/map-editor-desktop.png)

**Validação desta entrega:** `npm.cmd test -- --watch=false` passou com 87 arquivos e 792 testes. `npm.cmd run build` e `npm.cmd run build:pages` passaram. Persistem avisos de orçamento CSS nas folhas de personagem já modificadas localmente: `character-creator-page.css` (22,05 kB/20 kB) e `character-sheet-overview.css` (26,43 kB/20 kB). `node tools/authoring-workspace-e2e.cjs` passou no Chromium: cadastro, duplicação e exclusão confirmada da cópia oficial, criação/edição/reordenação, pintura e posicionamento no mapa, desfazer/refazer, associação protegida contra exclusão, salvamento/reabertura, exportação/importação dos dois formatos com IDs independentes e verificações de largura em 390, 768 e 1440 px; zero erros de página/console/requisições não canceladas. As capturas mostram a pré-visualização, não uma sessão de jogo. Não foi validada a importação de arquivo de imagem nesta jornada automatizada.

**Próximas tarefas:** generalizar o runtime e o save para campanhas customizadas; implementar consumidores mecânicos seguros para eventos, escolhas de diálogo, transições e condições; ligar cenas personalizadas ao tabuleiro sem quebrar as versões atuais; validar em navegador o fluxo de imagem de capa/fundo e a composição de miniaturas; depois definir uma integração compatível entre autoria local e os pacotes Homebrew da V02. Nenhum conteúdo customizado deve ser marcado como jogável antes de esses contratos e consumidores existirem.

Nenhum commit, push ou publicação foi feito.

## 11. Atualização V02-04 — 14/12/2026

- Implementada a fachada pura `validateContentPackPipeline`, reutilizando o schema V02-02 e os contratos de identidade/aliases da V02-03. O resultado separa validade estrutural, compatibilidade com regras/API, resolução de dependências/referências e capacidade mecânica; pacote declarado válido não é considerado executável nem instalado.
- A validação contextual detecta identidades pessoais reservadas/duplicadas, referências qualificadas com revisão incorreta, dependências ausentes/incompatíveis/ambíguas, inventários inválidos e ciclos. Diagnósticos têm código estável, severidade, caminho, mensagem e orientação, além de registro/cadeia quando disponíveis. Entrada não é mutada e a ordenação do resultado é determinística.
- Manifestos aceitam apenas caminhos relativos canônicos `assets/<grupo>/<nome>.png|webp`, nos grupos `covers`, `illustrations`, `icons`, `thumbnails`, `creatures`, `maps` e `other`. Codificações, traversal, caminhos absolutos, protocolos, extensões ativas e raízes oficiais são recusados. Não há leitura de filesystem, extração, upload ou carregamento de mídia no navegador.
- Atualizado o JSON Schema derivado do contrato TypeScript e criada a especificação [`V02_PACKAGE_VALIDATION.md`](V02_PACKAGE_VALIDATION.md), incluindo pipeline, diagnósticos, política de caminhos, limites e capacidades indisponíveis. Fixtures continuam técnicas e fora dos catálogos oficiais.
- Preservados os 872 registros/fingerprints oficiais, os 15 catálogos, os contratos v1 de personagem/save, aliases V02-03, autoria de aventuras/mapas e trabalhos locais de miniaturas/identidade visual. Nenhuma migração persistida, instalação, ativação, commit, push ou publicação foi feita.
- Validações: testes direcionados de schema/validação **2 arquivos, 18 testes passaram**; catálogo V02 **7 arquivos, 42 testes passaram**, incluindo baseline oficial; suíte completa **89 arquivos, 811 testes passaram**; `npm.cmd run build:pages` **passou isoladamente**. Permanecem avisos de orçamento CSS preexistentes em `character-creator-page.css` (22,05 kB/20 kB) e `character-sheet-overview.css` (26,43 kB/20 kB). UTF-8 e `git diff --check` foram verificados ao fechar esta entrega.
- A pré-validação não recebe bytes de assets, então não comprova hash/tamanho real; referências a SRD resolvem o alias, mas não satisfazem dependência de pacote oficial até V02-06; todos os efeitos Homebrew seguem sem consumidor mecânico. A próxima tarefa à época era V02-05, concluída na seção 12.

## 12. Atualização V02-05 — 14/12/2026

- Implementado `resolveContentPackSet` como resolver puro e determinístico. Reutiliza a validação estrutural/compatibilidade da V02-02, a validação de referências da V02-04 e o resolver oficial de aliases da V02-03. Não lê storage, instala, persiste, ativa nem executa operações mecânicas.
- O fecho segue dependências exatas SemVer em grafo. Dependências compartilhadas são incluídas uma vez; ciclos, ausências, pacote inválido/incompatível, entradas duplicadas de `(packageId, version)`, versões diferentes requeridas do mesmo pacote, conflitos declarados, namespaces oficiais e destinos/revisões incorretos bloqueiam a prévia. Conflito não aplica override nem escolhe por ordem de entrada.
- O plano congelado informa solicitações, pacotes/release, versões sem conflito, ordem topológica determinística, dependências transitivas, referências qualificadas resolvidas/não resolvidas, conflitos, bloqueios e diagnósticos. Com qualquer erro, `loadOrder` fica vazio; o plano mantém dados/causas para correção, sem estado parcial instalado.
- O contrato v1 continua aceitando somente versão SemVer exata. Não há intervalo/caret/tilde nem escolha automática de versão; isso exigiria alteração versionada do schema. Aliases pessoais são aceitos apenas como contexto de adaptadores legados, não dentro do pacote; collisions com aliases oficiais, duplicatas e ciclos são reportados.
- Limites de resolução: 256 candidatos, 256 solicitações, 16.384 arestas possíveis e 4.096 aliases externos. O sistema SRD padrão continua carregado pelo fluxo existente; não há pacote SRD carregável até V02-06.
- Criado [`V02_PACKAGE_RESOLUTION.md`](V02_PACKAGE_RESOLUTION.md) com algoritmo, contrato do plano, SemVer, conflitos, alias, limites e lacunas. Testes V02-05 cobrem cadeia, múltiplos caminhos, dependências compartilhadas, ciclos diretos/indiretos, ausência/incompatibilidade, conflitos, homônimos, referências/revisões, aliases, limite, determinismo e não mutação.
- Validações: resolver **1 arquivo/18 testes passou**; specs de catálogo **8 arquivos/60 testes passaram**; baseline oficial isolada **1 arquivo/4 testes passou**. A suíte completa executou **92 arquivos/835 testes**: 834 passaram e 1 falhou em `dice-page.spec.ts`, que espera a classe visual `natural-one`; `src/app/features/dice/dice-page.ts` já estava modificado localmente antes desta tarefa e foi preservado. Build Pages isolado **passou**, com avisos CSS conhecidos em `character-sheet-overview.css` (26,43 kB/20 kB) e `character-creator-page.css` (22,05 kB/20 kB).
- Preservados 872 registros/fingerprints, 15 catálogos, contratos v1 de personagem/save e trabalhos locais de aventuras/mapas, miniaturas e identidade visual. Sem persistência, migração, instalação, publicação, commit ou push.
- Próxima tarefa executável da sequência: **V02-06 — Empacotar os catálogos SRD atuais e implementar o adaptador**. A parte técnica é autônoma; a Criadora define nome/versão editorial final do pacote SRD conforme `docs/ROADMAP.md`.

## 13. Atualização V02-06 — 14/12/2026

- Confirmada a regra pelos dados e documentação existentes: D&D 2024 / SRD 5.2.1; os registros estruturados são filtrados para `srd-2024`. O pacote nativo recebe o ID SRD reservado, nome `D&D — SRD 5.2.1`, versão `1.0.0`, origem `srd`, disponibilidade nativa, ativo por padrão, sem edição direta e com derivação permitida. A atribuição CC BY 4.0 distingue Wizards of the Coast do material de UI/localização próprio do projeto.
- `createSrdContentPack` gera uma projeção determinística dos 15 catálogos sem gravar uma cópia oficial independente. Preserva os 872 IDs, revisões iniciais, campos `mechanics`/`source` e os 12 relacionamentos qualificados. `SrdCatalogAdapter` oferece consultas por endereço e ID legado; `CatalogDataService.loadSrdAdapter()` o expõe sob demanda. Consumidores atuais continuam em suas APIs/contratos v1.
- `resolveContentPackSet` aceita pacotes oficiais por `builtinPackages`, separado do inventário pessoal. Homebrew pode fixar dependência exata SRD `1.0.0`, usar referências qualificadas e derivar registros. Cópia pessoal com ID reservado bloqueia como `package.builtin-collision`; versão ou registro ausente não recebe substituto. Plano continua não executável e não ativa nem persiste conjuntos.
- Para acomodar os dados sem truncamento, o limite do schema v1 passou de 1 para 3 MiB e o limite de strings em JSON genérico de 4.000 para 16.000 caracteres: as fontes somam ~2,07 MiB compactadas e há textos oficiais de até 9.153 caracteres. Descrições de pacote/registro continuam em 4.000; o JSON Schema foi regenerado da fonte TypeScript.
- Validações: testes direcionados **3 arquivos/32 testes passaram**; suíte de catálogo **9 arquivos/66 testes passaram**; baseline **1 arquivo/4 testes passou**; `dice-page.spec.ts` isolado **1 arquivo/16 testes passou**; suíte completa **93 arquivos/841 testes passaram**. Build Pages isolado terminou com **exit 0**; houve um ENOENT transitório na primeira tentativa ao copiar um asset existente e a repetição passou. A compilação final reportou aviso de orçamento CSS em `character-creator-page.css` (21,14 kB/20 kB). UTF-8 estrito passou nos 16 arquivos desta entrega; `git diff --check` passou, com avisos locais de normalização LF/CRLF.
- A falha histórica `natural-one` registrada na V02-05 não se reproduziu nas verificações atuais. Os arquivos locais de dados, aventuras, mapas, miniaturas, identidade visual e dados foram preservados; não houve alterações de UI, migração, persistência, commit, push ou publicação.
- Próxima tarefa executável da sequência: **V02-07 — Conjunto ativo e seleção persistida**. O SRD segue sendo o caminho padrão e personagens/saves v1 ainda não recebem pins.

## 14. Atualização V02-07 — 14/12/2026

- Implementado `ActiveContentSetService`, com APIs para atualizar disponibilidade em memória, ativar/desativar pins exatos, consultar plano/ordem efetivos e restaurar o padrão. O serviço usa `resolveContentPackSet`, `SrdCatalogAdapter` e o resolver de aliases oficial; as solicitações são ordenadas canonicamente e nenhuma versão é escolhida ou substituída automaticamente.
- O SRD 5.2.1 `1.0.0` é obrigatório, nativo, selecionado e efetivamente ativo por padrão. Pacotes pessoais permanecem separados do inventário builtin. Conflitos e dependências não resolvidos rejeitam a alteração antes da persistência; falha mantém snapshot e bytes anteriores. Desativar SRD ou uma release ainda requerida também é rejeitado.
- A seleção usa envelope LocalStorage v1 e payload `amandoka-magicka.active-content-selection` `formatVersion: 1`, isolado por nickname normalizado + `createdAt`, com pins SemVer exatos. Conta existente sem chave recebe o SRD padrão. Seleção inválida/incompatível permanece intacta; fallback efetivo é SRD-only. `restoreDefault()` arquiva os bytes originais em uma chave de recuperação antes de substituí-los. `readRaw()` foi adicionado à camada local de storage sem mudar os envelopes atuais.
- Pins de pacotes pessoais são preservados se a release estiver indisponível após recarga; a configuração fica bloqueada e o SRD segue ativo. O inventário pessoal ainda é apenas em memória, account-scoped, pois instalação/persistência de pacotes pertence a etapa posterior. Não há alteração em personagem/save v1, catálogo oficial, aliases, engines consumidores ou dados referenciados. `mechanicallyExecutable` continua `false`.
- Documentação técnica: [`V02_ACTIVE_CONTENT_SET.md`](V02_ACTIVE_CONTENT_SET.md). Cobertura criada para default de conta/visitante, dependências transitivas, conflito, ativação/desativação, pins exatos, reidratação, isolamento, payload corrompido/futuro, backup de recuperação, falha de persistência, determinismo e imutabilidade SRD.
- Validações: testes do conjunto ativo/storage **2 arquivos, 18 testes passaram**; catálogos **9 arquivos, 66 testes passaram**; baseline oficial isolada **1 arquivo, 4 testes passaram**. A suíte completa executou **94 arquivos/855 testes: 854 passaram e 1 falhou** em `dice-page.spec.ts:240`; a spec isolada reproduz **16/17**. A asserção espera `is-rolling` em `.result-message`, mas a classe ainda é `result-message is-active` naquele instante. Os arquivos visuais de dados já estavam modificados localmente e não foram alterados por V02-07. O Build Pages isolado em `dist/v02-07-pages-final` passou; UTF-8 estrito passou nos oito arquivos desta entrega e `git diff --check` passou, com avisos apenas de normalização LF/CRLF em arquivos locais preexistentes.
- Próxima tarefa oficial: **V02-08 — Pins em personagem/campanha**, com campos aditivos e round-trip legado preservado; nenhuma migração automática nesta fase.

## 15. Atualização V02-08 — 14/12/2026

- Criado contrato versionado `amandoka-magicka.content-usage-binding` v1 para vincular proprietário estável, regras, pacote/versão exatos, arestas de dependência, referências qualificadas com revisão e IDs legados preservados. O schema e a normalização são centralizados em `src/engine/catalog/content-usage-bindings.ts`.
- Implementado `ContentUsageBindingService` com sidecar agregado versionado por conta, sem alterações em `CharacterRecord`, save v1, `AuthoredAdventure` ou `AuthoredMap`. Leituras de personagem antigo sintetizam vínculo SRD apenas em memória; abrir/importar contrato antigo não grava migração. Dados inválidos/futuros ficam preservados e impedem escrita sobre a chave.
- Vínculos de personagem convertem aliases SRD pelo adaptador e aceitam pins/referências pessoais qualificados com versão explícita. Vínculos de campanha usam roots necessários e vínculos fornecidos de personagens; preferências de ativação da conta não são copiadas. Conflitos de versão/regras, pacote indisponível e referência/revisão ausente permanecem diagnósticos, sem seleção substituta.
- Resolução e compatibilidade são recalculadas sem mutar dados e permanecem `mechanicallyExecutable: false`. A prévia compara releases e registros adicionados, removidos, revisados ou alterados sem revisão; não persiste pins nem aplica migração. Exportação/importação de pins usa arquivo complementar e não modifica transferências legadas.
- A cobertura direcionada dos contratos e do serviço passou: **2 arquivos, 14 testes**. Casos incluem round-trip sem escrita v1, dependências transitivas, seleção ativa independente, pacote ausente/incompatível, ciclos/órfãos, conflito personagem/campanha, recarga/isolamento, aliases desconhecidos, sidecar corrompido, revisão/adição/remoção de registros, falha de gravação e export complementar.
- Preservados dados oficiais, fingerprints, aliases e trabalhos locais de aventuras, mapas, miniaturas, dados e identidade visual. Sem instalação automática, editor Homebrew, migração, alteração de save/autoria, commit, push ou publicação.
- Validações finais: testes direcionados **2 arquivos/14 testes passaram**; specs de catálogo **10 arquivos/70 testes passaram**; baseline oficial isolada **1 arquivo/4 testes passou**; `dice-page.spec.ts` isolado **1 arquivo/17 testes passou**. A suíte completa terminou com **96 arquivos/869 testes: 868 passaram e 1 falhou** em `personal-arcane-seal.spec.ts:21`; a spec também reproduz isoladamente. Ela espera `personal-panel-core-light-v1.webp`, enquanto o componente local usa `personal-panel-core-light-v2.webp`. Ambos pertencem ao trabalho local de identidade visual e foram preservados. Três testes de leitura/resolução que excederam timeout em uma execução paralela passaram quando rodados isoladamente e não voltaram a falhar na repetição da suíte completa.
- `npm.cmd run build:pages -- --output-path=dist/v02-08-pages-final` passou isoladamente. UTF-8 estrito passou nos sete arquivos da entrega; `git diff --check` passou, emitindo somente avisos LF/CRLF em arquivos locais preexistentes. A baseline oficial continua em 872 registros e 15 catálogos, sem alteração de fingerprints.
- A próxima tarefa executável é **V02-09 — Migrações e recuperação**, para projetar journal recuperável multi-chave e retomada idempotente sem conversão automática na leitura.

## 16. Atualização V02-09 — 14/12/2026

- Implementado `RecoverableMigrationJournal`, com snapshots byte a byte, journal write-ahead account-scoped, checkpoints por chave, retomada, rollback protegido por comparação de bytes e diagnósticos para corrupção, versão futura, conflito e falha de storage. Uma execução repetida com o mesmo ID retorna o estado terminal sem reaplicar a transformação.
- O journal tem fase persistida de rollback; interrupção durante a restauração continua como rollback. O escopo tem comprimento explícito na chave do journal e a allowlist de dados exige chave exata, evitando colisões de prefixo entre contas.
- Criado `ContentDataMigrationService` para registrar steps de código versionados, gerar prévia sem escrita e aplicar seleção ativa/vínculos como uma transação da conta. Alterações em pins/referências aparecem nos caminhos da prévia e exigem reconhecimento explícito. Gravações normais de personagens, seleção e vínculos compartilham o bloqueio por conta; personagens também recusam snapshots que mudaram desde a leitura. Migrações explícitas exigem Web Locks entre contextos.
- Removida a gravação durante leitura das lojas legadas de personagens. Para preservar acesso, lojas legadas válidas são projetadas em memória; uma mutação fica bloqueada até `previewLegacyStoreMigration()` e `applyLegacyStoreMigration()` serem usados explicitamente. `inspectLegacyStoreMigrations()` e `recoverLegacyStoreMigration()` permitem localizar/retomar após reload. A validação ocorre antes da gravação e o journal guarda a cópia original. Saves de campanha v1 não são modificados.
- Não há migração pendente nos sidecars ativos: seleção e bindings já usam v1. Nenhum pin, referência, versão de pacote, save de campanha ou registro SRD foi transformado. As migrações v0→v1 usadas nos testes são fixtures, não conversões de produção.
- Documentação técnica: [`V02_MIGRATIONS_RECOVERY.md`](V02_MIGRATIONS_RECOVERY.md). Baseline atualizada para explicitar migração de personagem opt-in, contratos v1, os 872 registros oficiais e a continuidade de `mechanicallyExecutable: false`.
- Validações finais: testes direcionados de journal, migração de conteúdo, vínculos e `CharacterService`, **57 testes em 4 arquivos passaram**; suíte completa, **98 arquivos/889 testes passaram**; integridade SRD e projeção nativa, **2 arquivos/10 testes passaram**; build Pages em `dist/v02-09-pages` passou. UTF-8 estrito passou nos 18 arquivos de implementação/documentação V02-09; `git diff --check` passou sem erros de whitespace. Git emitiu apenas avisos LF/CRLF em arquivos locais preexistentes. Nenhum commit, push ou publicação.
- Naquele encerramento, a próxima tarefa oficial era **V02-10 — Homologação do pacote padrão e release**, concluída na seção 17. Não foram feitos commit, push ou publicação.

## 18. Atualização V03-01 — Auditoria da jornada padrão — 14/12/2026

- Concluída auditoria prática em Chromium com contas locais fictícias, simulando primeiro acesso e retorno. Foram percorridos cadastro/perfil, navegação, criação/edição de personagem, atributos/habilidades/magias/equipamento, miniaturas e exportações, ficha, dados, mapas, autoria/importação/exportação de aventuras, campanha oficial, persistência e recuperação por recarga.
- Comparação de viewport realizada em desktop 1440 px, tablet 768 px e mobile 390 px; ficha também em 320, 1024 e 1920 px; outras matrizes focadas em 1024/390 px. O diagnóstico registra treze itens priorizados, evidência, impacto, gravidade, solução, complexidade, dependências e critérios objetivos em [`V03_01_JOURNEY_FRICTIONS.md`](V03_01_JOURNEY_FRICTIONS.md).
- Principais fricções P1: mensagens inconsistentes sobre funcionalidades disponíveis; ausência de um próximo passo evidente após cadastro/perfil e navegação compacta por ícones; configuração inicial de perfil com etapa visual ausente e signo obrigatório; termos do criador sem ajuda contextual suficiente. P2 inclui idioma/filtros de magias, botão voltar que encerra o perfil, perda da rota protegida pretendida, falta de backup do save local da campanha, enquadramento mobile do mapa, rolagens internas da ficha e limite de execução de aventuras customizadas. P3 inclui explicação de notação de dados e maior destaque do escopo de conta local.
- Evidências foram gravadas sob `artifacts/v03-01-*`: capturas reais de home, conta, perfil, fluxo de criação, magias, ficha, dados, bibliotecas, mapas, editor de aventura, aventura jogável e miniaturas. Os PNGs/JSON são arquivos locais ignorados pelo Git e não foram adicionados ao repositório.
- Jornadas browser verificadas passaram nos percursos cobertos; sem overflow horizontal nos estados dimensionados e Axe sem violações nas telas automatizadas. Nenhum participante iniciante real foi recrutado; o relatório não apresenta duração ou total de cliques como medidas. Isso permanece para validação posterior de V03-06.
- Sem implementação de reformas, alteração de código, baseline V0.2, contratos v1 ou regras mecânicas. Sem commit, push ou publicação.
- Próxima tarefa oficial: **V03-02 — Definir primeira sessão guiada**, condicionada à decisão da Criadora sobre tom narrativo e cânone. A preparação técnica não deve inventar conteúdo oficial.

## 19. Atualização V03-02 — Primeira sessão guiada — 15/12/2026

- As decisões criativas aprovadas para esta experiência são: fantasia sombria com humor irônico; fantasia medieval genérica inspirada em D&D sem cânone autoral obrigatório; aventura introdutória imersiva que ensina enquanto se joga. Não pressupõe espécie, classe, personalidade ou alinhamento do personagem, e a orientação pode ser dispensada.
- A especificação completa está em [`V03_02_GUIDED_FIRST_SESSION.md`](V03_02_GUIDED_FIRST_SESSION.md): **O Eco Sem Nome — A Vigília sob a Lua**, sinopse, NPCs/motivações, oito beats/cenas, diálogos e escolhas, resultados, instruções contextuais, finais, dependências, backlog e critérios de aceite.
- O estado do projeto foi inspecionado contra a UI/engine atuais. Reutilizáveis: criação/ficha, testes d20 e CD, exploração, conversa, pistas/dedução, combate e iniciativa, PV, subconjunto auditado de magias/características, motores de descanso, recompensas/inventário e save local account-scoped v1. Limites registrados: a ficha pronta, o fluxo guiado e as dicas não existem; campanha exige conta local; descanso não está disponível na UI durante campanha (a ficha bloqueia ações em personagem `in-adventure` e o tabuleiro não expõe o motor); save não é transferível; runtime de aventuras customizadas não está disponível; derrota/fuga são terminais e ainda não têm retentativa segura.
- V03-02 foi encerrada como trabalho documental/editorial. Nenhum código, regra, contrato de personagem/save, conteúdo executável, asset, baseline SRD 5.2.1 ou identidade visual foi alterado. A ficha pronta e o fluxo editorial não são apresentados como implementados. Nenhuma suíte/build foi executada para esta entrega documental; a revisão pertinente é de conteúdo, referências e diff.
- Próxima tarefa oficial: **V03-03 — Melhorar escolha de modo padrão/avançado**, dependente de V02-10 e V03-02. V03-04/05/06 continuam posteriores na sequência vigente. Nenhum commit, push ou publicação foi realizado.

## 20. Atualização V03-03 — Modos padrão e avançado — 15/12/2026

- Implementado seletor reutilizado no primeiro acesso e em Configurações da conta. Recomenda o modo padrão a jogadores novos, mas não bloqueia a navegação; controles de rádio nativos permitem alternar a preferência depois. `/perfil?tab=settings` funciona para contas sem perfil completo.
- `experienceMode` é uma propriedade opcional no registro de conta local, isolada entre contas. Contas novas e registros existentes sem a propriedade usam `standard`; nenhum modo é gravado em personagem/campanha nem exige migração. `LocalAccountService` mantém a persistência existente e remove a preferência junto com a conta.
- O criador usa a mesma página, componentes, validadores e motores. Padrão mantém orientação e recomenda a Matriz padrão sem escolher por conta da pessoa; detalhes do catálogo, valores calculados e controles secundários existentes começam recolhidos e seguem acessíveis. Avançado abre esses detalhes inicialmente e oculta orientação introdutória. A seleção não muda mecânicas, resultados, pacote ativo ou payload de personagem/campanha. Não houve execução mecânica de Homebrew, implementação da aventura introdutória ou ficha pronta.
- Implementação, diferenças por contexto e capturas reais estão em [`V03_03_EXPERIENCE_MODES.md`](V03_03_EXPERIENCE_MODES.md). Os PNGs locais permanecem em `artifacts/v03-03-experience-modes/` e incluem escolha inicial, criador nos dois modos, configurações, mobile (390 px) e tablet (768 px).
- Validação em Chromium: alternância padrão/avançado, persistência após reload, seleção por teclado, criação/manutenção do rascunho e comparação dos valores serializados da loja antes/depois de cada troca; conta existente sem preferência e conta nova coberta pelos testes de serviço/integração. Axe sem violações nos quatro estados medidos; `prefers-reduced-motion: reduce`; zero erros de console; sem overflow horizontal em 390, 768 e 1440 px. Capturas geradas em desktop, tablet e mobile.
- `npm.cmd test -- --watch=false`: **98 arquivos e 895 testes passaram**. `npm.cmd run build:pages`: passou em `dist/amandoka-magicka`. UTF-8 estrito passou em 22 arquivos de implementação/documentação consultados; `git diff --check` passou sem erros de whitespace, com avisos Git somente sobre normalização LF/CRLF. Não houve commit, tag, push ou publicação.
- Próxima tarefa oficial à época: **V03-04 — Orientação contextual e estado recuperável**. A especificação V03-02 permanece sem implementação da aventura, ficha pronta e dicas no tabuleiro.

## 21. Atualização V04-01 — editor comum de pacotes Homebrew (2026-12-15)

- A biblioteca local `/pacotes` permite criar, versionar/renomear, duplicar, arquivar, restaurar, reabrir e exportar releases personalizadas em formulários nos modos Padrão e Avançado. Metadados, licença e proveniência seguem o schema V0.2; a UI não pede código ou JSON manual.
- Releases são imutáveis e persistidas por conta. Arquivamento não remove dados; edição grava nova versão e mantém pins exatos de personagens e campanhas. A recuperação de biblioteca inválida preserva os bytes anteriores em chave local antes da redefinição explícita.
- SRD oficial continua somente para leitura, com 872 registros; a identidade reservada é recusada em saves pessoais. Validação e resolução reutilizam contratos V0.2. Diagnósticos de dependência indisponível são mantidos sem ativar o pacote; efeitos Homebrew continuam não executáveis.
- Validação local: suíte completa com **102 arquivos/917 testes**, build Pages em diretório isolado e E2E Chromium nos modos Padrão/Avançado. Editor e biblioteca foram verificados em 1440/768/390/320 px, com Axe, teclado e movimento reduzido. Sem erros do navegador, violações Axe nos três estados auditados ou overflow horizontal nos viewports testados.
- Relatório, capturas e limites desta implementação estão em [V04_01_CONTENT_PACK_EDITOR.md](V04_01_CONTENT_PACK_EDITOR.md) e em `artifacts/v04-01/`. Nenhum asset oficial, registro SRD, backend ou dependência foi adicionado; não houve commit, push ou publicação.
- **Próxima tarefa disponível na sequência Homebrew: V04-02 — editor de registros de catálogo.** V03-06 permanece em estado independente, com preparação técnica/documental concluída e homologação humana pendente de decisão da Criadora.

## 22. Integração V04-02, V04-03 e V04-07 — 15/12/2026

- As três entregas foram consolidadas sobre a baseline local, preservando as alterações V02/V03, a preparação V03-06 e a V04-01. Os worktrees de origem continuam intactos. A inspeção de status e hashes encontrou 25, 23 e 35 diferenças de conteúdo nas origens V04-02, V04-03 e V04-07 em relação à baseline principal; os deltas incluíam arquivos compartilhados e não indicam alterações exclusivas somáveis.
- V04-02 entrega autoria de registros tipados e relações qualificadas; V04-03 valida uma DSL fechada, inerte e limitada; V04-07 oferece autoria local de aventuras/mapas e prévia narrativa sem criar campanha. O SRD segue somente leitura, saves e pins existentes permanecem compatíveis, e a separação por conta local foi mantida.
- A suíte integrada passou com **108 arquivos e 943 testes**. E2E V04-01/02/07, a matriz F00 e a verificação de acessibilidade V03-05 passaram; Axe não registrou violações nos estados auditados. Build Pages, UTF-8 estrito e `git diff --check` passaram. Evidência detalhada: [V04_INTEGRATION.md](V04_INTEGRATION.md).
- As frentes V04-04 e V04-05 foram preparadas em `D:\Dev\amanda\AmandokaMagicka-v04-04` e `D:\Dev\amanda\AmandokaMagicka-v04-05`, com contratos e ownership em [V04_PARALLEL_EXECUTION_PLAN.md](V04_PARALLEL_EXECUTION_PLAN.md); nenhuma dessas duas tarefas foi iniciada.
- V03-06 segue com homologação humana pendente. A política de publicação/compartilhamento da V04-07 não foi aprovada. Não houve commit, push ou publicação.