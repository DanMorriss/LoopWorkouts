import { Component, input } from '@angular/core';
import { injectSeen } from '../../../shared/seen';

/**
 * A pip for each set of an exercise, solid, or hollow for a timed one. They grow up into place
 * one after another the first time they're on screen; with reduced motion they're simply
 * there. Only drawn: what they say is written for screen readers beside them.
 */
@Component({
    selector: 'app-set-pips',
    template: `
        @for (pip of pips(); track $index) {
            <span class="pip" [class.pip--timed]="pip === 'timed'" [style.--pip]="$index"></span>
        }
    `,
    styleUrl: './set-pips.component.scss',
    host: {
        'aria-hidden': 'true',
        '[class.grown]': 'seen()',
        '[style.--sets]': 'pips().length',
    },
})
export class SetPipsComponent {
    readonly pips = input.required<readonly ('reps' | 'timed')[]>();

    protected readonly seen = injectSeen(0.5);
}
