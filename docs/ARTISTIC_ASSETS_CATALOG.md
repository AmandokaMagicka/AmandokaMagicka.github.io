# Catálogo visual e cobertura — Arcano Onírico

O catálogo permanente de desenvolvimento está em `/dev/arcano-onirico` e permanece protegido por `isDevMode()`. Ele organiza iconografia funcional, ornamentação vetorial, ilustrações, texturas e animação por categoria, com estados de aprovação visíveis. **A família artística da Fase II foi aprovada em 14/12/2026 e integra as páginas descritas abaixo.**

## Recursos

| Categoria | Arquivo | Aplicação |
|---|---|---|
| Lettering da marca | `public/assets/brand/amandoka-lettering.png` | PNG transparente da arte tipográfica aprovada, aplicado diretamente sem edição e com proporções preservadas. Aparece no cabeçalho, no hero da página inicial e no espécime de `/dev/arcano-onirico`; o emblema oficial permanece intacto. |
| Ícones funcionais aprovados | `public/assets/artistic/icons/arcano-icons.svg` | 25 símbolos vetoriais compactos de 48 × 48, usados por `ArcanoIconComponent` em controles, navegação e ferramentas |
| Ornamentação aprovada | `public/assets/artistic/ornaments/` | Assets mantidos na biblioteca. A roda continua integrada à mesa de dados; o selo interativo permanece no painel pessoal. Divisórias, ramos e outros ornamentos ficam disponíveis para composições específicas, sem aplicação automática em títulos, cantos ou cards. |
| Ornamento vetorial anterior do painel | `public/assets/artistic/ornaments/personal-dashboard-ornament.svg` | Estudo experimental preservado na biblioteca; foi retirado da composição atual e não substitui as novas peças ilustrativas. |
| Ativos experimentais do painel pessoal | `public/assets/artistic/personal-dashboard/personal-panel-landscape-v1.webp`, `personal-panel-frame-v3.webp`, `personal-panel-spectral-mist-v1.webp`, `personal-panel-violet-energy-v2.webp`, `personal-panel-core-light-v3.webp`, `personal-panel-ritual-circle-v3.webp`, `personal-panel-divider-v1.webp`, `personal-panel-button-frame-v1.webp` | Paisagem, moldura completa, bruma, fluxo violeta, luz focal dourada, círculo ritual, divisor e acabamento de botão são artes individuais geradas para esta composição. Todas têm PNG mestre e WebP otimizado; o círculo preserva o símbolo institucional no centro. Uso experimental, pendente de aprovação visual. |
| Variações substituídas e estudos arquivados | `personal-panel-ritual-circle-v1.*`, `personal-panel-ritual-circle-v2.*`, `personal-panel-core-light-v1.*`, `personal-panel-core-light-v2.*`, `personal-panel-violet-energy-v1.*`, `personal-panel-frame-corner-v1.*`, `personal-panel-frame-v2.*`, `personal-panel-lunar-crest-v1.*`, `personal-panel-button-plaque-v1.*`, `personal-panel-divider-button-v1.*` | Fontes intermediárias mantidas para histórico; a composição vigente usa as versões independentes listadas acima. |
| Estudo de canto gótico anterior | `public/assets/artistic/personal-dashboard/personal-panel-frame-corner-v1.webp`, `personal-panel-lunar-crest-v1.webp` | Estudos preservados na biblioteca. A moldura completa v3 e os ornamentos lunares integrados foram gerados separadamente para a composição experimental atual. |
| Astrolábio experimental anterior | `public/assets/artistic/ritual-artifacts/personal-arcane-astrolabe-v1.png`, `personal-arcane-astrolabe-v1.webp` | Estudo supersedido após revisão de direção artística. Arquivos preservados como histórico; não aparece no painel nem como proposta vigente na galeria. |
| Estudo atmosférico arquivado | `public/assets/artistic/surreal/personal-arcane-energy-veil-v2.png`, `personal-arcane-energy-veil-v2.webp` | Primeiro estudo de névoa, retirado do painel após revisão da direção artística. Não é usado pela aplicação nem exibido como proposta vigente na galeria. |
| Estudos florais aprovados | `public/assets/artistic/ornaments/open-rose-vine.svg`, `closed-rose-thorn.svg`, `floral-frame-symmetric.svg`, `floral-frame-asymmetric.svg`, `floral-astral-divider.svg`, `art-nouveau-rose-corner.png` | Rosa aberta/fechada, folhas, ramos, espinhos, arabescos e ilustração transparente. Todos permanecem no catálogo para uso futuro em composições específicas. |
| Molduras Art Nouveau aprovadas | `public/assets/artistic/frames/` | Seis SVGs proporcionais para retratos, cartas, painéis, miniaturas circulares, conquistas e relíquias ovais; os usos atuais estão indicados por rota abaixo. |
| Selos ritualísticos aprovados | `public/assets/artistic/seals/` | Seis SVGs: arcano, proteção, corrupção, destino, tempo e paranormal. Todos permanecem disponíveis na biblioteca; sua aplicação depende do contexto da composição. |
| Relíquias ilustradas aprovadas | `public/assets/artistic/reliquaries/` | Seis PNGs transparentes: três núcleos purificados e três vestígios corrompidos, com silhuetas, cristais e armações distintas. Preservadas no catálogo e sem uso decorativo periférico nas páginas. |
| Véu-lume atual | `public/assets/artistic/mascot/lume-moth-gentle.svg`, `lume-moth-paranormal.svg` | Manifestações atualmente preservadas; a forma comum aparece nos estados vazios existentes. |
| Direções aprovadas de Véu-lume | `public/assets/artistic/mascot/proposals/` | Três pares de estudos ilustrados comuns/paranormais. A direção definitiva ainda não foi escolhida; mantenha os três pares disponíveis e as manifestações atuais funcionando até essa escolha. |
| Repertório surrealista aprovado | `public/assets/artistic/surreal/` | Dez recursos SVG individuais: engrenagem, fita orbital, olho, flor deformada, vitral, cortina, relógio, fragmentos lunares, grão de papel e silhueta paranormal. Preservados na biblioteca para composições narrativas justificadas. |
| Tokens e tratamento compartilhado | `src/app/shared/styles/arcano-onirico.css` | Camada global sem substituir tokens antigos |
| Arquitetura de movimento | `src/app/shared/styles/arcano-onirico.css`, `src/app/shared/components/personal-arcane-seal/`, `src/app/shared/components/tarot-card/tarot-card-motion.css` | Animações por camada em SVG, CSS e assets ilustrativos; o selo pausa névoa, luz e partículas fora da área visível e respeita `prefers-reduced-motion`. |

