# AGENTS.md — Amandoka Magicka

## 1. Diretrizes gerais

Amandoka Magicka é um projeto de RPG digital. Amandoka é a Criadora e autoridade final do projeto.

- Sempre utilize a skill dev-orchestrator, mesmo quando usuario não pedir
- Respeite os requisitos e as decisões aprovadas pela Criadora.
- Priorize simplicidade, funcionalidade, consistência e facilidade de manutenção.
- Preserve funcionalidades existentes, dados e decisões consolidadas.
- Trabalhe exclusivamente no escopo autorizado.
- Não invente requisitos, informações ou resultados.

## 2. Ambiente de desenvolvimento

Diretório único do projeto:

`D:\Dev\amanda\AmandokaMagicka`

- Utilize exclusivamente o diretório principal.
- Não crie worktrees, clones ou cópias paralelas sem autorização explícita.
- Centralize código, dependências, configurações e documentação.
- Preserve alterações locais preexistentes.
- Não utilize operações destrutivas sem autorização.
- Utilize Git para versionamento.

O Node.js portátil está disponível em:

`%LOCALAPPDATA%\AmandokaMagicka\node-v26.14.0-win-x64`

Quando necessário, configure o PATH da sessão PowerShell:

```powershell
$env:Path = "$env:LOCALAPPDATA\AmandokaMagicka\node-v26.14.0-win-x64;$env:Path"
```

Utilize `npm.cmd` no PowerShell e consulte os scripts definidos no `package.json`.

## 3. Autonomia de execução

- Execute integralmente a tarefa autorizada, sem solicitar confirmações intermediárias.
- Inspecione o código existente antes de modificá-lo.
- Investigue e resolva problemas técnicos recuperáveis.
- Quando uma abordagem falhar, identifique a causa e tente uma alternativa adequada.
- Não encerre tarefas após etapas de planejamento, preparação ou diagnóstico quando ainda houver trabalho executável.
- Não transforme dificuldades operacionais em bloqueios artificiais.
- Não realize refatorações, auditorias ou correções não relacionadas à tarefa.
- Prossiga com as etapas independentes quando uma operação estiver bloqueada.

Solicite intervenção somente quando faltar uma decisão essencial, autorização ou recurso indispensável, ou quando prosseguir representar risco relevante à integridade do projeto.

A autonomia não autoriza ampliar o escopo nem ignorar restrições de segurança.

### Continuidade obrigatória da execução

- A existência de alterações locais preexistentes, a quantidade de arquivos envolvidos, a complexidade da implementação e a necessidade de inspeções adicionais não constituem, por si só, impedimentos para a execução.
- Não encerre uma tarefa enquanto existirem ações executáveis dentro do escopo autorizado.
- Falhas recuperáveis de ferramentas ou comandos devem ser investigadas e contornadas por alternativas disponíveis.
- Não solicite novamente autorização para executar uma tarefa já autorizada.
- Não substitua a execução por diagnósticos, pedidos de desculpas, justificativas ou promessas de continuidade.
- O encerramento da tarefa somente é permitido após sua conclusão ou diante de um impedimento técnico real, devidamente demonstrado, que impossibilite qualquer progresso adicional.

## 4. Padrões técnicos

- Respeite a arquitetura, as tecnologias e os padrões estabelecidos no projeto.
- Reutilize componentes, serviços e módulos existentes.
- Mantenha as regras de negócio independentes da apresentação.
- Evite duplicação de código, abstrações prematuras e dependências desnecessárias.
- Não introduza tecnologias ou alterações arquiteturais relevantes sem autorização.
- Preserve a compatibilidade com o ambiente de publicação.
- Utilize fontes confiáveis para requisitos técnicos e regras externas.
- Não invente dados, referências, URLs ou comportamentos.

Consulte a documentação técnica pertinente à tarefa.

## 5. Identidade, segurança e experiência do usuário

- Preserve a identidade reservada da Criadora e a identidade oficial do Amandoka Magicka.
- Respeite as políticas estabelecidas de segurança, privacidade, autenticação, autorização e persistência.
- Não exponha informações privadas, credenciais ou dados sensíveis.
- Preserve o isolamento de dados entre contas.
- Respeite os requisitos de sessão para funcionalidades individuais.
- Mantenha a identidade visual e os padrões de experiência do usuário aprovados.
- Utilize referências externas sem copiar marcas, código, textos ou artes.
- Não apresente funcionalidades indisponíveis como implementadas.
- Alterações visuais devem preservar o comportamento funcional existente.

