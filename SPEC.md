# SPEC — Redesign de Perfil e Seletores Místicos

**Projeto:** Amandoka Magicka  
**Versão:** 1.0  
**Status:** Especificação de requisitos da iniciativa de perfil; o estado atual está em [docs/ROADMAP.md](docs/ROADMAP.md).
**Categoria:** UI/UX, Perfil e Personalização  
**Referência visual:** Designs aprovados pela Criadora.

## 1. Objetivo

Reformular a experiência de visualização, edição e personalização dos perfis, garantindo consistência visual, usabilidade, responsividade e preservação das funcionalidades existentes.

## 2. Escopo

- Redesign do cabeçalho do perfil.
- Edição de perfil inspirada no Facebook.
- Gerenciamento de fotos de perfil e capa.
- Padronização do seletor de arcanos maiores.
- Finalização do catálogo zodiacal.
- Correção das prévias flutuantes.

## 3. Requisitos funcionais

### RF-01 — Cabeçalho do perfil

- Reduzir a altura do cabeçalho.
- Utilizar a foto de capa como fundo, sem distorções.
- Aplicar degradê escuro na região inferior.
- Posicionar a foto de perfil circular à esquerda, com moldura dourada, sombra discreta e pequena sobreposição à capa.
- Preservar o símbolo padrão na ausência de foto personalizada.
- Organizar as informações à direita, na seguinte ordem:
  1. Título do jogador (como Aventureiro Local ou Criadora).
  2. Nickname.
  3. Descrição pessoal.
  4. Botão Editar perfil, com ícone SVG de lápis.
  5. Data de criação da conta, discreta.
- Reduzir o tamanho do nickname e manter hierarquia tipográfica elegante.
- Suportar nicknames longos.
- Impedir sobreposições indevidas de textos à capa.
- Corrigir problemas de codificação UTF-8.
- Adaptar o cabeçalho para dispositivos móveis.
- Preservar as funcionalidades existentes de edição da foto e da capa.
- Garantir que o layout funcione com diferentes imagens de capa, não apenas a imagem de tarô da referência.

### RF-02 — Gerenciamento da foto de capa

Adicionar um botão com ícone SVG de câmera no canto inferior direito da capa.

Operações disponíveis:

- Adicionar foto.
- Substituir foto.
- Reposicionar foto.
- Remover foto.
- Ajustar o enquadramento antes da confirmação.

A prévia deverá ser retangular e apresentada diretamente no perfil.

### RF-03 — Gerenciamento da foto de perfil

Adicionar um botão circular com ícone SVG de câmera no canto inferior direito do retrato.

Operações disponíveis:

- Adicionar foto.
- Substituir foto.
- Ajustar enquadramento.
- Remover foto.
- Restaurar retrato neutro.

A prévia deverá respeitar o formato circular antes da confirmação.

### RF-04 — Modal de edição de perfil

Substituir o redirecionamento para o formulário de personalização por um modal sobre a página atual.

| Seção | Ação |
|---|---|
| Foto de perfil | Editar |
| Foto de capa | Editar |
| Nickname | Editar |
| Descrição pessoal | Editar |
| Signo | Editar |
| Arcano | Editar |

Cada seção deverá:

- Exibir seu conteúdo atual.
- Possuir um controle discreto de edição.
- Permitir alterações independentes.
- Permitir confirmação ou cancelamento.
- Preservar os demais dados do perfil.

Utilizar ícones SVG de câmera e lápis conforme a natureza da edição.

### RF-05 — Personalização inicial

- Manter o formulário existente de quatro etapas exclusivamente para novos perfis.
- Após a conclusão da personalização inicial, disponibilizar as alterações diretamente pelo perfil ou pelo modal.
- Não exigir a repetição do formulário completo.

### RF-06 — Seletor de arcanos maiores

Substituir as miniaturas das cartas na grade de seleção por ícones SVG representativos, seguindo o padrão visual do seletor zodiacal.

