import { Component } from '@angular/core';
import { LoopLogoComponent } from '../../shared/components/loop-logo/loop-logo.component';
import { LegalLinkDirective } from '../../shared/navigation/legal-link.directive';
import { YouPageComponent } from '../you-page/you-page.component';

/** You → About and legal: the logo, where to send feedback, and the legal pages. */
@Component({
    selector: 'app-about',
    imports: [LegalLinkDirective, LoopLogoComponent, YouPageComponent],
    template: `
        <app-you-page heading="About and legal">
            <app-loop-logo class="about__logo" />
            <p class="about__text">
                Loop Workouts: the workout timer that remembers what you lifted.
            </p>
            <!-- Opens a new email, its subject filled in so feedback is easy to find -->
            <p class="about__text">
                Ideas, problems or questions? Email
                <a
                    class="about__email"
                    href="mailto:dan@loopworkouts.com?subject=Loop%20Workouts%20feedback"
                    >dan&#64;loopworkouts.com</a
                >.
            </p>
            <!-- Slide in over this, as an exercise does over the list -->
            <ul class="about__legal">
                <li><a class="about__link" appLegalLink="privacy">Privacy notice</a></li>
                <li><a class="about__link" appLegalLink="terms">Terms of use</a></li>
            </ul>
        </app-you-page>
    `,
    styleUrl: './about.component.scss',
})
export class AboutComponent {}
