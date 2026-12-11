# Investigação e dedução — F14-B

## Domínio

`src/engine/adventure/investigation.ts` é um motor TypeScript puro. O mistério `mystery.hollow-bell` guarda no `AdventureInvestigationProgress` as pistas descobertas, a origem e o comando que as revelou, tentativas de dedução, consequência atual e marcador de resolução. O contrato contém apenas dados JSON e pode ser validado depois de `JSON.stringify`/`JSON.parse`.

O diário só enumera IDs presentes em `clueIds`. `recordInvestigationEvidence` confere o vínculo entre pista e tipo de origem (flag de diálogo, ação de objeto ou teste/alvo/perícia), registra a primeira origem e evita duplicação. O runtime também exige que explorações tenham evento de sucesso validado e que testes sejam resolvidos com `resolveD20Test` de F03-C. Um teste fracassado é registrado sem consumir a pista; novo comando pode tentar outra vez.

## Pistas do mistério

| Pista | Pergunta | Fontes disponíveis |
|---|---|---|
| `witness-without-shadow` | Identidade | aviso da Guia; investigar o Altar Lunar; Intuição com a Guia |
| `name-erased-at-vigil` | Identidade e motivação | relato do Guardião; abrir o sarcófago; Investigação no sarcófago |
| `names-kept-in-silence` | Motivação | aviso do Guardião; Intuição com o Guardião |
| `bell-below-roots` | Localização | relato da Guia; Arcanismo no Altar Lunar |
| `resonance-toward-coffin` | Localização | ativar o Altar Lunar; Arcanismo no Altar Lunar |
| `guide-at-the-clearing` | Identidade | conversar com a Guia |

Os alvos de perícia e CDs ficam em `INVESTIGATION_CHECKS`. Cada alvo exige ator vivo e capaz, fora de combate, na cena correta, a até 5 pés e com linha de visão desobstruída. O fluxo usa atributos, bônus de proficiência e concessões de perícia do personagem. Fontes alternativas evitam que uma falha isolada impeça a resolução.

## Hipóteses e consequência

Identidade, motivação e localização só oferecem opções cujos requisitos apontam para pistas já encontradas. A hipótese verdadeira combina `nameless-echo`, `reclaim-name` e `crypt-sarcophagus`. Uma dedução incompatível grava `echo-alerted`, mantém pistas e permite correção; a conclusão correta grava `echo-dispersed` e `resolved: true`. Repetição da mesma chave reproduz o resultado sem reaplicar efeitos; chave reaproveitada para hipótese diferente é rejeitada.

`AdventureRuntimeState.investigation` faz parte do runtime versionado, do ledger de eventos e da validação serializável. A interface do tabuleiro apresenta diário, fontes, categorias, progresso, tentativas e consequência em mensagens acessíveis; o estado das consequências muda as ações permitidas (a falha permite rever, a solução encerra novas tentativas). A operação real de gravar campanha no navegador e retomar após reload continua sendo F18-A.

Na F17-A, somente a dedução correta emite a recompensa de investigação (`investigation:mystery.hollow-bell:resolved`) e completa o objetivo `objective:mystery.hollow-bell:completed`. Os IDs são aplicados ao ledger persistido de XP do personagem; o objetivo também concede 500 CP e a bolsa de componentes pelos ledgers idempotentes de economia e inventário. A acusação incorreta não recompensa nem consome o direito de concluir mais tarde.

## Validação e limites

- Specs: `investigation.spec.ts` e `investigation-runtime.spec.ts`; também `dialogue-runtime.spec.ts` e `adventure-board-page.spec.ts` cobrem as integrações.
- Browser Chromium: mistério completo nos viewports 1440×960 e 390×844; coleta de quatro pistas, serialização JSON do runtime, dedução incorreta recuperável e dedução correta. Não houve erros de página nem overflow horizontal.
- Evidências: `artifacts/f14b-journal-first-clue-desktop.png`, `artifacts/f14b-journal-wrong-deduction-desktop.png`, `artifacts/f14b-mystery-resolved-desktop.png` e as respectivas capturas `-mobile.png`.
- O conteúdo é um mistério obrigatório único nas duas cenas estáticas existentes. Não existe editor de mistérios, save automático de campanha nem catálogo de conclusões; F16-A adicionará a missão completa e F18-A a persistência de campanha.
