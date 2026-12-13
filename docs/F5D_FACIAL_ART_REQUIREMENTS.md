# Fase 5D — arte necessária para integração facial

## Estado em 2026-12-13

A integração está bloqueada pela ausência de arte facial aprovada e compatível com a base masculina atual. Nenhum PNG, registro de catálogo ou comportamento de personagem foi alterado nesta fase.

Os componentes faciais atuais são o conjunto antigo, sem uma mestra aprovada. Os estudos completos da Fase 5A têm 1254 × 1254 px, não estão registrados na base e não foram aprovados. A extração da Fase 5B também não está registrada. O desenho facial SVG da Fase 5C foi rejeitado pela qualidade artística e não deve ser reutilizado. A categoria Maquiagem no editor continua sendo um espaço vazio, sem arte ou aparência persistida.

## Imagem recebida após o diagnóstico inicial

A nova imagem apresenta um personagem masculino de corpo inteiro com rosto desenhado. Ela pode orientar a revisão da qualidade visual, mas não é uma camada facial pronta para a base atual: inclui o corpo inteiro, enquanto a Fase 5D proíbe substituir as bases; aproveitar somente o rosto exigiria recortá-lo e registrá-lo; e a imagem não fornece as camadas ou máscaras necessárias para recolorir íris, delineador, sobrancelhas e batom de forma independente. Por isso, não foi adicionada ao catálogo nem transformada em componentes.

Um close-up masculino enviado depois mostra cabeça e pescoço em três quartos, com cel shading, e é visualmente compatível como proposta de rosto completo para revisão. Porém, o PNG não chegou ao workspace: `docs/f5d-art-review/rosto-masculino-completo.png` não existe, então não foi possível inspecionar seus pixels, dimensões ou alfa, nem registrá-lo no Estúdio. A imagem anexada também não inclui fonte em camadas ou máscaras separadas; esses arquivos continuam necessários para personalização independente. Não se presume aprovação visual apenas pelo recebimento da imagem.

## Entrega mínima para o primeiro rosto

Produzir somente a primeira composição masculina. Usar como referência fixa `public/assets/miniatures/components/body/humanoid-masculine-faceless.png` e as âncoras existentes no Estúdio. Não alterar a base corporal, copiar partes da prancha de referência, adaptar os rostos antigos ou esticar peças para ajustar o encaixe.

Entregar os arquivos abaixo em `docs/f5d-art-review/`. Os nomes servem para identificar a entrega e não são opções de catálogo. Todos os PNGs devem ter canvas transparente de 1024 × 1024 px, mesma origem e registro da base:

| Arquivo | Conteúdo |
| --- | --- |
| `rosto-masculino-completo.png` | Composição mestra completa para revisão visual, com olhos, sobrancelhas, nariz e boca no estilo anime com cel shading e perspectiva de três quartos. Não entra no catálogo antes da aprovação. |
| `rosto-masculino-camadas.<formato-nativo>` | Fonte editável da mesma composição, com olhos estruturais, íris, pupilas, escleras, reflexos, sobrancelhas, nariz e boca em grupos separados. A pele deve permanecer transparente sobre a base; se a arte incluir pixels de pele, incluir `mascara-pele-masculina.png`. |
| `olhos-estruturais-masculinos.png` | Desenho estrutural completo, sem delineador inseparável do contorno anatômico. |
| `mascara-iris-masculina.png` | Máscara que cubra apenas as íris, sem pupilas, escleras ou reflexos. |
| `delineador-masculino.png` | Camada independente de maquiagem, limitada ao delineado. |
| `mascara-delineador-masculino.png` | Máscara de cor que cubra apenas o delineador. |
| `sobrancelha-esquerda-masculina.png` e `sobrancelha-direita-masculina.png` | Sobrancelhas separadas e registradas, compatíveis com a composição mestra. |
| `mascara-sobrancelha-esquerda-masculina.png` e `mascara-sobrancelha-direita-masculina.png` | Máscaras de cor das sobrancelhas correspondentes. |
| `nariz-masculino.png` | Nariz registrado e compatível com a composição mestra. |
| `boca-natural-masculina.png` | Boca com cor natural, contorno, sombras, reflexos e, quando visíveis, interior e dentes. |
| `mascara-batom-masculina.png` | Máscara restrita às superfícies dos lábios superior e inferior. No arquivo editável, essas duas superfícies permanecem em grupos separados do contorno, sombras, reflexos, interior da boca e dentes. |

A composição natural da boca precisa continuar correta quando não houver batom. O delineado não pode cobrir ou substituir a linha anatômica essencial das pálpebras.

Os arquivos de produção devem preservar a composição da prancha mestra. Não é necessário produzir cabelo para a primeira revisão, que pode seguir a referência sem penteado. Se um penteado for incluído, entregar sua camada registrada para esta base com bico de viúva; dividir frente e trás quando a sobreposição exigir.

## Integração após a aprovação

Depois da aprovação visual, registrar apenas as camadas disponíveis nas categorias existentes e as respectivas máscaras pelo Estúdio de Assets, usando âncoras e o compositor compartilhado. A primeira disponibilidade fica limitada à base masculina e às artes efetivamente entregues. Não ampliar o catálogo para as bases feminina ou andrógina antes de receber arte compatível.

O delineador e o batom devem permanecer camadas recoloríveis independentes, sem afetar os traços estruturais. A ausência do delineador deve preservar os contornos dos olhos; a máscara do batom não deve cobrir contorno, sombra, reflexo, dentes ou interior da boca. Reutilizar a máscara de pele masculina existente em `public/assets/miniatures/components/masks/f3/skin-humanoid-masculine-masculine.png` quando a arte facial não introduzir pele própria.

Até a chegada desses arquivos, não há arte para capturar ou validar no navegador. Não foram executados testes automatizados nem build, pois não houve implementação de código. Não houve publicação.
