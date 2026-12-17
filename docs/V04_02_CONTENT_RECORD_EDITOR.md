# V04-02 — Editor de registros de catálogo

**Estado:** implementação concluída localmente em 15/12/2026. Branch `codex/v04-02`; sem commit, push ou publicação.

## Entrega

- A tela `/pacotes` permite criar, consultar, editar e excluir registros dentro de pacotes Homebrew. O seletor inclui as 17 categorias do schema v1: os 15 catálogos oficiais, além de `npcs` e `conditions`.
- Formulários cobrem categoria, nome, descrição, proveniência, relações qualificadas, origem de derivação e os campos de `mechanics`. Esse objeto é editado por controles recursivos de texto, número, booleano, grupo, lista e valor vazio; não há editor de JSON.
- O modo Padrão gera o ID local a partir do nome. O Avançado mostra o identificador local e a revisão. ID e categoria se tornam imutáveis depois da criação; uma edição incrementa a revisão do registro e a release do pacote permanece imutável.
- Referências são escolhidas por pacote/release declarada, categoria, registro e revisão exatos. O endereço qualificado é montado pela interface. A validação confere referências no pacote atual, em dependências disponíveis e no pacote SRD. Referência ausente, categoria divergente, revisão divergente ou dependência não declarada bloqueiam a importação/salvamento. Excluir um registro com referências internas é bloqueado.
- Ao revisar um registro, as referências internas pinadas à revisão anterior são atualizadas. Registros dependentes que mudam por essa atualização também recebem nova revisão; a atualização se propaga a seus consumidores internos.
- Importar lê um pacote v1 exportado, valida até 3 MiB e acrescenta seus registros ao rascunho aberto. Campos e relações são copiados integralmente; referências internas passam a apontar para o pacote de destino e dependências externas exatas são mantidas. IDs duplicados, conflitos de release, dados estruturais inválidos e alvos quebrados rejeitam a operação sem alterar o rascunho. Exportar usa a validação e o round-trip já existentes da V04-01.
- O SRD segue em consulta somente leitura e não é copiado para a biblioteca pessoal. Conteúdo salvo continua local e não é ativado; efeitos declarados são preservados sem edição/execução, aguardando o editor da DSL V04-03.
- A composição funcional mantém tokens roxos e dourados da interface, alvos de foco, controles de pelo menos 44 px, layout móvel e `prefers-reduced-motion`.

## Validação e evidências

- Testes focados da V04-02: **4 arquivos, 14 testes aprovados**. Cobrem categorias, campos aninhados, CRUD, revisão e atualização de pins, bloqueio de exclusão, importação com remapeamento, round-trip salvar/reabrir/exportar e rejeição de referências quebradas.
- Suíte completa: `npm.cmd test -- --watch=false` — **106 arquivos e 931 testes aprovados**.
- E2E real: `node tools/v04-02-content-records-e2e.cjs` — criação e referência entre registros, bloqueio de exclusão, salvamento, fechamento/reabertura, exportação/importação e remapeamento para a identidade do pacote de destino passaram. Sem erros de console, de página ou de requisição.
- Responsividade validada sem overflow em 1440×1000, 768×1024, 390×844 e 320×800, na lista e no formulário avançado. Foco por teclado e movimento reduzido também foram exercitados.
- Axe/WCAG 2.2: **5 estados verificados sem violações** (lista, editor salvo, formulário avançado, biblioteca móvel com movimento reduzido e formulário móvel com movimento reduzido).
- Capturas reais e relatório Playwright: `artifacts/v04-02/`. Build Pages: `npm.cmd run build:pages -- --output-path dist/v04-02-pages`.
- `git diff --check` e validação UTF-8 foram executados nos arquivos desta entrega; sem erros.

## Limites e isolamento

A importação desta etapa combina **registros** de um pacote exportado com o pacote já aberto; ela não instala nem cria uma entrada na biblioteca para o pacote de origem. A instalação/importação integral de pacotes permanece na V04-08. Não houve alteração no schema v1, no serviço comum da biblioteca, nas rotas, no SRD ou nos arquivos sob responsabilidade de V04-03/V04-07. As mudanças ficaram em `content-pack-library-page.*`, nos novos componentes e helpers `record-*`, nos testes e neste registro.
