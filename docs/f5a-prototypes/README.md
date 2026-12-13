# Fase 5A — propostas faciais experimentais

Este diretório contém estudos gerados para revisão artística e um teste de extração de camada. Nenhum arquivo daqui foi cadastrado como opção do personagem ou aprovado para publicação.

## Estudos completos

| Proposta | Arquivo | Canvas | Limite alfa visível |
| --- | --- | --- | --- |
| Clássica | `classic-complete-face.png` | 1254 × 1254 | x=178..1071, y=65..1142 |
| Expressiva | `expressive-complete-face.png` | 1254 × 1254 | x=182..1109, y=67..1142 |
| Marcante | `bold-complete-face.png` | 1254 × 1254 | x=199..1085, y=82..1147 |

As três imagens são estudos de cabeça completa, com cabelo, pele, pescoço e elementos faciais integrados. A linguagem visual aproxima-se da referência fornecida, mas esses estudos não foram compostos nas bases masculina, feminina ou andrógina e não substituem as camadas independentes necessárias.

## Teste de extração

`classic-mouth-layer-unregistered.png` é uma tentativa de gerar apenas a boca com transparência, usando o estudo clássico como referência de estilo e a base masculina faceless como referência de registro. O resultado tem canvas de 1254 × 1254 e alfa visível entre x=738..843, y=690..721 (106 × 32 px). A ferramenta não preservou as dimensões nem o posicionamento do molde 1024 × 1024. Portanto, a camada não pode ser registrada com as âncoras existentes sem reposicionamento estimado e não serve para máscara de batom validada.

## Estado e próximo passo artístico

- Não há conjunto completo separado em olhos, sobrancelhas, nariz e boca para nenhuma das três bases.
- Não há máscara de superfície labial validada, nem captura de composição de batom.
- A categoria existente `Maquiagem` permanece sem novas opções; os assets anteriores permanecem intactos para compatibilidade.
- A causa da pendência é o registro inconsistente da saída raster gerada: a imagem de componente não respeita o canvas anatômico de referência. Não foi aplicado redimensionamento ou deformação para encobrir essa incompatibilidade.
- As propostas completas podem servir para comentário de direção artística. Para integração, a produção externa precisa fornecer uma mestra por base no canvas transparente de 1024 × 1024, e então exportar olhos, sobrancelhas, nariz e boca em camadas alinhadas. Para batom, a boca precisa separar contorno, preenchimentos labiais, sombras/luzes e interior/dentes quando presentes, junto de máscara correspondente aos preenchimentos. O formato de catálogo existente aceita máscaras de cor por asset e base.

Antes da expansão de catálogo ou disponibilidade, compor cada proposta nas três bases, inspecionar corpo inteiro e retrato no Chromium e validar tons de pele, expressões, cinco cores de batom, limites da máscara, contornos, sombras, reflexos e alfa. Esta etapa ainda não foi executada porque não existe camada registrada validável.

## Captura de referência do catálogo atual

O Estúdio existente foi aberto no Chromium para as três bases, sem indicadores de âncora, e não reportou erros de página. As capturas reais do catálogo atual estão em `artifacts/f5a-validation/` (`*-corpo-inteiro.png`, `*-retrato-rosto.png`, `*-cards-olhos.png`). Elas documentam o ponto de partida e não são apresentadas como validação dos novos estudos. O roteiro reproduzível está em `tools/capture-f5a-current-catalog.cjs`.
