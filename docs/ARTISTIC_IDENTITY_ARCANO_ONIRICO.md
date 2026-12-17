# Identidade artística global — Arcano Onírico

**Estado:** direção aprovada pela Criadora; implementação incremental no projeto.  
**Escopo:** apresentação visual e assets. Regras de RPG, dados, navegação e persistência permanecem inalterados.

## Conceito

Arcano Onírico combina fantasia medieval sombria, Art Nouveau, simbolismo celestial e esotérico, surrealismo artesanal, delicadeza mágica e horror paranormal. A linguagem deve continuar reconhecível como Amandoka Magicka: roxo e dourado, tipografia Libre Baskerville e DM Sans, logotipo, ilustrações e estrutura existentes permanecem como base.

O repertório de Madoka Magica e do trabalho de Gekidan Inu Curry é referência de contraste, construção narrativa por símbolos e colagem. Os elementos da aplicação são originais e não reproduzem personagens, logotipos, sigilos, runas ou ilustrações da franquia.

## Princípios visuais

- Mantenha o roxo como cor dominante e use dourado para hierarquia, molduras e símbolos.
- Reserve rosa e carmesim para detalhes de flores, energia, corrupção ou perigo.
- Use a arte original da página e as imagens escolhidas por pessoas sem substituí-las por decoração.
- Escolha ornamentos somente quando fizerem parte de uma composição específica. Não os repita automaticamente em cantos, títulos, divisórias ou cards.
- Transmita a identidade pela composição, iluminação, atmosfera, movimento e integração artística; símbolos decorativos não devem preencher espaços por padrão.
- Mantenha formulários, tabelas, editores e configurações no nível funcional; a colagem e o horror pertencem a cenas e momentos narrativos.
- Use ícones SVG com traço, proporção e leitura coerentes. Emojis não substituem ícones.
- Interações devem continuar claras com teclado, leitor de tela e movimento reduzido.

## Três categorias de produção

Não misture a função de um símbolo com a de uma ilustração. Escolha a categoria pela escala e pelo papel visual do elemento:

| Categoria | Linguagem | Usos típicos |
|---|---|---|
| Iconografia funcional | SVG compacto, silhueta reconhecível e leitura rápida | Controles, menus, filtros, estados e ferramentas |
| Ornamentação artística | SVG detalhado, curvas orgânicas, pétalas, arabescos, folhagem, espinhos, gradientes e espessuras variadas | Composições específicas em que a escala e o assunto pedem uma forma ornamental |
| Asset ilustrativo | PNG transparente, WebP ou SVG detalhado escolhido conforme a necessidade; volume, material, textura e personalidade | Relíquias, mascotes, entidades e cenas narrativas |

Brilho ou sombra em um símbolo compacto não o transforma em ornamentação. Não force uma proposta que pede matéria, profundidade ou expressão a caber num ícone geométrico. A identidade roxa e dourada continua dominante; rosa e carmesim ficam reservados a acentos mágicos ou paranormais.

Recursos recebem no catálogo um estado explícito: aprovado, experimental ou pendente de aprovação. A família artística da Fase II foi aprovada e integra a biblioteca oficial. As três propostas do Véu-lume permanecem disponíveis como direções aprovadas, sem eleger uma forma definitiva; as manifestações atuais continuam válidas até essa escolha. A ferramenta `/dev/arcano-onirico` é a biblioteca permanente para comparar escala, acabamento e exemplos sobre fundos reais da interface.

## Tokens de cor

Os tokens abaixo são complementares. Não alteram os tokens históricos da interface.

| Token | Cor | Uso |
|---|---|---|
| `--arcano-ink` | `#110D1C` | Fundos violeta-preto |
| `--arcano-purple` | `#392354` | Superfícies profundas e ornamentos |
| `--arcano-violet` | `#8054BD` | Seleção, magia e brilho discreto |
| `--arcano-pink` | `#D76B9E` | Flores, fitas e pontos de luz |
| `--arcano-crimson` | `#8E284A` | Corrupção e perigo |
| `--arcano-gold` | `#C6A570` | Molduras, divisórias e símbolos |
| `--arcano-ivory` | `#EEE5DC` | Texto e detalhes claros |

Os tokens de base continuam `--obsidian`, `--night-stone`, `--aged-gold`, `--old-ivory` e `--ritual-amethyst`. A tipografia permanece `Libre Baskerville` para títulos e `DM Sans` para interface.

## Níveis de ornamentação

| Nível | Áreas | Aplicação |
|---|---|---|
| I — Funcional | Formulários, filtros, tabelas, configurações, editores e ferramentas | Traço simples, contornos discretos, seleção e foco legíveis |
| II — Arcano | Início, painel pessoal, perfil, ficha, personagens, coleção e conquistas | Composição, luz e atmosfera; molduras, joias, flores e selos somente quando tiverem um papel específico |
| III — Onírico e paranormal | Cenas, entidades, encontros e eventos sobrenaturais | Textura de papel, recortes, silhuetas, assimetria e corrupção em pontos narrativos |

Cada página pode combinar níveis por região. A densidade maior não é padrão para a interface administrativa.

## Iconografia e elementos

O sprite `public/assets/artistic/icons/arcano-icons.svg` contém símbolos originais para joia, relicário, relógio, grimório, selo ritualístico, brasão, chave, olho, medalha, dado, lâmina, bússola, pena, engrenagem, sino, identidade, classe, espécie, runa, condição, relíquia fragmentada, lua, estrela, constelação e rosa. `ArcanoIconComponent` é o invólucro Angular compartilhado.