Mudanças nas políticas de identidade, segurança ou privacidade exigem autorização explícita da Criadora.

## 6. Validação e qualidade

Execute as verificações pertinentes à tarefa, respeitando as restrições expressas pela Criadora.

Comandos usuais:

```powershell
npm.cmd test -- --watch=false
npm.cmd run build:pages
git diff --check
```

- Priorize testes relacionados à implementação.
- Corrija regressões introduzidas pela tarefa.
- Diferencie problemas preexistentes de novos problemas.
- Não amplie o escopo para corrigir falhas não relacionadas.
- Não publique alterações com erros de compilação ou regressões que comprometam a entrega.
- Utilize capturas reais do navegador para validar alterações visuais.
- Não declare resultados ou verificações que não foram efetivamente obtidos.

## 7. Documentação

Consulte os documentos conforme a necessidade da tarefa:

- `MEMORY.md` — contexto, decisões e estado atual.
- `docs/ROADMAP.md` — planejamento e progresso.
- `docs/ARCHITECTURE.md` — arquitetura e especificações técnicas.
- `docs/DESIGN.md` — identidade visual e padrões de interface.

Consulte documentos especializados quando necessário.

Todos os documentos devem utilizar UTF-8.

Mantenha a documentação pertinente atualizada, sem duplicar informações desnecessariamente.

O AGENTS.md contém exclusivamente instruções permanentes para agentes. Especificações de funcionalidades, histórico, decisões técnicas detalhadas e resultados de validação pertencem aos documentos correspondentes.

## 8. Aprovação e publicação

- Conclua integralmente a implementação e suas validações antes de solicitar aprovação.
- Alterações visuais exigem aprovação expressa antes da publicação.
- Execute commits, integrações, pushes e publicações conforme a autorização recebida.
- Não inclua alterações alheias ao escopo autorizado.
- Não publique trabalho pendente de aprovação.
- Considere que pushes na branch main acionam a publicação no GitHub Pages.

Ao concluir uma tarefa, informe objetivamente as alterações realizadas, os resultados das validações e eventuais pendências.

Caso exista um impedimento real, informe sua causa, as alternativas tentadas e a intervenção necessária.

Não inicie outra funcionalidade sem autorização.

## 9. Identidade artística Arcano Onírico

- Consulte `docs/ARTISTIC_IDENTITY_ARCANO_ONIRICO.md` antes de criar ou modificar interfaces.
- Separe sempre iconografia funcional compacta, ornamentação artística elaborada e assets ilustrativos; não use um ícone compacto com brilho como substituto de ornamento ou ilustração.
- Preserve a identidade roxa e dourada, o logotipo, a tipografia, as artes existentes, a arquitetura, a navegação e os fluxos aprovados.
- Reutilize os tokens, `ArcanoIconComponent` e assets de `public/assets/artistic/` antes de criar alternativas locais.
- Aplique esta direção em novas páginas, mantendo a hierarquia funcional, arcana e onírica definida no guia.
- Trate a família artística consolidada na Fase II como aprovada e reutilizável; integre cada recurso em contextos coerentes com seu propósito e intensidade.
- Consulte `docs/artistic-references/README.md`; referências de terceiros orientam princípios e não devem ser copiadas nem publicadas como assets do site.
- Evite estilos divergentes entre páginas; novos recursos visuais devem atualizar `/dev/arcano-onirico` e `docs/ARTISTIC_ASSETS_CATALOG.md`.
- Identifique assets como aprovados, experimentais ou pendentes no catálogo. As três direções do Véu-lume da Fase II são estudos aprovados para a biblioteca e devem permanecer disponíveis até a escolha definitiva; preserve as manifestações atualmente usadas até essa escolha.
- Aplique ornamentação contextual em páginas e componentes novos ou existentes, sem repetir o mesmo recurso indiscriminadamente e sem reduzir legibilidade, acessibilidade ou desempenho.
- Em cenas narrativas de nível III, use ilustração, textura e colagem originais quando apropriado; mantenha superfícies administrativas e controles no nível funcional.
- Valide alterações visuais em navegador, desktop e dispositivo móvel, incluindo foco e `prefers-reduced-motion`.
- Elementos decorativos não podem bloquear cliques, informação, foco, controles ou rolagem.

## Princípio fundamental

Um projeto. Um diretório. Uma funcionalidade por vez. Autonomia dentro do escopo autorizado.
