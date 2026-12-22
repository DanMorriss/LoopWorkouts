import { Component, input } from '@angular/core';

let nextId = 0;

/**
 * A card on Today that asks for something once, such as the tour (NAV-8) or your name (NAV-4):
 * its title and a line about it, then anything it's given, and its buttons (`offerActions`) at
 * its foot. Those are outlined, as Today's main button is what to do: start a workout.
 */
@Component({
    selector: 'app-offer-card',
    template: `
        <section class="offer" [attr.aria-labelledby]="titleId">
            <h3 class="offer__title" [id]="titleId">{{ heading() }}</h3>
            <p class="offer__text">{{ text() }}</p>
            <ng-content />
            <div class="offer__actions"><ng-content select="[offerActions]" /></div>
        </section>
    `,
    styleUrl: './offer-card.component.scss',
})
export class OfferCardComponent {
    readonly heading = input.required<string>();
    readonly text = input.required<string>();

    protected readonly titleId = `offer-${nextId++}-title`;
}