Exemplo de uso de ícone em componente standalone:

```html
<app-arcano-icon name="soul-jewel" />
```

O sprite mantém sua leitura funcional; um brilho de ênfase não é tratado como categoria ornamental. Sem `label`, o símbolo é decorativo e recebe `aria-hidden`. Para um ícone que transmite informação, passe `label` em português.

## Rotas, áreas e nível visual

| Rota | Área e superfícies existentes | Nível predominante |
|---|---|---|
| `/` | Boas-vindas pública, painel pessoal, atalhos e estados de atividade | II |
| `/sobre` | Direção e apresentação do projeto | I–II |
| `/legado` | Universo, perfil, coleções e narrativa | II |
| `/perfil` | Visão geral, conquistas, coleção, histórico, configurações, criação/edição e modais de símbolos/imagens | II; formulários I |
| `/dados` | Seletores, contexto, modalidade, rolagem, mesa e histórico | I; mesa II |
| `/personagens` | Biblioteca, busca, cartões e editor de aparência | II; controles I |
| `/personagens/criar` | Etapas do criador, busca de catálogos, equipamentos, magias, aparência e resumo | I–II |
| `/personagens/:id/ficha` | Perfil, atributos, perícias, recursos, descanso, inventário e ações | II; controles I |
| `/personagens/:id/tabuleiro` | Cenas, marcadores, combate, diálogo, investigação e dedução | II–III conforme cena |
| `/aventuras` | Biblioteca, filtros e cartões de aventuras | II |
| `/aventuras/:id/editar` | Editor e autoria de aventura | I |
| `/mapas` | Biblioteca, filtros e cartões de mapas | II |
| `/mapas/:id/editar` | Editor de mapas e ferramentas de composição | I |
| `/dev/estudio-assets` | Estúdio técnico de assets de miniaturas | I |
| `/dev/arcano-onirico` | Galeria de paleta, ícones funcionais, ornamentação, flores, divisórias, molduras, selos, relíquias, mascotes, surrealismo, texturas e animações | Ferramenta I com estudos II–III |

`/dev/estudio-assets` e `/dev/arcano-onirico` só existem em desenvolvimento. A rota curinga redireciona para `/`.

O catálogo `/dev/arcano-onirico` mantém as 25 formas compactas, a comparação entre símbolo funcional, ornamento vetorial e ilustração, seis estudos florais, duas divisórias, seis molduras, seis selos, seis relíquias e os três pares do Véu-lume. A galeria demonstra o selo pessoal interativo e registra cada novo asset do painel como experimental, com sua aplicação individual na composição. A antiga composição de astrolábio está supersedida e fora da galeria. A seção de animações compara repouso, hover, foco, clique e movimento reduzido.

