import { Component } from '@angular/core';
import { LegalPageComponent } from './legal-page.component';
import { LegalHeadingDirective } from './legal-heading.directive';
import { JumpToDirective } from './jump-to.directive';
import { ExternalLinkComponent } from './external-link.component';
import { PRIVACY_NOTICE_DATE } from './notice-date';

/**
 * /privacy, linked from You. Kept true to what the app does: change it in the same PR as
 * anything that stores more, or sends anything off the device.
 */
@Component({
    selector: 'app-privacy',
    imports: [LegalPageComponent, LegalHeadingDirective, JumpToDirective, ExternalLinkComponent],
    templateUrl: './privacy.component.html',
    styleUrl: './legal-text.scss',
})
export class PrivacyComponent {
    protected readonly updated = PRIVACY_NOTICE_DATE;
}
