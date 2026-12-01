import { Component, inject } from '@angular/core';
import { LegalPageComponent } from './legal-page.component';
import { ExternalLinkComponent } from './external-link.component';
import { TERMS_DATE } from './notice-date';
import { PageSlide } from '../shared/navigation/page-slide';

/** /terms, linked from You. */
@Component({
    selector: 'app-terms',
    imports: [LegalPageComponent, ExternalLinkComponent],
    templateUrl: './terms.component.html',
    styleUrl: './legal-text.scss',
})
export class TermsComponent {
    protected readonly updated = TERMS_DATE;
    protected readonly slide = inject(PageSlide);
}