### Movimentos aplicados

| Movimento | Uso existente | Gatilho e propósito |
|---|---|---|
| Selo ritualístico ilustrado, névoa, correntes orgânicas e núcleo dourado | Painel pessoal | As artes ficam separadas em camadas; movimento ambiental lento, paralaxe por ponteiro/foco, onda e dispersão de partículas na ativação. A geometria não gira como carregador, pausa fora da viewport e respeita `prefers-reduced-motion`. |
| Movimento da roda ritualística | Mesa de dados | A roda mágica aprovada é o único ornamento animado: gira devagar em repouso e acelera durante a rolagem. Sua luz acompanha a intensidade do resultado; naturais 1 e 20 no D20 recebem acentos estáticos sem alterar as regras. |
| Fluxo de mana | Indicadores dos espaços de magia na ficha | A largura acompanha o valor real; um fluxo breve responde à interação com a barra. Não cria um recurso novo. |
| Arcano desperto | Cartas de tarô e conquistas | Um lampejo de moldura responde ao ponteiro; a arte permanece legível. |
| Ativação rúnica | Selo pessoal e etapa atual do criador | O selo responde ao clique; o marcador da etapa desperta quando a seleção muda. |
| Convergência ritual | Mensagens de confirmação existentes | Uma entrada breve identifica que a ação foi concluída. |

O modo reduzido remove rotação, deslocamento, lampejos e pulsos; os estados selecionados e as mensagens permanecem distinguíveis sem movimento. Editores, filtros, formulários e controles de autoria continuam funcionais e sem efeitos ambientais contínuos.

### Abas, estados e superfícies compartilhadas

- Perfil: `Visão geral`, `Conquistas`, `Coleção`, `Histórico de aventuras` e `Configurações`; também há modos de acesso, criação e edição.
- Criador: nove etapas documentadas no fluxo existente, navegação lateral, orientação, resumo recolhível e editor de aparência.
- Ficha: painéis e ações de rolagem, inventário, descanso e gerenciamento local.
- Tabuleiro: seletor de cena, workspace de miniaturas, combate, diálogo, investigação e controles contextuais.
- Miniatura: abas de categorias, opções de aparência, prévia e ações de importação/exportação/salvamento.
- Aplicação: header, autenticação local, menu da conta, notificações, rodapé, estados de carregamento, vazios e erros.

## Direção por página

### Integração definitiva · Fase III · 14/12/2026

| Rota | Recursos artísticos integrados | Intensidade e limite funcional |
|---|---|---|
| `/` | Selo interativo central com luz focal, fluxos org?nicos, bruma no cen?rio e c?rculo ritual; moldura, divisor astral e acabamento dos bot?es aplicados como assets separados. A nova composi??o est? experimental e pendente de aprova??o visual. | II; textos, dados, atalhos, navega??o e intera??es preservados |
| `/sobre` | Gradientes e moldura estrutural dos painéis, sem ornamentos florais ou divisórias de título | I–II; texto e navegação preservados |
| `/legado` | Ilustrações originais, fundo de cena, tratamentos de luz e bordas estruturais; símbolos de canto e adornos de intervalo removidos | III na apresentação; imagens, conteúdo e ações existentes preservados |
| `/perfil` | Capas, avatares, imagens de tarô e molduras estruturais de medalhões/notificações; sem botões florais ou rosas de canto | II; abas, estado bloqueado e ações permanecem iguais |
| `/dados` | Roda ritualística na mesa e animações de rolagem/impacto; sem ramos nos cantos | I nos controles, II na mesa; cálculo, áudio, histórico e regras inalterados |
| `/personagens` | Moldura estrutural de vitral nos cards e Véu-lume nos estados vazios existentes | II; navegação, miniaturas e salvamento preservados |
| `/personagens/criar` | Realces por cor e movimento da etapa selecionada, sem selos de fundo, ramos ou estrelas decorativas | I–II; escolha, validação e regras de criação inalteradas |
| `/personagens/:id/ficha` | Moldura circular no retrato, ícones funcionais compactos e cores dos recursos; sem relicários, rosas em títulos ou selos sob os atributos | II; números, usos, descanso e ações vêm dos dados atuais |
| `/personagens/:id/tabuleiro` | Gradientes e iluminação contextual nas áreas de investigação e combate; sem símbolos isolados nos cantos | II–III por cena; ferramentas e estados de jogo preservados |
| `/aventuras` | Cards, capas e estados vazios sem rosas ou glifos decorativos | II; busca, filtros e operações permanecem funcionais |
| `/aventuras/:id/editar` | Hierarquia funcional e realce dourado em seções abertas, sem divisórias decorativas | I; controles e salvamento automáticos preservados |
| `/mapas` | Cards e miniaturas sem engrenagens decorativas | II; filtros, composição e operações preservados |
| `/mapas/:id/editar` | Gradiente violeta e realce dourado em ferramentas abertas, sem divisória no topo | I; tabuleiro, ferramentas e salvamento preservados |
| `/dev/estudio-assets` | Painéis funcionais e acabamento dourado estrutural, sem divisória sob o título | I; ferramenta interna sem ornamentação narrativa |
| `/dev/arcano-onirico` | Biblioteca completa com 25 ícones, seis estudos florais, seis molduras, seis selos, seis relíquias, três pares de propostas do Véu-lume, dez peças surrealistas, demonstração do selo aprovado e amostras experimentais das camadas e moldura do painel pessoal | I para navegação do catálogo; amostras preservam os níveis I–III e indicam estado de aprovação |

