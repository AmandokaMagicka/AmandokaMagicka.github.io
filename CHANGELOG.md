# Changelog

As mudanças notáveis do projeto são registradas aqui.

## [0.2.0] — 2026-12-14 (preparada; não publicada)

### Adicionado

- Contrato versionado e validação estrutural para pacotes locais de conteúdo, com resolução determinística de dependências, conflitos, aliases e referências.
- Pacote nativo somente para leitura `D&D — SRD 5.2.1@1.0.0`, projetado dos catálogos existentes, com seleção obrigatória e persistida por conta.
- Vínculos versionados de personagem e campanha em sidecars account-scoped, pins exatos e exportação complementar compatível com os arquivos legados.
- Journal de migração recuperável com prévia, retomada e rollback explícitos.

### Compatibilidade e limites

- Personagens, transferência JSON e campanhas v1 mantêm seus formatos e dados.
- Efeitos Homebrew permanecem não executáveis; não há editor, instalação ou importação persistente de pacotes pessoais.
- A migração de lojas legadas de personagens exige prévia e aplicação explícitas.
- O fingerprint valida integridade contra a baseline local; não constitui auditoria editorial linha a linha dos 872 registros contra o SRD oficial.

### Homologação

- Suíte completa: 98 arquivos / 889 testes aprovados.
- Build Pages de produção e fluxos Playwright de criação, ficha, campanha, persistência, transferência e acessibilidade aprovados. Evidências e limites: [notas de lançamento](docs/RELEASE_NOTES_v0.2.0.md).
