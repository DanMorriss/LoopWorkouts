import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LegalPageComponent } from './legal-page.component';
import { TERMS_DATE } from './notice-date';
import { LegalLinkDirective } from '../shared/navigation/legal-link.directive';

/** /terms, linked from You, signing in and the welcome screen. */
@Component({
    selector: 'app-terms',
    imports: [LegalPageComponent, LegalLinkDirective],
    templateUrl: './terms.component.html',
    styleUrl: './legal-text.scss',
})
export class TermsComponent {
    protected readonly updated = TERMS_DATE;
    /** The Privacy notice goes back here, and from here to wherever these were opened from. */
    protected readonly privacyFrom =
        inject(ActivatedRoute).snapshot.queryParamMap.get('from') === 'welcome'
            ? 'welcome-terms'
            : 'terms';
}
