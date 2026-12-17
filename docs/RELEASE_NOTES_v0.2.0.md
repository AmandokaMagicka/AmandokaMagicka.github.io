# Amandoka Magicka v0.2.0 — notas de lançamento

**Estado:** preparada para revisão/autorização final em 14/12/2026; não publicada.

## Resumo

A V0.2 estabelece a base local de pacotes de conteúdo versionados sem reescrever os formatos de personagem e save da V0.1. O pacote padrão D&D 2024/SRD 5.2.1 continua pronto para uso e recebe identidade, resolução, seleção e vínculos explícitos. A aplicação e a documentação foram homologadas sem commit, tag, push ou publicação.

## Entregas

- Contrato de pacote v1, pré-validação de dados/caminhos e resolução determinística de dependências, referências qualificadas, aliases e conflitos.
- Pacote nativo `D&D — SRD 5.2.1@1.0.0`, derivado em memória dos 15 catálogos locais, com 872 registros e 12 relações. Os IDs globais existentes continuam reconhecidos.
- Seleção SRD obrigatória por padrão, persistida por conta; seleção inválida não substitui o estado anterior.
- Sidecars versionados para vínculos de personagem e campanha, pins exatos, resolução/diagnóstico e transferência complementar.
- Journal account-scoped com prévia, validação anterior à gravação, recuperação, retomada e rollback explícitos.
- Preservação dos formatos de personagem, transferência e campanha v1 e da projeção legada sem gravação automática.

## Validação de release

- `npm.cmd test -- --watch=false`: 98 arquivos e 889 testes aprovados.
- `npm.cmd run build:pages`: compilação de produção aprovada; chunks iniciais de 436,19 kB JS e 114,77 kB CSS, sem avisos de compilação.
- `npm.cmd run test:e2e:creator`: conta local, fluxo de criação, revisão, biblioteca, teclado, Axe e exportação/importação JSON.
- `npm.cmd run test:e2e:sheet`: seis larguras (320, 390, 768, 1024, 1440 e 1920 px), painéis da ficha, foco/teclado, persistência de ações e round-trip JSON; sem overflow ou violações Axe nos estados auditados.
- `npm.cmd run test:e2e:f00`: campanha em 1024 e 390 px com exploração, investigação, combate por teclado, salvamento/reload, recompensa e progressão; editor de miniatura em ambos os viewports, transferência JSON e exportação PNG com/sem moldura. Axe sem violações nos estados percorridos e fluxo com `prefers-reduced-motion`.
- Specs de baseline, schema, aliases, validação, resolver, pacote SRD, seleção ativa, vínculos, migração e journal estão incluídas na suíte completa.

As capturas Playwright são artefatos locais ignorados em `artifacts/`. O build de produção foi gerado em `dist/` para revisão; sua inclusão no Git depende do fluxo de publicação do projeto.

## Limitações conhecidas

- Os fingerprints SHA-256 demonstram integridade/reprodutibilidade em relação à baseline local e paridade da projeção com `public/data`. Não foi feita auditoria editorial/mecânica linha a linha dos 872 registros contra o documento SRD oficial.
- Pacotes pessoais podem ser validados e resolvidos em memória, mas ainda não têm instalação/importação persistente, inventário entre sessões ou interface de gerenciamento.
- A declaração de efeitos é somente dado: conteúdo Homebrew não altera mecanicamente personagens nem combates e permanece `mechanicallyExecutable: false`.
- O personagem e a campanha continuam nos contratos v1. Vínculos são sidecars e a migração da loja legada de personagens exige prévia e confirmação explícitas.
- Migrações entre abas/contextos dependem de Web Locks; não há sincronização remota nem autenticação remota.
- A checagem de acessibilidade cobre os estados dos fluxos automatizados, não todas as páginas e combinações possíveis.

## Critérios de homologação

872 registros/15 categorias, fingerprints, identidades/aliases/dependências, seleção e ativação, vínculos versionados, compatibilidade v1, migração/rollback/isolamento e bloqueio mecânico Homebrew estão aprovados dentro dos limites descritos. A baseline e os resultados individuais ficam em [V02_COMPATIBILITY_BASELINE.md](V02_COMPATIBILITY_BASELINE.md); o registro completo está na [atualização V02-10 do roadmap pós-MVP](POST_MVP_ROADMAP.md).

**Aptidão:** tecnicamente apta para publicação após autorização final aplicável. Nenhuma publicação foi realizada nesta etapa. A próxima tarefa oficial do roadmap é **V03-01 — Levantar fricções na jornada padrão**.