Ornamentos SVG ficam em `public/assets/artistic/ornaments/`: divisória celestial, ramo de rosa, roda ritualística, moldura de relicário e estudos de moldura lunar. O experimento anterior de astrolábio foi supersedido e continua arquivado. A composição experimental do painel pessoal usa paisagem noturna, moldura gótica completa, bruma, fluxo violeta, luz focal dourada, círculo ritual, divisor astral e acabamento de botão, cada um como asset independente em `public/assets/artistic/personal-dashboard/`. Os PNGs mestres e WebPs otimizados estão listados em `docs/ARTISTIC_ASSETS_CATALOG.md`; o centro transparente do círculo mantém o símbolo institucional original. A galeria `/dev/arcano-onirico` identifica essas artes como experimentais, pendentes de aprovação visual.

### Mascote original: Véu-lume

Véu-lume é uma criatura-semente com quatro asas de pétala, núcleo facetado e antenas em órbita. Sua forma comum usa tons de ametista, marfim e ouro, com expressão serena. A forma paranormal mantém a silhueta e quebra sua simetria em recortes, filamentos e um núcleo escuro carmesim.

As duas manifestações são criações próprias e estão em `public/assets/artistic/mascot/`. Use a comum em estados vazios já existentes; use a paranormal apenas em cenas ou mensagens que já tenham contexto sobrenatural. Não acrescente fluxos para justificar a presença do mascote e não o use como elemento permanente do cabeçalho.

Propostas alternativas de desenho ficam em `public/assets/artistic/mascot/proposals/` e aparecem no catálogo em pares comum/paranormal. As três direções da Fase II foram aprovadas para permanecer na biblioteca; mantenha todas disponíveis e preserve os SVGs atuais até a Criadora escolher uma manifestação definitiva.

### Ornamentação e repertório ilustrativo

As variações florais, molduras e seis famílias de selos aprovadas estão em `public/assets/artistic/ornaments/`, `public/assets/artistic/frames/` e `public/assets/artistic/seals/`. O repertório surreal reutilizável fica em `public/assets/artistic/surreal/`; as seis joias ilustradas ficam em `public/assets/artistic/reliquaries/`. Esses diretórios complementam a biblioteca funcional e não mudam regras do RPG. Aplique-os em superfícies coerentes, preservando as proporções, obras existentes e hierarquia de cada página. Consulte `docs/ARTISTIC_ASSETS_CATALOG.md` para estado, propósito, inventário e mapa de integração.

### Colagem e runas

Use recortes, texturas e geometrias impossíveis somente em áreas narrativas de nível III. Runas decorativas devem ser formas originais, não alfabetos copiados. Quando uma informação tiver significado para a pessoa jogadora, apresente também texto legível; ornamentos não podem carregar instruções sozinhos.

## Aplicação nas áreas existentes

O levantamento atual de rotas e superfícies encontra-se em [ARTISTIC_ASSETS_CATALOG.md](ARTISTIC_ASSETS_CATALOG.md). Revise todas as rotas, inclusive autoria e ferramentas, mas não presuma que cada superfície precise de um ornamento. Combine os três níveis por região: nível I em controles, formulários, filtros e ferramentas; nível II em identidade, perfil, fichas, bibliotecas e conquistas; nível III em cenas, encontros e conteúdo paranormal existente. Preserve composição, arte e comportamento atuais. Consulte o mapa rota a rota antes de integrar novos elementos e evite usar símbolos como preenchimento genérico.

Rotas de desenvolvimento não são incluídas em produção: `/dev/arcano-onirico` e `/dev/estudio-assets` só são acessíveis em modo de desenvolvimento.

## Movimento, responsividade e acessibilidade

- Quando presentes, elementos ornamentais ficam atrás do conteúdo e não interceptam cliques, foco ou rolagem.
- O mascote tem largura limitada, não altera os controles nem encobre o texto do estado vazio.
- Em telas estreitas, preserve a legibilidade, as imagens escolhidas e o espaço dos controles sem acrescentar símbolos para preencher áreas vazias.
- A roda mágica da mesa de dados e o selo central do painel pessoal mantêm seus movimentos e interações. O selo combina o círculo ritual e o símbolo institucional com luz focal, fluxos violeta orgânicos e a bruma horizontal do painel. Moldura, divisor e acabamento de botão são assets independentes. Não há cristal lateral nem fumaça espremida dentro do selo. As animações pausam fora da viewport e respeitam `prefers-reduced-motion`, que também mantém a roda estática.
- O catálogo de desenvolvimento demonstra a interação do selo sem persistir estado.
- Ícones decorativos recebem `aria-hidden`; um ícone informativo recebe nome acessível.
- Mantenha no mínimo 44 px de área interativa e contorno visível de foco.
- Verifique contraste, zoom, ausência de sobreposição e rolagem horizontal antes de concluir alterações visuais.

## Referências e limites de uso

O registro de referências e sua disponibilidade local ficam em [artistic-references/README.md](artistic-references/README.md). As imagens fornecidas pela Criadora são referências de direção; material de terceiros não deve ser copiado para os assets da aplicação nem publicado como parte do site.

## Processo para novos recursos

1. Consulte este guia e o catálogo visual.
2. Escolha um nível visual e um uso real na tela ou estado existente.
3. Reutilize tokens e `ArcanoIconComponent`; use um ornamento existente somente quando houver um papel claro na composição específica. A biblioteca de assets não implica aplicação automática.
4. Use SVG para iconografia e ornamentos vetoriais; escolha PNG, WebP ou SVG detalhado para ilustrações conforme a proposta. Mantenha os arquivos originais, otimize dimensões e peso para o uso real e inclua descrição acessível quando o asset transmitir informação.
5. Atualize `/dev/arcano-onirico`, este guia, o catálogo de assets e o mapa de integração sempre que desenvolver ou consolidar um recurso.
6. Valide em viewport desktop e móvel, incluindo foco e movimento reduzido.

