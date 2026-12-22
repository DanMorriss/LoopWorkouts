import { Component, inject } from '@angular/core';
import { injectFocusAfterRender } from '../../shared/focus-after-render';
import { OfferCardComponent } from '../offer-card/offer-card.component';
import { TourService } from '../../tour/tour.service';

/**
 * Today's offer of the tour (NAV-8), until it's taken or turned down on this device: Take the
 * tour, or Not now, which puts focus on the greeting as the card goes.
 */
@Component({
    selector: 'app-tour-offer',
    imports: [OfferCardComponent],
    template: `
        @if (tour.offered()) {
            <app-offer-card
                heading="New here? Take a 1-minute tour"
                text="A quick look at each tab, and what's where."
            >
                <button type="button" offerActions class="btn-pill" (click)="notNow()">
                    Not now
                </button>
                <button type="button" offerActions class="btn-pill" (click)="tour.start()">
                    Take the tour
                </button>
            </app-offer-card>
        }
    `,
})
export class TourOfferComponent {
    protected readonly tour = inject(TourService);
    private readonly focusAfterRender = injectFocusAfterRender();

    protected notNow() {
        this.tour.stopOffering();
        this.focusAfterRender('home-title');
    }
}
