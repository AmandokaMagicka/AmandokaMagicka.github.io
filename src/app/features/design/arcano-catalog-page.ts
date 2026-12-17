import { Component } from '@angular/core';
import { ARCANO_ICON_NAMES, ArcanoIconComponent } from '../../shared/components/arcano-icon/arcano-icon';
import { PersonalArcaneSealComponent } from '../../shared/components/personal-arcane-seal/personal-arcane-seal';
import { TarotCardArt, TarotCardComponent } from '../../shared/components/tarot-card/tarot-card';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';

@Component({
  selector: 'app-arcano-catalog-page',
  standalone: true,
  imports: [ArcanoIconComponent, PersonalArcaneSealComponent, TarotCardComponent, PageHeaderComponent],
  template: `
    <main class="arcano-catalog" aria-labelledby="catalog-title">
      <app-page-header headingId="catalog-title" eyebrow="BIBLIOTECA OFICIAL · REPERTÓRIO APROVADO" title="Arcano Onírico" description="Uma biblioteca visual do Amandoka Magicka: símbolos funcionais, ornamentação original e artes ilustrativas, cada qual no contexto em que funciona melhor.">
        <div page-header-meta class="approval-legend" aria-label="Estados de aprovação dos recursos">
          <span class="status status--approved">Aprovado · biblioteca permanente</span>
          <span class="status status--experimental">Estudo · em avaliação</span>
          <span class="status status--pending">Seleção final pendente</span>
        </div>
      </app-page-header>

      <nav class="catalog-index" aria-label="Categorias do catálogo">
        @for (category of categories; track category.id) {
          <a [href]="'#' + category.id">{{ category.label }}</a>
        }
      </nav>

      <section id="brand-lettering" aria-labelledby="catalog-brand-lettering">
        <header><p class="eyebrow">ASSINATURA DA MARCA · ARTE OFICIAL APROVADA</p><h2 id="catalog-brand-lettering">Lettering oficial Amandoka Magicka</h2><p>Arte tipográfica oficial em PNG transparente, aplicada diretamente e preservada sem alterações. A amostra apresenta a proporção original junto ao emblema oficial.</p></header>
        <figure class="brand-specimen">
          <img class="brand-specimen-emblem" src="/assets/brand/arcane-emblem.png" alt="" aria-hidden="true" />
          <img class="brand-specimen-lettering" src="/assets/brand/amandoka-lettering.png" alt="" aria-hidden="true" />
          <figcaption><span class="status status--approved">Arte oficial aprovada</span><span>PNG original preservado · proporção mantida · emblema oficial inalterado</span></figcaption>
        </figure>
      </section>

      <section id="palette" aria-labelledby="catalog-colors">
        <header><p class="eyebrow">TOKENS COMPLEMENTARES</p><h2 id="catalog-colors">Paleta</h2><p>O roxo continua dominante. Rosa e carmesim aparecem como acentos florais ou paranormais; dourado sustenta metais e hierarquia.</p></header>
        <div class="color-grid">
          @for (color of colors; track color.hex) {
            <figure class="color-chip"><span [style.backgroundColor]="color.hex"></span><figcaption><strong>{{ color.name }}</strong><code>{{ color.hex }}</code><small>{{ color.use }}</small></figcaption></figure>
          }
        </div>
      </section>

      <section id="functional-icons" aria-labelledby="catalog-icons">
        <header><p class="eyebrow">ESTÁVEL · CONTROLES E FERRAMENTAS</p><h2 id="catalog-icons">Ícones funcionais</h2><p>O sprite compacto aprovado permanece a escolha para menus, filtros, botões, estados e controles. O brilho de ênfase existente não substitui arte ornamental.</p></header>
        <div class="icon-grid">
          @for (icon of icons; track icon) {
            <figure class="icon-card"><app-arcano-icon [name]="icon" /><figcaption>{{ icon }}</figcaption></figure>
          }
        </div>
      </section>

      <section id="ornamentation" aria-labelledby="catalog-ornamentation">
        <header><p class="eyebrow">BIBLIOTECA ARTÍSTICA · USO CONTEXTUAL</p><h2 id="catalog-ornamentation">Ícones ornamentados e ornamentação artística</h2><p>Curvas, volumes, preenchimentos, folhagens e geometria ritualística têm uma linguagem própria. A biblioteca preserva as peças para composições específicas; sua presença aqui não implica aplicação automática nas páginas.</p></header>
        <div class="comparison-grid">
          <article class="comparison-card">
            <span class="status status--approved">Aprovado</span>
            <div class="comparison-art comparison-art--icon"><app-arcano-icon name="soul-jewel" /><app-arcano-icon name="rose-rosette" /></div>
            <h3>Compacto · interface</h3><p>Dois símbolos claros para ações e navegação, sem excesso de detalhe.</p>
          </article>
          <article class="comparison-card">
            <span class="status status--approved">Aprovado · ornamentação vetorial</span>
            <div class="comparison-art"><img src="/assets/artistic/frames/portrait-florid.svg" alt="Moldura Art Nouveau com rosas em camadas, arabescos e joias nas bordas" loading="lazy" /></div>
            <h3>Ornamentação · moldura Art Nouveau</h3><p>Curvas, flores em camadas e metais gravados formam uma borda artística.</p>
          </article>
          <article class="comparison-card">
            <span class="status status--approved">Aprovado · ilustração</span>
            <div class="comparison-art"><img src="/assets/artistic/reliquaries/amethyst-moth-reliquary.png" alt="Relicário ilustrado com cristal de ametista facetado em armação dourada" loading="lazy" /></div>
            <h3>Ilustração · objeto mágico</h3><p>Volume, reflexos e profundidade são preservados em uma arte raster transparente.</p>
          </article>
          <article class="comparison-card comparison-card--living-seal">
            <span class="status status--experimental">Experimental · adaptação ao painel</span>
            <div class="comparison-art comparison-art--living-seal"><app-personal-arcane-seal /></div>
            <h3>Selo Arcano Onírico</h3><p>Arte ilustrada em camadas, com névoa, correntes orgânicas, geometria ritualística e o símbolo institucional preservado.</p>
          </article>
        </div>
      </section>

      <section id="personal-panel" aria-labelledby="catalog-personal-panel">
        <header><p class="eyebrow">ASSETS GERADOS PARA ESTA COMPOSIÇÃO · EXPERIMENTAL</p><h2 id="catalog-personal-panel">Painel pessoal · peças artísticas</h2><p>Artes independentes de paisagem, selo, energia, névoa, luz, moldura, lua, divisor e acabamento de botão. A imagem completa não substitui o conteúdo funcional do site; cada peça permanece separada para adaptação responsiva e movimento por camada.</p></header>
        <div class="asset-grid personal-panel-assets">
          @for (asset of personalPanelAssets; track asset.name) {
            <figure class="asset-card">
              <span class="status status--experimental">Experimental · painel pessoal</span>
              <div [class]="'art-preview personal-panel-art-preview personal-panel-art-preview--' + asset.kind">
                <img [src]="asset.path" [alt]="asset.alt" loading="lazy" />
              </div>
              <figcaption><strong>{{ asset.name }}</strong><small>{{ asset.description }}</small></figcaption>
            </figure>
          }
        </div>
      </section>

      <section id="florals" aria-labelledby="catalog-florals">
        <header><p class="eyebrow">ART NOUVEAU · REPERTÓRIO APROVADO</p><h2 id="catalog-florals">Ornamentos florais</h2><p>Rosas abertas e fechadas, ramos e composições de moldura compõem variantes aprovadas para contextos diferentes. Todas continuam disponíveis no catálogo sem aparecer como adornos padrão nas páginas.</p></header>
        <div class="asset-grid floral-grid">
          @for (floral of florals; track floral.name) {
            <figure class="asset-card">
              <span class="status status--approved">Aprovado · biblioteca</span>
              <div class="art-preview"><img [src]="floral.path" [alt]="floral.alt" loading="lazy" /></div>
              <figcaption><strong>{{ floral.name }}</strong><small>{{ floral.use }}</small></figcaption>
            </figure>
          }
        </div>
      </section>

      <section id="dividers" aria-labelledby="catalog-dividers">
        <header><p class="eyebrow">RITMO VISUAL · VARIANTES APROVADAS</p><h2 id="catalog-dividers">Divisórias e marcos</h2><p>Composições horizontais disponíveis para ocasiões específicas, sem uso genérico abaixo de títulos ou entre informações.</p></header>
        <div class="divider-gallery">
          <figure class="asset-card"><span class="status status--approved">Aprovado · biblioteca</span><div class="divider-preview"><img src="/assets/artistic/ornaments/celestial-divider.svg" alt="Divisória celestial com estrela e elos dourados" loading="lazy" /></div><figcaption><strong>Divisória celestial</strong><small>Disponível para uma composição que justifique sua escala.</small></figcaption></figure>
          <figure class="asset-card"><span class="status status--approved">Aprovado · variante floral</span><div class="divider-preview divider-preview--ornate"><img src="/assets/artistic/ornaments/floral-astral-divider.svg" alt="Divisória Art Nouveau com pétalas, arabescos e joia central" loading="lazy" /></div><figcaption><strong>Rosa, arabesco e estrela</strong><small>Disponível para marcos especiais, sem repetição automática.</small></figcaption></figure>
        </div>
      </section>

      <section id="frames" aria-labelledby="catalog-frames">
        <header><p class="eyebrow">ART NOUVEAU · PROPORÇÕES PRESERVADAS</p><h2 id="catalog-frames">Molduras</h2><p>Seis variações dimensionadas para retratos, miniaturas, fichas, relíquias, cartas, conquistas e painéis. Cada amostra contém uma área central neutra para facilitar a leitura da borda.</p></header>
        <div class="asset-grid frame-grid">
          @for (frame of frames; track frame.name) {
            <figure class="asset-card">
              <span class="status status--approved">Aprovado · variante contextual</span>
              <div class="frame-preview" [class.frame-preview--portrait]="frame.shape === 'portrait'" [class.frame-preview--wide]="frame.shape === 'wide'" [class.frame-preview--round]="frame.shape === 'round'" [class.frame-preview--oval]="frame.shape === 'oval'">
                <img [src]="frame.path" alt="" loading="lazy" aria-hidden="true" />
                <span>{{ frame.sample }}</span>
              </div>
              <figcaption><strong>{{ frame.name }}</strong><small>{{ frame.use }}</small></figcaption>
            </figure>
          }
        </div>
      </section>

      <section id="seals" aria-labelledby="catalog-seals">
        <header><p class="eyebrow">SEIS FAMÍLIAS RITUALÍSTICAS · APROVADAS</p><h2 id="catalog-seals">Círculos mágicos e selos</h2><p>Cada selo tem um vocabulário e um ritmo diferentes: filigrana arcana, proteção, corrupção, destino, tempo e manifestação paranormal.</p></header>
        <div class="asset-grid seal-grid">
          @for (seal of seals; track seal.name) {
            <figure class="asset-card">
              <span class="status status--approved">Aprovado · biblioteca</span>
              <div class="art-preview art-preview--seal"><img [src]="seal.path" [alt]="seal.alt" loading="lazy" /></div>
              <figcaption><strong>{{ seal.name }}</strong><small>{{ seal.description }}</small></figcaption>
            </figure>
          }
        </div>
      </section>

      <section id="arcane-jewels" aria-labelledby="catalog-jewels">
        <header><p class="eyebrow">ILUSTRAÇÃO TRANSPARENTE · RELÍQUIAS APROVADAS</p><h2 id="catalog-jewels">Joias arcanas</h2><p>Três núcleos purificados com cristais facetados, metal ornamental, luz interna e silhuetas distintas. São variantes originais para contextos pessoais e narrativos.</p></header>
        <h3 class="subheading">Núcleos purificados <span class="status status--approved">Aprovado · biblioteca</span></h3>
        <div class="asset-grid relic-grid">
          @for (relic of purifiedRelics; track relic.name) { <figure class="asset-card"><div class="art-preview art-preview--relic"><img [src]="relic.path" [alt]="relic.alt" loading="lazy" /></div><figcaption><strong>{{ relic.name }}</strong><small>{{ relic.description }}</small></figcaption></figure> }
        </div>
      </section>

      <section id="corrupted-relics" aria-labelledby="catalog-corrupted-relics">
        <header><p class="eyebrow">CRISTAL FRATURADO · RELÍQUIAS APROVADAS</p><h2 id="catalog-corrupted-relics">Relíquias corrompidas</h2><p>Três vestígios com cores, núcleo e estrutura alterados, mantendo a matéria violeta e o metal dourado como parte da mesma família artística.</p></header>
        <h3 class="subheading subheading--corrupt">Vestígios corrompidos <span class="status status--approved">Aprovado · biblioteca</span></h3>
        <div class="asset-grid relic-grid">
          @for (relic of corruptedRelics; track relic.name) { <figure class="asset-card asset-card--corrupt"><div class="art-preview art-preview--relic"><img [src]="relic.path" [alt]="relic.alt" loading="lazy" /></div><figcaption><strong>{{ relic.name }}</strong><small>{{ relic.description }}</small></figcaption></figure> }
        </div>
      </section>

      <section id="mascots" aria-labelledby="catalog-mascot">
        <header><p class="eyebrow">PERSONAGEM · TRÊS DIREÇÕES APROVADAS</p><h2 id="catalog-mascot">Véu-lume</h2><p>As três propostas e seus pares paranormais ficam disponíveis na biblioteca enquanto a escolha de uma manifestação definitiva permanece em aberto. O desenho atual é mantido até essa decisão.</p></header>
        <div class="current-mascot">
          <span class="status status--approved">Biblioteca atual · preservada</span>
          <div class="current-mascot-grid">
            <figure><img src="/assets/artistic/mascot/lume-moth-gentle.svg" alt="Manifestação comum atual de Véu-lume em SVG" loading="lazy" /><figcaption>Manifestação comum atual</figcaption></figure>
            <figure><img src="/assets/artistic/mascot/lume-moth-paranormal.svg" alt="Manifestação paranormal atual de Véu-lume em SVG" loading="lazy" /><figcaption>Manifestação paranormal atual</figcaption></figure>
          </div>
        </div>
        <div class="proposal-list">
          @for (proposal of mascotProposals; track proposal.name) {
            <article class="proposal-card">
              <header><span class="status status--approved">Aprovado · direção disponível</span><h3>{{ proposal.name }}</h3><p>{{ proposal.concept }}</p></header>
              <div class="mascot-pair">
                <figure><div class="art-preview art-preview--mascot"><img [src]="proposal.common" [alt]="proposal.commonAlt" loading="lazy" /></div><figcaption><strong>Manifestação comum</strong></figcaption></figure>
                <figure><div class="art-preview art-preview--mascot"><img [src]="proposal.paranormal" [alt]="proposal.paranormalAlt" loading="lazy" /></div><figcaption><strong>Manifestação paranormal</strong></figcaption></figure>
              </div>
            </article>
          }
        </div>
      </section>

      <section id="surreal" aria-labelledby="catalog-surreal">
        <header><p class="eyebrow">REPERTÓRIO NARRATIVO · EXPERIMENTAL</p><h2 id="catalog-surreal">Elementos surrealistas</h2><p>Peças independentes para cenas, entidades, investigações e acontecimentos paranormais; a composição de cada página continua no nível de ornamentação apropriado.</p></header>
        <div class="asset-grid surreal-grid">
          @for (asset of surrealAssets; track asset.name) {
            <figure class="asset-card"><span class="status status--approved">Aprovado · uso contextual</span><div class="art-preview"><img [src]="asset.path" [alt]="asset.alt" loading="lazy" /></div><figcaption><strong>{{ asset.name }}</strong><small>{{ asset.use }}</small></figcaption></figure>
          }
        </div>
      </section>

      <section id="textures" aria-labelledby="catalog-textures">
        <header><p class="eyebrow">CAMADAS DE CENA · EXPERIMENTAL</p><h2 id="catalog-textures">Texturas e aplicação em contexto</h2><p>Amostras sobre superfícies reais da interface: fundo violeta-preto, cartão profundo e superfície narrativa. As texturas permanecem leves e subordinadas ao conteúdo.</p></header>
        <div class="surface-grid">
          <figure class="surface-card surface-card--page"><img src="/assets/artistic/surreal/paper-grain.svg" alt="Textura experimental de papel artesanal com grão sutil" loading="lazy" /><figcaption><strong>Fundo de página</strong><small>Preto violeta e gradientes globais atuais.</small></figcaption></figure>
          <figure class="surface-card surface-card--panel"><img src="/assets/artistic/surreal/stained-glass-shards.svg" alt="Fragmentos de vitral aplicados a uma superfície de cartão roxo" loading="lazy" /><figcaption><strong>Painel especial</strong><small>Superfície profunda com fragmentos luminosos discretos.</small></figcaption></figure>
          <figure class="surface-card surface-card--scene"><img src="/assets/artistic/surreal/theatrical-curtain.svg" alt="Padrão teatral recortado sobre fundo narrativo carmesim e violeta" loading="lazy" /><figcaption><strong>Cena paranormal</strong><small>Uso reservado a contexto narrativo existente.</small></figcaption></figure>
        </div>
      </section>

      <section id="motion" aria-labelledby="catalog-motion">
        <header><p class="eyebrow">MOVIMENTO CONTIDO · ACESSÍVEL</p><h2 id="catalog-motion">Animações</h2><p>As páginas combinam atmosfera ambiental discreta com respostas ligadas a estados existentes. Passe o ponteiro, use foco ou ative o selo para comparar as amostras. Constelações, inscrições e geometrias seguem contextos próprios; nenhuma animação altera regras ou conteúdo.</p></header>
        <div class="motion-controls">
          <button type="button" class="motion-reduced-toggle" [attr.aria-pressed]="reducedMotionDemo" (click)="reducedMotionDemo = !reducedMotionDemo">{{ reducedMotionDemo ? 'Encerrar simulação reduzida' : 'Simular movimento reduzido' }}</button>
          <span aria-live="polite">{{ reducedMotionDemo ? 'Prévia estática: sem rotações, deslocamentos ou pulsações.' : 'A preferência do dispositivo também é respeitada automaticamente.' }}</span>
        </div>
        <div class="motion-demo-grid" [class.motion-reduced-demo]="reducedMotionDemo">
          <article class="motion-demo">
            <h3>Selo orbital e inscrições</h3>
            <div class="motion-preview motion-preview--seal"><app-personal-arcane-seal /></div>
            <p>Órbitas lentas, respiração da joia e poeira astral. Hover/foco desperta inscrições; clique libera ondas.</p>
          </article>
          <article class="motion-demo">
            <h3>Formação ritualística</h3>
            <div class="motion-sample" role="img" tabindex="0" aria-label="Roda ritualística em repouso. Passe o ponteiro ou use foco para revelar progressivamente os anéis.">
              <img src="/assets/artistic/ornaments/magic-wheel.svg" alt="" aria-hidden="true" />
              <span>Repouso · foco ou ponteiro para formar</span>
            </div>
            <p>Na mesa de dados, a roda mágica é o único ornamento animado. Sua luz acompanha a intensidade do resultado; naturais 1 e 20 no D20 recebem acentos estáticos.</p>
          </article>
          <article class="motion-demo">
            <h3>Fluxo de recursos mágicos</h3>
            <div class="motion-preview motion-preview--mana" role="img" tabindex="0" aria-label="Indicador de espaços de magia. Passe o ponteiro ou use foco para ver o fluxo ornamental.">
              <div class="motion-resource"><span>Espaços de magia · 3/4</span><i><b></b></i><small>Estado estático até interação</small></div>
            </div>
            <p>Na ficha, a faixa acompanha o valor atual dos espaços; o fluxo é um detalhe breve ao interagir.</p>
          </article>
          <article class="motion-demo">
            <h3>Arcano desperto</h3>
            <div class="motion-preview motion-preview--tarot"><app-tarot-card [art]="motionTarotArt" [compact]="true" /></div>
            <p>Cartas e conquistas recebem um lampejo ornamental ao passar o ponteiro.</p>
          </article>
          <article class="motion-demo">
            <h3>Impacto e convergência</h3>
            <div class="motion-preview motion-preview--impact" role="img" tabindex="0" aria-label="Prévia de impacto arcano; passe o ponteiro ou use foco.">
              <span class="motion-impact-ring" aria-hidden="true"></span><strong>Resultado confirmado</strong>
            </div>
            <p>A mesa usa a onda ao apresentar sucesso ou acerto crítico; confirmações existentes convergem suavemente.</p>
          </article>
          <article class="motion-demo">
            <h3>Ativação rúnica</h3>
              <div class="motion-state-pair" aria-label="Comparação do estado estático e desperto">
              <div class="motion-state"><small>Repouso</small><app-arcano-icon name="soul-jewel" detail="ornate" /></div>
              <div class="motion-state motion-state--awakened" role="img" tabindex="0" aria-label="Exemplo de ativação rúnica; passe o ponteiro ou use foco"><small>Despertar</small><app-arcano-icon name="soul-jewel" detail="ornate" /></div>
            </div>
            <p>O selo desperta por clique; etapas atuais do criador recebem um traço breve ao mudar de estado.</p>
          </article>
          <article class="motion-demo">
            <h3>Constelação de navegação</h3>
            <div class="motion-constellation" role="img" tabindex="0" aria-label="Mapa de estrelas interligadas, com pontos de luz independentes.">
              <i></i><i></i><i></i><i></i><i></i>
            </div>
            <p>Esta amostra demonstra uma constelação em movimento. Na aplicação, o hero mantém sua arte e luz ambiente; a rota ativa é indicada pelo tratamento de navegação existente.</p>
          </article>
          <article class="motion-demo">
            <h3>Inscrição progressiva</h3>
            <div class="motion-inscription" role="img" tabindex="0" aria-label="Inscrição ornamental que se revela ao receber foco ou ponteiro.">
              <span>MAGIA · DESTINO · MEMÓRIA</span>
            </div>
            <p>O perfil desenha sua linha de seção ao selecionar uma aba; o criador revela o título da etapa ativa.</p>
          </article>
        </div>
        <div class="motion-reference">
          <h3>Movimentos e aplicações</h3>
          <ul>
            <li><strong>Selo orbital:</strong> painel pessoal; órbitas lentas, pausadas fora da área visível.</li>
            <li><strong>Ativação rúnica:</strong> selo pessoal por clique; etapas do criador por seleção.</li>
            <li><strong>Formação ritualística:</strong> mesa de dados no início de uma rolagem.</li>
            <li><strong>Fluxo de mana:</strong> espaços de magia da ficha; valor e largura acompanham o recurso real.</li>
            <li><strong>Arcano desperto:</strong> cartas de tarô e conquistas em interação.</li>
            <li><strong>Impacto arcano:</strong> resultado de sucesso ou acerto crítico na mesa.</li>
            <li><strong>Respiração arcana, inscrição encantada e poeira astral:</strong> camadas do selo no painel pessoal.</li>
            <li><strong>Convergência ritual:</strong> mensagens de confirmação existentes após uma ação.</li>
            <li><strong>Constelação ambiental:</strong> atmosfera do hero público; a seleção de rota usa o estado visual já existente.</li>
            <li><strong>Inscrição e transição onírica:</strong> abas de perfil e título da etapa atual do criador.</li>
            <li><strong>Geometrias independentes:</strong> selo pessoal e roda ritualística da mesa de dados, animados em ritmos distintos.</li>
            <li><strong>Detalhes contextuais:</strong> molduras estruturais de personagens e varredura de miniaturas de mapa por foco/ponteiro.</li>
            <li><strong>Véu-lume comum:</strong> flutuação discreta no estado vazio da biblioteca de personagens.</li>
            <li><strong>Escolas de magia e pactos:</strong> acentos de cor distintos em cartas e recursos já existentes.</li>
          </ul>
        </div>
      </section>

      <section id="hierarchy" aria-labelledby="catalog-levels">
        <header><p class="eyebrow">APLICAÇÃO GLOBAL · PÁGINAS ATUAIS E FUTURAS</p><h2 id="catalog-levels">Três intensidades visuais</h2></header>
        <div class="level-grid">
          <article><span>I</span><h3>Funcional</h3><p>Formulários, filtros, tabelas, configurações e ferramentas: ícones compactos e leitura direta.</p></article>
            <article><span>II</span><h3>Arcano</h3><p>Início, perfil, ficha, personagens, coleção e conquistas: arte, luz e molduras pontuais quando a composição pedir.</p></article>
          <article><span>III</span><h3>Onírico e paranormal</h3><p>Cenas, entidades e eventos: ilustrações, textura, colagem e assimetria em momentos narrativos.</p></article>
        </div>
      </section>
    </main>
  `,
  styles: `
    :host { display:block; }
    .arcano-catalog { display:grid; gap:2rem; width:min(100%,1260px); margin:0 auto; padding:clamp(2.5rem,6vw,5rem) clamp(.8rem,2vw,1.5rem) 3rem; color:var(--ivory); }
    .arcano-catalog app-page-header { width:min(1120px,100%); }
    .eyebrow { margin:0 0 .45rem; color:var(--aged-gold); font-size:.65rem; letter-spacing:.17em; text-transform:uppercase; }
    h1,h2,h3 { color:var(--old-ivory); font-family:var(--font-display); font-weight:500; }
    h1 { margin:.1rem 0 .4rem; font-size:clamp(2.1rem,5vw,3.4rem); }
    h2 { margin:.1rem 0 .5rem; font-size:clamp(1.4rem,3vw,1.8rem); }
    h3 { margin:.2rem 0; font-size:1.08rem; }
    p { max-width:72ch; color:var(--text-muted); line-height:1.6; }
    section>header { margin-bottom:.9rem; }
    .approval-legend,.catalog-index { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:1rem; }
    .catalog-index { padding:.6rem; border:1px solid rgba(198,165,112,.22); background:rgba(17,13,28,.94); }
    .arcano-catalog section[id] { scroll-margin-top:clamp(5rem,12vh,8rem); }
    .brand-specimen { display:grid; grid-template-columns:clamp(82px,9vw,136px) minmax(0,760px); justify-content:center; align-items:center; gap:clamp(.7rem,2vw,1.5rem); padding:clamp(.75rem,2.5vw,1.4rem); border:1px solid rgba(198,165,112,.28); background:radial-gradient(ellipse at 55% 42%,rgba(57,35,84,.32),transparent 70%),#0d0b13; box-shadow:inset 0 0 28px rgba(128,84,189,.06); }
    .brand-specimen-emblem { display:block; width:100%; height:auto; object-fit:contain; }
    .brand-specimen-lettering { display:block; width:100%; height:auto; }
    .brand-specimen figcaption { grid-column:1/-1; display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:.6rem; color:var(--text-muted); font-size:.7rem; text-align:center; }
    .catalog-index a { min-height:36px; display:inline-flex; align-items:center; padding:.35rem .65rem; border:1px solid rgba(198,165,112,.2); border-radius:2rem; color:var(--old-ivory); font-size:.7rem; text-decoration:none; }
    .catalog-index a:hover,.catalog-index a:focus-visible { border-color:var(--arcano-gold); outline:2px solid color-mix(in srgb,var(--arcano-violet) 60%,transparent); outline-offset:2px; }
    .status { display:inline-flex; align-items:center; width:max-content; max-width:100%; padding:.26rem .5rem; border:1px solid currentColor; border-radius:999px; font-size:.62rem; line-height:1.25; letter-spacing:.02em; }
    .status--approved { color:#dbca9e; background:rgba(198,165,112,.09); }
    .status--experimental { color:#ddb7ec; background:rgba(128,84,189,.13); }
    .status--pending { color:#eca9c7; background:rgba(142,40,74,.15); }
    figure { margin:0; }
    .color-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(148px,1fr)); gap:.65rem; }
    .color-chip,.icon-card,.asset-card,.comparison-card,.level-grid article,.current-mascot,.proposal-card,.surface-card { border:1px solid rgba(198,165,112,.23); background:linear-gradient(145deg,rgba(57,35,84,.28),rgba(17,13,28,.86)); }
    .color-chip { display:grid; grid-template-columns:42px minmax(0,1fr); gap:.65rem; align-items:center; min-height:78px; padding:.65rem; }
    .color-chip>span { width:42px; height:42px; border:1px solid rgba(238,229,220,.34); border-radius:50%; box-shadow:0 0 16px rgba(128,84,189,.12); }
    .color-chip figcaption,.asset-card figcaption { display:grid; gap:.18rem; min-width:0; }
    .color-chip strong,.color-chip code { font-size:.72rem; }
    .color-chip code { color:var(--arcano-gold); }
    .color-chip small,.asset-card small,.comparison-card p,.surface-card small { color:var(--text-faint); font-size:.68rem; line-height:1.45; }
    .icon-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(108px,1fr)); gap:.5rem; }
    .icon-card { display:grid; justify-items:center; align-content:center; gap:.55rem; min-height:98px; padding:.65rem .35rem; color:var(--arcano-gold); }
    .icon-card app-arcano-icon { width:2rem; height:2rem; }
    .icon-card figcaption { color:var(--text-muted); font-size:.63rem; text-align:center; overflow-wrap:anywhere; }
    .comparison-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.75rem; }
    .comparison-card { display:grid; align-content:start; gap:.5rem; min-width:0; padding:.75rem; }
    .comparison-art,.art-preview,.divider-preview { display:grid; place-items:center; min-width:0; min-height:190px; overflow:hidden; border:1px solid rgba(198,165,112,.19); background:radial-gradient(ellipse at 50% 42%,rgba(57,35,84,.46),rgba(17,13,28,.94)); }
    .comparison-art img,.art-preview img { display:block; width:100%; max-width:100%; max-height:260px; object-fit:contain; }
    .personal-panel-assets { grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); }
    .personal-panel-art-preview { min-height:190px; background:radial-gradient(ellipse at 50% 48%,rgba(57,35,84,.5),rgba(9,7,16,.97)); }
    .personal-panel-art-preview img { max-height:250px; }
    .personal-panel-art-preview--landscape img { width:100%;height:100%;max-height:250px;object-fit:cover; }
    .personal-panel-art-preview--seal img { max-height:260px; }
    .personal-panel-art-preview--ornament img,.personal-panel-art-preview--horizontal img { max-height:150px; }
    .personal-panel-art-preview--frame img { max-height:220px; }
    .comparison-art--living-seal { min-height:280px; }
    .comparison-art--living-seal app-personal-arcane-seal { width:min(100%,260px); }
    .comparison-card--living-seal p { max-width:32ch; }
    .comparison-art--ritual-artifact { min-height:230px; background:radial-gradient(ellipse at center,rgba(57,35,84,.62),rgba(17,13,28,.96)); }
    .comparison-art--ritual-artifact img { width:min(100%,250px); max-height:260px; filter:drop-shadow(0 9px 17px rgba(5,3,10,.8)) contrast(1.05); }
    .comparison-art--personal-frame { position:relative; min-height:190px; border-color:rgba(198,165,112,.3); background:radial-gradient(ellipse at center,rgba(57,35,84,.34),rgba(17,13,28,.92)); }
    .personal-frame-sample__line { position:absolute; inset:13px; border:1px solid rgba(198,165,112,.32); }
    .personal-frame-sample__corner,.personal-frame-sample__moon { position:absolute; height:auto; pointer-events:none; }
    .personal-frame-sample__corner { width:34%; opacity:.86; }
    .personal-frame-sample__corner--tl { top:0; left:0; }
    .personal-frame-sample__corner--tr { top:0; right:0; transform:scaleX(-1); }
    .personal-frame-sample__corner--bl { bottom:0; left:0; transform:scaleY(-1); }
    .personal-frame-sample__corner--br { right:0; bottom:0; transform:scale(-1); }
    .personal-frame-sample__moon { left:50%; width:50%; transform:translateX(-50%); }
    .personal-frame-sample__moon--top { top:0; }
    .personal-frame-sample__moon--bottom { bottom:0; transform:translateX(-50%) rotate(180deg); }
    .comparison-art--icon { display:flex; gap:1.2rem; color:var(--arcano-gold); }
    .comparison-art--icon app-arcano-icon { width:3.2rem; height:3.2rem; }
    .comparison-card h3 { font-size:.98rem; }
    .comparison-card p { margin:0; }
    .asset-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:.7rem; }
    .asset-card { display:grid; align-content:start; gap:.55rem; min-width:0; padding:.7rem; }
    .art-preview { min-height:205px; }
    .floral-grid .art-preview { min-height:220px; }
    .art-preview--seal { min-height:250px; }
    .art-preview--relic { min-height:300px; background:radial-gradient(ellipse at 50% 47%,rgba(128,84,189,.2),rgba(17,13,28,.94)); }
    .art-preview--relic img { max-height:285px; }
    .asset-card figcaption strong { color:var(--old-ivory); font:500 1rem var(--font-display); }
    .divider-gallery { display:grid; grid-template-columns:1fr 1fr; gap:.75rem; }
    .divider-preview { min-height:140px; padding:1rem; }
    .divider-preview img { width:100%; max-height:90px; object-fit:contain; }
    .divider-preview--ornate { min-height:165px; }
    .subheading { display:flex; align-items:center; gap:.6rem; margin:1.1rem 0 .65rem; color:var(--old-ivory); font:500 1.2rem var(--font-display); }
    .subheading--corrupt { color:#e4b1c4; }
    .asset-card--corrupt { border-color:rgba(142,40,74,.4); background:linear-gradient(145deg,rgba(74,22,52,.38),rgba(17,13,28,.9)); }
    .frame-grid { grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); }
    .frame-preview { position:relative; display:grid; place-items:center; height:250px; overflow:hidden; background:radial-gradient(ellipse at center,rgba(57,35,84,.45),rgba(17,13,28,.92)); }
    .frame-preview img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; }
    .frame-preview span { z-index:1; display:grid; place-items:center; width:58%; height:60%; border:1px solid rgba(198,165,112,.09); background:rgba(17,13,28,.24); color:rgba(238,229,220,.72); font:italic .86rem var(--font-display); text-align:center; }
    .frame-preview--round span { width:52%; height:52%; border-radius:50%; }
    .frame-preview--oval span { width:54%; height:66%; border-radius:50%; }
    .frame-preview--wide { height:190px; }
    .frame-preview--wide span { width:66%; height:45%; }
    .frame-preview--portrait { height:270px; }
    .seal-grid { grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); }
    .current-mascot { display:grid; gap:.7rem; padding:.8rem; }
    .current-mascot-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.8rem; }
    .current-mascot figure { display:grid; justify-items:center; gap:.4rem; color:var(--text-muted); font-size:.7rem; text-align:center; }
    .current-mascot img { width:min(100%,180px); max-height:190px; object-fit:contain; }
    .proposal-list { display:grid; gap:1rem; margin-top:.9rem; }
    .proposal-card { padding:.8rem; border-color:rgba(215,107,158,.3); }
    .proposal-card>header { display:grid; gap:.25rem; }
    .proposal-card h3 { margin:.35rem 0 0; }
    .proposal-card p { margin:0; font-size:.8rem; }
    .mascot-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.7rem; margin-top:.65rem; }
    .mascot-pair figure { display:grid; gap:.45rem; min-width:0; color:var(--text-muted); font-size:.72rem; text-align:center; }
    .art-preview--mascot { min-height:260px; background:radial-gradient(ellipse at 50% 40%,rgba(128,84,189,.24),rgba(17,13,28,.94)); }
    .art-preview--mascot img { max-height:250px; }
    .surreal-grid { grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); }
    .surreal-grid .art-preview { min-height:190px; }
    .surface-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.75rem; }
    .surface-card { position:relative; display:grid; grid-template-rows:1fr auto; min-height:240px; overflow:hidden; }
    .surface-card>img { position:absolute; inset:0; width:100%; height:calc(100% - 55px); object-fit:contain; opacity:.76; }
    .surface-card figcaption { position:relative; z-index:1; align-self:end; display:grid; gap:.15rem; min-height:55px; padding:.6rem; border-top:1px solid rgba(198,165,112,.2); background:rgba(17,13,28,.78); }
    .surface-card figcaption strong { color:var(--old-ivory); font:500 .95rem var(--font-display); }
    .surface-card--page { background:radial-gradient(ellipse at 84% 4%,rgba(128,84,189,.14),transparent 45%),linear-gradient(135deg,#110d1c,#121116 56%,#100e16); }
    .surface-card--panel { background:linear-gradient(145deg,rgba(57,35,84,.6),rgba(17,13,28,.95)); }
    .surface-card--scene { background:radial-gradient(ellipse at 50% 10%,rgba(142,40,74,.28),transparent 64%),linear-gradient(120deg,#241324,#110d1c); }
    .motion-controls { display:flex; flex-wrap:wrap; align-items:center; gap:.7rem; margin:.7rem 0; }
    .motion-reduced-toggle { min-height:44px; padding:.55rem .8rem; color:var(--old-ivory); border:1px solid rgba(198,165,112,.42); background:rgba(57,35,84,.35); cursor:pointer; }
    .motion-controls span { color:var(--text-muted); font-size:.72rem; }
    .motion-demo-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.7rem; }
    .motion-demo { display:grid; align-content:start; gap:.45rem; min-width:0; padding:.8rem; border:1px solid rgba(198,165,112,.24); background:linear-gradient(145deg,rgba(57,35,84,.17),rgba(17,13,28,.78)); }
    .motion-demo h3 { font-size:.94rem; }
    .motion-demo p { margin:0; font-size:.72rem; }
    .motion-preview,.motion-sample { position:relative; isolation:isolate; display:grid; place-items:center; min-width:0; min-height:154px; overflow:hidden; border:1px solid rgba(198,165,112,.3); background:radial-gradient(ellipse at center,rgba(57,35,84,.38),rgba(17,13,28,.9)); color:var(--text-muted); }
    .motion-preview:focus-visible,.motion-sample:focus-visible,.motion-reduced-toggle:focus-visible { outline:2px solid var(--arcano-gold); outline-offset:3px; }
    .motion-preview--seal { padding:.5rem; }
    .motion-preview--seal app-personal-arcane-seal { display:block; width:min(100%,142px); aspect-ratio:1; }
    .motion-sample img { position:absolute; width:clamp(96px,44%,150px); aspect-ratio:1; opacity:.68; transition:opacity .4s; clip-path:circle(75% at 50% 50%); }
    .motion-sample span { z-index:1; max-width:86%; padding:.4rem .6rem; border:1px solid rgba(198,165,112,.35); background:rgba(17,13,28,.86); font-size:.68rem; text-align:center; }
    .motion-constellation { position:relative; min-height:154px; overflow:hidden; border:1px solid rgba(198,165,112,.3); background:radial-gradient(circle at 18% 27%,rgba(238,229,220,.72) 0 1px,transparent 2px),radial-gradient(circle at 39% 67%,rgba(198,165,112,.7) 0 1px,transparent 2px),radial-gradient(circle at 63% 31%,rgba(238,229,220,.7) 0 1px,transparent 2px),radial-gradient(circle at 82% 72%,rgba(198,165,112,.66) 0 1px,transparent 2px),linear-gradient(28deg,transparent 29.4%,rgba(198,165,112,.22) 29.7% 29.9%,transparent 30.2% 67.5%,rgba(128,84,189,.28) 67.8% 68%,transparent 68.3%),linear-gradient(145deg,transparent 47.3%,rgba(198,165,112,.2) 47.6% 47.8%,transparent 48.1%),radial-gradient(ellipse at center,rgba(57,35,84,.38),rgba(17,13,28,.9)); }
    .motion-constellation:focus-visible,.motion-inscription:focus-visible { outline:2px solid var(--arcano-gold); outline-offset:3px; }
    .motion-constellation i { position:absolute; width:6px; height:6px; border-radius:50%; background:#d7bd86; box-shadow:0 0 8px rgba(238,229,220,.8); animation:arcano-route-star 3.8s ease-in-out infinite; }
    .motion-constellation i:nth-child(1) { top:24%; left:16%; }
    .motion-constellation i:nth-child(2) { top:64%; left:37%; animation-delay:-1.1s; }
    .motion-constellation i:nth-child(3) { top:28%; left:61%; animation-delay:-2.2s; }
    .motion-constellation i:nth-child(4) { top:68%; left:80%; animation-delay:-.7s; }
    .motion-constellation i:nth-child(5) { top:48%; left:48%; width:4px; height:4px; animation-delay:-1.8s; }
    .motion-inscription { position:relative; display:grid; place-items:center; min-height:154px; overflow:hidden; border:1px solid rgba(198,165,112,.3); background:radial-gradient(ellipse at center,rgba(57,35,84,.38),rgba(17,13,28,.9)); }
    .motion-inscription::before { position:absolute; inset:18% 12%; border:1px solid rgba(198,165,112,.4); border-radius:50%; content:""; transform:rotate(-13deg) scale(.82); opacity:.36; }
    .motion-inscription span { position:relative; max-width:90%; padding:.45rem .65rem; border-bottom:1px solid rgba(198,165,112,.5); color:var(--arcano-gold); background:rgba(17,13,28,.72); font:600 .65rem/1.5 var(--font-body); letter-spacing:.16em; text-align:center; clip-path:inset(0 100% 0 0); }
    .motion-inscription:is(:hover,:focus-visible) span { animation:arcano-inscription-reveal .85s cubic-bezier(.2,.66,.25,1) both; }
    .motion-reduced-demo .motion-constellation i { animation:none; }
    .motion-reduced-demo .motion-inscription span { animation:none!important; clip-path:none; }
    .motion-sample:is(:hover,:focus-visible) img { animation:arcano-ritual-form 1.2s cubic-bezier(.2,.65,.3,1) both; opacity:1; }
    .motion-resource { display:grid; gap:.55rem; width:min(86%,230px); color:var(--old-ivory); font-size:.72rem; }
    .motion-resource i { display:block; height:8px; overflow:hidden; border:1px solid rgba(198,165,112,.48); background:#0d0b11; }
    .motion-resource i b { display:block; width:75%; height:100%; background:linear-gradient(90deg,#7951a0,#c390c5,#e0c38a); background-size:200% 100%; }
    .motion-preview--mana:is(:hover,:focus-visible) .motion-resource i b { animation:arcano-mana-current 1.15s ease-out both; }
    .motion-resource small { color:var(--text-muted); font-size:.63rem; }
    .motion-preview--tarot app-tarot-card { display:block; width:94px; }
    .motion-preview--impact { cursor:default; }
    .motion-preview--impact strong { position:relative; z-index:1; padding:.35rem .55rem; color:var(--arcano-ivory); border:1px solid rgba(198,165,112,.35); background:rgba(17,13,28,.82); font-size:.7rem; }
    .motion-impact-ring { position:absolute; width:76px; aspect-ratio:1; border:1px solid rgba(198,165,112,.55); border-radius:50%; opacity:.3; }
    .motion-preview--impact:is(:hover,:focus-visible) .motion-impact-ring { animation:arcano-impact-wave .9s cubic-bezier(.12,.56,.24,1) both; }
    .motion-state-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.55rem; }
    .motion-state { display:grid; justify-items:center; align-content:center; gap:.45rem; min-height:154px; border:1px solid rgba(198,165,112,.24); background:rgba(17,13,28,.7); }
    .motion-state small { color:var(--text-muted); font-size:.65rem; }
    .motion-state app-arcano-icon { width:48px; height:48px; color:var(--arcano-gold); }
    .motion-state--awakened:focus-visible { outline:2px solid var(--arcano-gold); outline-offset:3px; }
    .motion-state--awakened:is(:hover,:focus-visible) app-arcano-icon { animation:arcano-rune-wake .8s ease-out both; }
    .motion-reference { padding:.8rem 1rem; border-left:2px solid var(--arcano-gold); background:rgba(57,35,84,.12); }
    .motion-reference ul { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.35rem 1rem; margin:.65rem 0 0; padding-left:1.15rem; }
    .motion-reference li { color:var(--text-muted); font-size:.7rem; line-height:1.5; }
    .motion-reference strong { color:var(--old-ivory); }
    .motion-sample { width:auto; }
    .level-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.65rem; }
    .level-grid article { min-height:140px; padding:.85rem; }
    .level-grid article>span { color:var(--arcano-gold); font-size:.68rem; letter-spacing:.15em; }
    .level-grid p { margin:.4rem 0 0; font-size:.77rem; }
    @media(max-width:760px) { .comparison-grid,.surface-grid { grid-template-columns:1fr 1fr; }.comparison-card:last-child,.surface-card:last-child { grid-column:1/-1; } }
    @media(max-width:900px) { .motion-demo-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.motion-demo:last-child { grid-column:1/-1; } }
    @media(max-width:600px) { .arcano-catalog { gap:1.45rem; padding-top:.75rem; }.arcano-catalog app-page-header { width:min(1120px,calc(100% + .625rem)); margin-left:-.3125rem; margin-top:.55rem; }.catalog-index { position:static; }.comparison-grid,.divider-gallery,.surface-grid,.level-grid { grid-template-columns:1fr; }.comparison-card:last-child,.surface-card:last-child { grid-column:auto; }.asset-grid,.seal-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.frame-grid { grid-template-columns:1fr; }.icon-grid { grid-template-columns:repeat(3,minmax(0,1fr)); }.color-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.color-chip { grid-template-columns:32px minmax(0,1fr); gap:.45rem; padding:.5rem; }.color-chip>span { width:32px;height:32px; }.art-preview--relic { min-height:220px; }.art-preview--relic img { max-height:210px; }.art-preview--seal { min-height:190px; }.frame-preview { height:230px; }.frame-preview--wide { height:155px; }.mascot-pair { grid-template-columns:1fr; }.art-preview--mascot { min-height:220px; }.art-preview--mascot img { max-height:215px; }.catalog-index a { min-height:40px; }.motion-demo-grid,.motion-reference ul { grid-template-columns:minmax(0,1fr); }.motion-demo:last-child { grid-column:auto; }.motion-sample { min-height:155px; } }
    @media(max-width:600px) { .brand-specimen { grid-template-columns:clamp(62px,17vw,90px) minmax(0,1fr); gap:.45rem; padding:.65rem; }.brand-specimen figcaption { font-size:.64rem; } }
    @media(max-width:390px) { .asset-grid,.seal-grid { grid-template-columns:1fr; }.floral-grid,.surreal-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.catalog-index { gap:.35rem; padding:.4rem; }.catalog-index a { padding:.35rem .5rem; font-size:.64rem; } }
    @media(prefers-reduced-motion:reduce) { .motion-sample img { transition:none;clip-path:circle(75% at 50% 50%); }.motion-sample:is(:hover,:focus-visible) img { animation:none; }.motion-state--awakened:is(:hover,:focus-visible) app-arcano-icon { animation:none!important; }.motion-preview--impact:is(:hover,:focus-visible) .motion-impact-ring,.motion-preview--mana:is(:hover,:focus-visible) .motion-resource i b { animation:none; }.motion-constellation i,.motion-inscription span { animation:none!important; }.motion-inscription span { clip-path:none; } }
  `,
})
export class ArcanoCatalogPage {
  readonly icons = ARCANO_ICON_NAMES;
  reducedMotionDemo = false;
  readonly motionTarotArt: TarotCardArt = {
    src: 'assets/mystic/arcana-star-sample.png',
    alt: 'Gravura mística de uma mulher sob a estrela da noite',
    caption: 'A Estrela',
    number: 'XVII',
  };
  readonly personalPanelAssets = [
    { name: 'Paisagem noturna', kind: 'landscape', path: '/assets/artistic/personal-dashboard/personal-panel-landscape-v1.webp', alt: 'Paisagem noturna violeta com lua, castelo distante, floresta e névoa', description: 'Faixa cinematográfica independente para o fundo do painel.' },
    { name: 'Moldura gótica dourada', kind: 'frame', path: '/assets/artistic/personal-dashboard/personal-panel-frame-v3.webp', alt: 'Moldura arquitetônica transparente, dourada, com detalhes lunares no centro', description: 'Moldura completa ilustrada aplicada ao redor do painel, sem cobrir os conteúdos funcionais.' },
    { name: 'Círculo ritualístico', kind: 'seal', path: '/assets/artistic/personal-dashboard/personal-panel-ritual-circle-v3.webp', alt: 'Selo lunar dourado e violeta com inscrições, constelações e abertura central', description: 'Arte circular ritualística, com centro transparente para o símbolo institucional.' },
    { name: 'Crista lunar', kind: 'ornament', path: '/assets/artistic/personal-dashboard/personal-panel-lunar-crest-v1.webp', alt: 'Ornamento lunar simétrico dourado com lua cheia, crescentes e estrelas', description: 'Estudo ornamental preservado na biblioteca; não aparece no painel pessoal.' },
    { name: 'Correntes de energia violeta', kind: 'overlay', path: '/assets/artistic/personal-dashboard/personal-panel-violet-energy-v2.webp', alt: 'Fluxos orgânicos de energia violeta e dourada com centro aberto', description: 'Camada ilustrada assimétrica de energia, sem órbitas circulares rígidas.' },
    { name: 'Névoa sobrenatural', kind: 'overlay', path: '/assets/artistic/personal-dashboard/personal-panel-spectral-mist-v1.webp', alt: 'Névoa espectral violeta em faixa independente e transparente', description: 'Bruma isolada para compor profundidade atrás do selo.' },
    { name: 'Luz do núcleo', kind: 'overlay', path: '/assets/artistic/personal-dashboard/personal-panel-core-light-v3.webp', alt: 'Luz focal dourada com transparência ao redor', description: 'Brilho dourado localizado atrás do símbolo, sem disco de fundo.' },
    { name: 'Divisor astral dourado', kind: 'horizontal', path: '/assets/artistic/personal-dashboard/personal-panel-divider-v1.webp', alt: 'Divisor dourado com estrela central', description: 'Acabamento astral aplicado sob o título e entre as informações pessoais.' },
    { name: 'Moldura de botão', kind: 'horizontal', path: '/assets/artistic/personal-dashboard/personal-panel-button-frame-v1.webp', alt: 'Acabamento gótico dourado transparente para os botões', description: 'Arte independente aplicada via CSS nos botões funcionais existentes.' },
  ];
  readonly categories = [
    { id: 'brand-lettering', label: 'Lettering da marca' },
    { id: 'palette', label: 'Paleta' }, { id: 'functional-icons', label: 'Ícones funcionais' },
    { id: 'ornamentation', label: 'Ícones ornamentados' }, { id: 'florals', label: 'Ornamentos florais' },
    { id: 'personal-panel', label: 'Painel pessoal' },
    { id: 'dividers', label: 'Divisórias' }, { id: 'frames', label: 'Molduras' },
    { id: 'seals', label: 'Selos' }, { id: 'arcane-jewels', label: 'Joias arcanas' },
    { id: 'corrupted-relics', label: 'Relíquias corrompidas' },
    { id: 'mascots', label: 'Véu-lume' }, { id: 'surreal', label: 'Surrealismo' },
    { id: 'textures', label: 'Texturas' }, { id: 'motion', label: 'Animações' },
  ];
  readonly colors = [
    { name: 'Preto violeta', hex: '#110D1C', use: 'Fundos profundos' },
    { name: 'Roxo profundo', hex: '#392354', use: 'Superfícies e ornamentos' },
    { name: 'Roxo arcano', hex: '#8054BD', use: 'Magia, foco e seleção' },
    { name: 'Rosa mágico', hex: '#D76B9E', use: 'Flores e energia pontual' },
    { name: 'Carmesim', hex: '#8E284A', use: 'Corrupção e perigo' },
    { name: 'Dourado envelhecido', hex: '#C6A570', use: 'Metais e molduras' },
    { name: 'Marfim', hex: '#EEE5DC', use: 'Texto e detalhes claros' },
  ];
  readonly florals = [
    { name: 'Rosa de canto', path: '/assets/artistic/ornaments/rose-corner.svg', alt: 'Ramo floral com rosa estilizada e folhas roxas', use: 'Asset preservado na biblioteca para uso específico.', approved: true },
    { name: 'Rosa aberta e ramo curvo', path: '/assets/artistic/ornaments/open-rose-vine.svg', alt: 'Rosa aberta em camadas com folhas, espinhos e ramo curvo', use: 'Ornamento vetorial para composições que peçam essa escala.', approved: true },
    { name: 'Rosa Art Nouveau ilustrada', path: '/assets/artistic/ornaments/art-nouveau-rose-corner.png', alt: 'Rosa roxa ilustrada com pétalas em camadas, botões, folhas gravadas, espinhos e filigrana dourada', use: 'Asset ilustrativo preservado na biblioteca para uma composição específica.', approved: true },
    { name: 'Botão de rosa com espinhos', path: '/assets/artistic/ornaments/closed-rose-thorn.svg', alt: 'Botão de rosa fechado envolto por ramo dourado com espinhos', use: 'Detalhes verticais e relíquias.', approved: true },
    { name: 'Moldura floral simétrica', path: '/assets/artistic/ornaments/floral-frame-symmetric.svg', alt: 'Moldura retangular simétrica com rosas, folhas, arabescos e joia', use: 'Retratos, cartas e painéis.', approved: true },
    { name: 'Ramo floral assimétrico', path: '/assets/artistic/ornaments/floral-frame-asymmetric.svg', alt: 'Moldura assimétrica com ramos curvos, rosas e folhas ornamentais', use: 'Composições narrativas e bordas especiais.', approved: true },
  ];
  readonly frames = [
    { name: 'Retrato · florido', path: '/assets/artistic/frames/portrait-florid.svg', shape: 'portrait', sample: 'Retrato', use: 'Vertical, ornamento intenso.' },
    { name: 'Carta · vitral', path: '/assets/artistic/frames/card-vitreous.svg', shape: 'wide', sample: 'Carta', use: 'Retangular, joia central e flores.' },
    { name: 'Painel · leve', path: '/assets/artistic/frames/panel-light.svg', shape: 'wide', sample: 'Painel especial', use: 'Horizontal, baixa densidade visual.' },
    { name: 'Miniatura · circular', path: '/assets/artistic/frames/miniature-round.svg', shape: 'round', sample: 'Miniatura', use: 'Circular, aro floral simétrico.' },
    { name: 'Conquista · medalhão', path: '/assets/artistic/frames/achievement-medallion.svg', shape: 'round', sample: 'Conquista', use: 'Emblema com esmalte e fitas.' },
    { name: 'Relíquia · oval', path: '/assets/artistic/frames/relic-oval.svg', shape: 'oval', sample: 'Relíquia', use: 'Oval, ornamentação média.' },
  ];
  readonly seals = [
    { name: 'Selo arcano', path: '/assets/artistic/seals/arcane-sigil.svg', alt: 'Selo arcano com roseta, órbitas e geometria de pétalas', description: 'Filigrana, pétalas rituais e geometria celestial.' },
    { name: 'Selo de proteção', path: '/assets/artistic/seals/ward-sigil.svg', alt: 'Selo de proteção com escudo floral, pontos cardeais e anéis', description: 'Escudo facetado, guardiões cardeais e camadas florais.' },
    { name: 'Selo de corrupção', path: '/assets/artistic/seals/corruption-sigil.svg', alt: 'Selo corrompido com espiral quebrada e linhas carmesim', description: 'Espiral irregular, espinhos e veios carmesim.' },
    { name: 'Selo do destino', path: '/assets/artistic/seals/fate-sigil.svg', alt: 'Selo do destino com fios entrelaçados e quatro pétalas', description: 'Fios cruzados, nós e quatro formas entrelaçadas.' },
    { name: 'Selo do tempo', path: '/assets/artistic/seals/time-sigil.svg', alt: 'Selo temporal com fases da lua, engrenagens e ponteiros', description: 'Mecanismo, fases lunares e ponteiros em órbita.' },
    { name: 'Selo paranormal', path: '/assets/artistic/seals/paranormal-sigil.svg', alt: 'Selo paranormal assimétrico com espirais, pétalas e fragmentos', description: 'Assimetria teatral, pétalas suspensas e linhas descontínuas.' },
  ];
  readonly purifiedRelics = [
    { name: 'Relicário Mariposa de Ametista', path: '/assets/artistic/reliquaries/amethyst-moth-reliquary.png', alt: 'Cristal alongado de ametista com núcleo luminoso em relicário dourado', description: 'Cristal alongado, filigrana e núcleo claro.' },
    { name: 'Cálice Coração de Rosa', path: '/assets/artistic/reliquaries/roseheart-chalice.png', alt: 'Cristal ametista em forma de coração dentro de cálice dourado floral', description: 'Coração facetado em cálice aberto de pétalas.' },
    { name: 'Semente Fio Lunar', path: '/assets/artistic/reliquaries/lunar-thread-seed.png', alt: 'Gota de ametista envolta por estrutura dourada em forma de crescente', description: 'Gota cristalina suspensa em crescente articulado.' },
  ];
  readonly corruptedRelics = [
    { name: 'Semente Órbita de Luto', path: '/assets/artistic/reliquaries/mourning-orbit-seed.png', alt: 'Orbe de cristal violeta fraturado com núcleo carmesim e aro dourado espinhoso', description: 'Orbe rachado, núcleo carmesim e fragmentos orbitais.' },
    { name: 'Cripta Rosa Espinhosa', path: '/assets/artistic/reliquaries/thorned-rose-crypt.png', alt: 'Botão de rosa de cristal violeta escuro envolvido em metal dourado espinhoso', description: 'Botão de cristal escuro em trepadeira metálica.' },
    { name: 'Urna das Horas Fraturadas', path: '/assets/artistic/reliquaries/fractured-hour-urn.png', alt: 'Ampulheta de cristal ametista quebrada em estrutura mecânica dourada', description: 'Ampulheta suspensa, engrenagens e tempo invertido.' },
  ];
  readonly mascotProposals = [
    { name: 'Proposta I · Mariposa da Lua', concept: 'Quatro asas de pétala translúcidas, antenas em órbita e núcleo de ametista.', common: '/assets/artistic/mascot/proposals/veil-lume-01-moon-moth.png', commonAlt: 'Véu-lume comum, mariposa-semente de asas lilases largas e núcleo ametista', paranormal: '/assets/artistic/mascot/proposals/veil-lume-01-moon-moth-paranormal.png', paranormalAlt: 'Manifestação paranormal da Mariposa da Lua com asas rasgadas, olho escuro e núcleo rachado' },
    { name: 'Proposta II · Oráculo Casulo', concept: 'Corpo vertical envolto em pétalas de seda e asas semelhantes a vitral.', common: '/assets/artistic/mascot/proposals/veil-lume-02-cocoon-oracle.png', commonAlt: 'Véu-lume comum em formato de casulo com quatro asas de vitral e antenas de lua', paranormal: '/assets/artistic/mascot/proposals/veil-lume-02-cocoon-oracle-paranormal.png', paranormalAlt: 'Manifestação paranormal do Oráculo Casulo com fios suspensos, asa de colagem e núcleo rachado' },
    { name: 'Proposta III · Mariposa Catedral', concept: 'Criatura insetoide compacta com quatro asas ornamentais e sinos-semente.', common: '/assets/artistic/mascot/proposals/veil-lume-03-cathedral-moth.png', commonAlt: 'Véu-lume comum como pequena mariposa de asas roxas ornamentadas e sinos dourados', paranormal: '/assets/artistic/mascot/proposals/veil-lume-03-cathedral-moth-paranormal.png', paranormalAlt: 'Manifestação paranormal da Mariposa Catedral com asa de teatro dobrada e núcleo carmesim rachado' },
  ];
  readonly surrealAssets = [
    { name: 'Engrenagem ornamentada', path: '/assets/artistic/surreal/brass-gear.svg', alt: 'Engrenagem dourada com dentes, roseta e núcleo violeta', use: 'Mecanismo, cenário e investigação.' },
    { name: 'Fita orbital', path: '/assets/artistic/surreal/orbital-ribbon.svg', alt: 'Fitas roxas e rosas flutuando em curvas entrelaçadas', use: 'Movimento surreal e composição de cena.' },
    { name: 'Olho simbólico', path: '/assets/artistic/surreal/symbolic-eye.svg', alt: 'Olho ritualístico violeta emoldurado por cílios de pétala', use: 'Presságio e presença paranormal.' },
    { name: 'Flor deformada', path: '/assets/artistic/surreal/distorted-bloom.svg', alt: 'Flor assimétrica com pétalas em espiral e núcleo escuro', use: 'Motivo de labirinto e mutação.' },
    { name: 'Fragmentos de vitral', path: '/assets/artistic/surreal/stained-glass-shards.svg', alt: 'Peças de vitral violeta, rosa e dourado flutuando em composição', use: 'Transição, memória e fragmentação.' },
    { name: 'Cortina teatral', path: '/assets/artistic/surreal/theatrical-curtain.svg', alt: 'Cortina violeta recortada com pregas e gotas ornamentais', use: 'Palco, apresentação e encontro.' },
    { name: 'Relógio deformado', path: '/assets/artistic/surreal/warped-clock.svg', alt: 'Relógio violeta assimétrico com ponteiros e flor escura', use: 'Distorção temporal.' },
    { name: 'Fragmentos lunares', path: '/assets/artistic/surreal/lunar-fragments.svg', alt: 'Crescente dourado com estrelas rosa e fragmentos suspensos', use: 'Céu onírico e passagem.' },
    { name: 'Silhueta paranormal', path: '/assets/artistic/surreal/paranormal-silhouette.svg', alt: 'Silhueta abstrata violeta com apêndices de pétalas e olhos brilhantes', use: 'Presença sobrenatural sem personagem definido.' },
  ];
}
