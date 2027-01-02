import { Component, computed, input } from '@angular/core';

/** One figure of a summary: what it counts, e.g. "Workouts". */
export interface SummaryCard {
    label: string;
    count: number;
    /** What's shown in place of the count, where it isn't the number alone: "1,680 kg". */
    text?: string;
}

/**
 * A row of small cards at the top of one of Progress's tabs (PRG-13), each a number over what
 * it counts. One with nothing to count isn't there, and with none of them, nor is the row.
 */
@Component({
    selector: 'app-summary-cards',
    template: `
        @if (shown().length) {
            <dl
                class="summary-cards"
                [class.summary-cards--four]="shown().length === 4"
                [attr.aria-label]="label()"
            >
                @for (card of shown(); track $index) {
                    <div class="summary-cards__card">
                        <dt class="summary-cards__label">{{ card.label }}</dt>
                        <dd class="summary-cards__value">{{ card.text ?? card.count }}</dd>
                    </div>
                }
            </dl>
        }
    `,
    styleUrl: './summary-cards.component.scss',
})
export class SummaryCardsComponent {
    /** What they sum up, for screen readers: "New bests in numbers". */
    readonly label = input.required<string>();
    readonly cards = input.required<readonly SummaryCard[]>();

    protected readonly shown = computed(() => this.cards().filter((card) => card.count > 0));
}
