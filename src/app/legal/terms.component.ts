import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LegalPageComponent } from './legal-page.component';
import { TERMS_DATE } from './notice-date';
import { LegalFrom, LegalLinkDirective } from '../shared/navigation/legal-link.directive';

/** Where the Privacy notice goes back to, by where the Terms were opened from. */
const PRIVACY_FROM: Partial<Record<string, LegalFrom>> = {
    welcome: 'welcome-terms',
    'sign-in': 'sign-in-terms',
};

/** /terms, linked from You, signing in and the welcome screen. */
@Component({
    selector: 'app-terms',
    imports: [LegalPageComponent, LegalLinkDirective],
    templateUrl: './terms.component.html',
    styleUrl: './legal-text.scss',
})
export class TermsComponent {
    private readonly from = inject(ActivatedRoute).snapshot.queryParamMap.get('from');
    protected readonly updated = TERMS_DATE;
    /** The Privacy notice goes back here, and from here to wherever these were opened from. */
    protected readonly privacyFrom = PRIVACY_FROM[this.from ?? ''] ?? 'terms';
}
