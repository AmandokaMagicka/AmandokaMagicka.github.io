import { Component } from '@angular/core';
import { SectionPanel } from '../../shared/components/section-panel/section-panel';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';

@Component({
  selector: 'app-about-page',
  standalone: true,
  imports: [SectionPanel, PageHeaderComponent],
  template: `
    <app-page-header headingId="about-title" eyebrow="O PROJETO" title="Um grimório em construção." description="Amandoka Magicka combina narrativa e estratégia em uma experiência individual de fantasia sombria." />
    <app-section-panel eyebrow="DIREÇÃO" title="Construído capítulo por capítulo">
      <p>A fundação estabelece a navegação, a identidade visual e os serviços locais que sustentarão as próximas etapas. As funcionalidades de jogo serão desenvolvidas em etapas independentes.</p>
      <p>O projeto pretende seguir o SRD 5.2 de D&D 2024 para suas regras, com conteúdo público carregado de fontes configuradas explicitamente.</p>
    </app-section-panel>
  `,
  styles: `
    :host { display: grid; gap: 1.5rem; width: min(1120px, calc(100% - 2rem)); margin-inline: auto; padding-top: clamp(2.5rem, 6vw, 5rem); }
    :host app-page-header { width: 100%; }
    app-section-panel p { color: var(--text-muted); line-height: 1.75; max-width: 650px; }
    app-section-panel p + p { margin-top: 1rem; }
    @media (max-width: 560px) { :host { width: min(1120px, calc(100% - 1rem)); padding-top: 1.3rem; } }
  `,
})
export class AboutPage {}