| Arcano | Símbolo |
|---|---|
| O Louco | Trouxa de viajante |
| O Mago | Infinito |
| A Sacerdotisa | Lua crescente entre pilares |
| A Imperatriz | Coroa e trigo |
| O Imperador | Trono |
| O Hierofante | Chaves cruzadas |
| Os Enamorados | Corações entrelaçados |
| O Carro | Carruagem |
| A Força | Leão |
| O Eremita | Lanterna |
| A Roda da Fortuna | Roda mística |
| A Justiça | Balança |
| O Enforcado | Figura suspensa |
| A Morte | Foice |
| A Temperança | Dois cálices |
| O Diabo | Cabeça com chifres |
| A Torre | Torre atingida por raio |
| A Estrela | Estrela de oito pontas |
| A Lua | Lua crescente |
| O Sol | Sol radiante |
| O Julgamento | Trombeta |
| O Mundo | Coroa de louros |

Requisitos da grade:

- 22 ícones SVG exclusivos.
- Traços dourados.
- Molduras circulares discretas.
- Dimensões e espessuras uniformes.
- Nomes completos abaixo dos símbolos.
- Ausência de emojis e textos cortados.
- Proporções equivalentes às dos ícones zodiacais.

### RF-07 — Prévia dos arcanos

Preservar a apresentação das cartas completas nas prévias flutuantes, contendo:

- Ilustração original.
- Formato físico de tarô.
- Nome e numeração.
- Arquétipo.
- Palavras-chave.
- Significado simbólico.

Ao movimentar o cursor entre os arcanos, atualizar imediatamente a prévia aberta, sem apresentar informações do arcano anterior.

Preservar as cartas completas no perfil, na página inicial e em Seu Legado.

### RF-08 — Catálogo zodiacal

- Identificar ilustrações ausentes.
- Completar o catálogo dos 12 signos.
- Utilizar o medalhão de Escorpião como referência artística.
- Preservar todas as ilustrações e ícones aprovados.
- Manter a estética medieval, mística e ocultista, com acabamento dourado e detalhes em ametista.
- Validar os caminhos dos arquivos no GitHub Pages.
- Remover mensagens de ilustração pendente após sua disponibilização.

### RF-09 — Correção das prévias flutuantes

Aplicar aos seletores zodiacal e de arcanos:

- Associar a prévia ao item atualmente sob o cursor.
- Cancelar temporizadores obsoletos.
- Impedir que carregamentos anteriores sobrescrevam o conteúdo atual.
- Limitar o atraso de abertura inicial a 150 ms.
- Atualizar imediatamente uma prévia já aberta.
- Impedir que a prévia ultrapasse os limites da tela.
- Não selecionar automaticamente um item pelo hover.

Pré-carregar as 12 ilustrações zodiacais ao abrir o seletor.

Preservar nas prévias zodiacais:

- Medalhão ilustrado.
- Nome.
- Elemento.
- Período.
- Palavras-chave.
- Significado simbólico.

Preservar os botões Aplicar e Voltar do seletor zodiacal.

## 4. Regras de negócio

| ID | Regra |
|---|---|
| RN-01 | Somente o proprietário poderá editar seu perfil. |
| RN-02 | O signo permanecerá obrigatório. |
| RN-03 | O arcano permanecerá opcional. |
| RN-04 | As regras de nicknames reservados serão preservadas. |
| RN-05 | Alterações individuais não poderão sobrescrever campos não editados. |
| RN-06 | Dados e imagens existentes deverão ser preservados. |
| RN-07 | O hover não deverá modificar a seleção persistida. |
| RN-08 | O cancelamento de uma edição não deverá alterar os dados persistidos. |

## 5. Requisitos não funcionais

### RNF-01 — Identidade visual