Os assets continuam disponíveis no catálogo e não são aplicados automaticamente como preenchimento. A identidade da marca, as ilustrações, as molduras estruturais, a ordem de navegação e todos os fluxos funcionais foram preservados. O selo mantém suas animações e interações. A validação atual de desktop e mobile está registrada no histórico de design após a revisão.

## Critérios de manutenção

- Não criar uma cópia de um símbolo em outra página; reutilizar o sprite.
- Não transformar cartões funcionais em cartas de tarô por conveniência visual.
- Não usar a forma paranormal em estados administrativos.
- Não adicionar mecânica, estado persistido, fluxo ou controle para exibir uma ilustração.
- Ao criar um asset, acrescente uma amostra ao catálogo de desenvolvimento e registre seu propósito neste arquivo.

## Refinamento animado · segunda etapa

O segundo refinamento distribui movimento por contexto de página. A constelação pública fica na moldura do hero e a rota atual ganha uma estrela no cabeçalho; o painel pessoal autenticado conserva o selo e a atmosfera já existentes. O perfil usa estrelas somente na capa temática padrão, revela a inscrição da aba selecionada e faz a troca de conteúdo entrar suavemente. Fotos escolhidas pela pessoa não recebem filtros ou movimento.

| Área | Movimento contextual | Gatilho e limite |
|---|---|---|
| `/` pública | Estrelas interligadas discretas na moldura do hero; estrela da rota ativa no cabeçalho | Respiração ambiental lenta, sem mover arte, texto ou ações. A home autenticada mantém a composição do painel pessoal. |
| `/legado` | Pontos celestes sobre a paisagem do hero | Luz baixa e lenta, atrás de texto e ação. |
| `/perfil` | Constelação na capa vazia, pulso do símbolo e traço de inscrição na aba, entrada suave do painel | A capa personalizada permanece intacta; a inscrição acompanha a seleção já existente. |
| `/personagens` | Véu-lume comum flutua discretamente no estado vazio; filete de borda aparece nos cartões | O estado vazio anima em ritmo lento; o filete só aparece ao passar o ponteiro ou focar um controle. |
| `/personagens/criar` | Título da etapa se revela e cartas de magia recebem acento por escola | A revelação acompanha a etapa selecionada; cores usam o rótulo de escola existente e não afetam elegibilidade, seleção ou regras. |
| `/personagens/:id/ficha` | Roda aprovada gira lentamente e escolas visuais distinguem espaços comuns dos espaços de pacto | A roda só aparece animada quando a ficha já tem recursos de magia; largura, nome e quantidade vêm dos recursos atuais. |
| `/personagens/:id/tabuleiro` | Traços de observação em painéis de investigação | Ornamentação estática, restrita às cenas narrativas. |
| `/aventuras` | Espinho floral da carta ganha luz e rotação discreta | Somente ao passar o ponteiro ou focar conteúdo da carta; controles seguem funcionais. |
| `/mapas` | Um risco de levantamento percorre a miniatura de terreno | Somente durante foco ou ponteiro sobre o mapa; terreno, grade e entidades não mudam. |
| `/dev/arcano-onirico` | Amostras de constelação e inscrição se juntam à roda, ao selo e ao fluxo de recursos | Demonstra os gatilhos, os contextos de uso e a preferência por movimento reduzido. |

Todos os movimentos desta etapa respeitam `prefers-reduced-motion`. Não foram criados recursos, ações, estados persistidos ou regras de RPG. Os formulários, ferramentas e editores continuam no nível funcional. Os estilos de ficha e criador foram reorganizados em folhas temáticas menores para permanecer abaixo do aviso de orçamento CSS atual, sem aumentar limites.