- Obsidiana como fundo predominante.
- Ametista escura nos degradês.
- Ouro envelhecido nos detalhes.
- Tipografia serifada no nickname.
- Estética mística, medieval e ocultista.
- Modais compactos.
- Botões proporcionais.
- Bordas discretas.
- Espaçamentos equilibrados.
- Controles de upload personalizados.

### RNF-02 — Responsividade

- Compatibilidade com desktop e dispositivos móveis.
- Ausência de rolagem horizontal indesejada.
- Ausência de sobreposições indevidas.
- Preservação das proporções das imagens.
- Utilização adequada do espaço disponível.
- Disponibilização das informações das prévias em dispositivos sem hover.

### RNF-03 — Arquitetura

- Angular.
- TypeScript.
- HTML.
- CSS puro.
- SVG.
- LocalStorage.
- IndexedDB.

Reutilizar componentes, serviços, modelos e mecanismos de persistência existentes.

### RNF-04 — Compatibilidade

- Preservar os dados existentes.
- Manter compatibilidade com GitHub Pages.
- Garantir codificação UTF-8.
- Não introduzir dependências.
- Respeitar os orçamentos de build e CSS configurados no projeto.

## 6. Fora do escopo

- Alteração das estatísticas do jogador.
- Alteração do sistema de conquistas.
- Alteração dos símbolos da jornada.
- Redesign das cartas completas de tarô.
- Substituição de ilustrações aprovadas.
- Alteração das regras de jogo.
- Alteração de funcionalidades não relacionadas ao escopo.
- Transformação das referências visuais em imagens estáticas da interface.

## 7. Ordem de implementação

A sequência detalhada de execução está no PLAN.md. A SPEC é a fonte dos requisitos; o PLAN.md define a execução.

| Etapa | Entrega |
|---|---|
| P00 | Diagnóstico e preparação |
| P01 | Redesign do cabeçalho |
| P02 | Edição das fotos de perfil e capa |
| P03 | Modal de edição independente |
| P04 | Separação da personalização inicial |
| P05 | Implementação dos 22 ícones de arcanos |
| P06 | Finalização do catálogo zodiacal |
| P07 | Correção das prévias flutuantes |
| P08 | Testes e validação visual |

## 8. Critérios de aceitação

- [ ] Cabeçalho compatível com a referência aprovada.
- [ ] Fotos exibidas sem distorções.
- [ ] Enquadramento ajustável antes de salvar.
- [ ] Controles de edição exclusivos ao proprietário.
- [ ] Modal com seis seções independentes.
- [ ] Personalização inicial separada da edição posterior.
- [ ] Grade com 22 ícones SVG de arcanos.
- [ ] Catálogo com 12 medalhões zodiacais.
- [ ] Cartas completas preservadas.
- [ ] Prévia correspondente ao item atual.
- [ ] Abertura inicial das prévias em até 150 ms.
- [ ] Ausência de condições de corrida nas prévias.
- [ ] Interface responsiva.
- [ ] Dados existentes preservados.
- [ ] Regras de negócio preservadas.
- [ ] Nenhuma dependência adicionada.
- [ ] Testes existentes aprovados.
- [ ] Build de produção aprovado.
- [ ] Ausência de regressões funcionais.
- [ ] Validação no GitHub Pages.
- [ ] Aprovação visual pela Criadora.

## 9. Definition of Done (DoD)

A implementação somente será considerada concluída quando:

- Todos os requisitos e critérios de aceitação forem atendidos.
- Os novos comportamentos estiverem cobertos por testes.
- A suíte de testes existente estiver aprovada.
- A verificação TypeScript estiver aprovada.
- O build de produção estiver aprovado.
- Os limites de orçamento configurados forem respeitados.
- O Roadmap e o Memory Bank estiverem atualizados.
- As alterações estiverem registradas em commits identificáveis.
- A interface receber aprovação visual da Criadora.

Nenhuma alteração fora do escopo deverá ser realizada sem autorização.
